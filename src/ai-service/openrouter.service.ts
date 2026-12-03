import { BadGatewayException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { VoiceReference } from '../models/model-definition.js';

const BASE_URL = 'https://openrouter.ai/api/v1';

export interface ProviderRouting {
  only?: string[];
  ignore?: string[];
}

export interface OpenRouterModel {
  id: string;
  name?: string;
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
  };
  context_length?: number;
  supported_voices?: string[];
}

export interface SpeechParams {
  model: string;
  input: string;
  format: 'mp3' | 'pcm';
  providerSlug: string;
  voice?: string;
  instructions?: string;
  reference?: VoiceReference;
}

@Injectable()
export class OpenRouterService {
  constructor(private config: ConfigService) {}

  private headers() {
    return {
      Authorization: `Bearer ${this.config.getOrThrow<string>('OPENROUTER_API_KEY')}`,
      'Content-Type': 'application/json',
    };
  }

  async speech(p: SpeechParams): Promise<Buffer> {
    const res = await fetch(`${BASE_URL}/audio/speech`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model: p.model,
        input: p.input,
        response_format: p.format,
        provider: { only: [p.providerSlug] },
        ...(p.voice && { voice: p.voice }),
        ...(p.instructions && { instructions: p.instructions }),
        ...(p.reference && {
          input_references: [
            {
              type: 'input_audio',
              input_audio: {
                data: p.reference.dataUri,
                format: p.reference.format,
              },
            },
            ...(p.reference.transcript
              ? [{ type: 'text', text: p.reference.transcript }]
              : []),
          ],
        }),
      }),
    });

    if (!res.ok) {
      throw await this.upstreamError('TTS', res);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async listModels(): Promise<OpenRouterModel[]> {
    return this.fetchModels('/models');
  }

  async listSpeechModels(): Promise<OpenRouterModel[]> {
    return this.fetchModels('/models?output_modalities=speech');
  }

  private async fetchModels(path: string): Promise<OpenRouterModel[]> {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: this.headers(),
    });
    if (!res.ok) throw await this.upstreamError('models', res);
    const json: { data?: OpenRouterModel[] } = await res.json();
    return json.data ?? [];
  }

  async chat(
    model: string,
    messages: any[],
    maxTokens = 4000,
    provider?: ProviderRouting,
    reasoning?: { enabled?: boolean },
  ): Promise<string> {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.3,
        max_tokens: maxTokens,
        ...(provider && { provider }),
        ...(reasoning && { reasoning }),
      }),
    });
    if (!res.ok) {
      throw await this.upstreamError('chat', res);
    }
    const json: any = await res.json();
    const content = json.choices?.[0]?.message?.content;
    const text = Array.isArray(content)
      ? content.map((c: any) => c.text ?? '').join('')
      : content;
    if (!text)
      throw new BadGatewayException('Model returned an empty response');
    return text;
  }

  async listFreeVisionModels(): Promise<OpenRouterModel[]> {
    return (await this.listModels()).filter(
      (model) =>
        model.architecture?.input_modalities?.includes('image') &&
        model.architecture?.output_modalities?.includes('text') &&
        Number(model.pricing?.prompt) === 0 &&
        Number(model.pricing?.completion) === 0,
    );
  }

  private async upstreamError(
    operation: string,
    response: Response,
  ): Promise<BadGatewayException> {
    const rawResponse = await response.text();
    let upstreamError: unknown = rawResponse;
    try {
      upstreamError = JSON.parse(rawResponse);
    } catch {
      // Retain the raw response when the provider did not return JSON.
    }

    const parsed =
      typeof upstreamError === 'object' && upstreamError !== null
        ? (upstreamError as {
            error?: { metadata?: { provider_name?: string } };
            metadata?: { provider_name?: string };
          })
        : undefined;
    const provider =
      parsed?.error?.metadata?.provider_name ?? parsed?.metadata?.provider_name;
    const providerDetail = provider ? ` from ${provider}` : '';

    return new BadGatewayException({
      message: `OpenRouter ${operation} error (${response.status})${providerDetail}`,
      metadata: {
        upstreamStatus: response.status,
        provider_name: provider ?? null,
        upstreamError,
        raw: rawResponse,
      },
      statusCode: HttpStatus.BAD_GATEWAY,
    });
  }
}

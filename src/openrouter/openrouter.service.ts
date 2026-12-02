import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const BASE_URL = 'https://openrouter.ai/api/v1';

export interface SpeechParams {
  model: string;
  input: string;
  format: 'mp3' | 'pcm';
  providerSlug: string;
  voice?: string;
  instructions?: string;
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
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new BadGatewayException(
        `OpenRouter TTS error (${res.status}): ${detail.slice(0, 300)}`,
      );
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async listSpeechModels(): Promise<any[]> {
    const res = await fetch(`${BASE_URL}/models?output_modalities=speech`, {
      headers: this.headers(),
    });
    if (!res.ok)
      throw new BadGatewayException(`OpenRouter models error (${res.status})`);
    const json: any = await res.json();
    return json.data ?? [];
  }

  async chat(
    model: string,
    messages: any[],
    maxTokens = 4000,
  ): Promise<string> {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.3,
        max_tokens: maxTokens,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new BadGatewayException(
        `OpenRouter chat error (${res.status}): ${detail.slice(0, 300)}`,
      );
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

  // Free models that accept images and return text
  async listFreeVisionModels() {
    const res = await fetch(`${BASE_URL}/models`, { headers: this.headers() });
    if (!res.ok)
      throw new BadGatewayException(`OpenRouter models error (${res.status})`);
    const json: any = await res.json();
    return (json.data ?? [])
      .filter(
        (m: any) =>
          m.architecture?.input_modalities?.includes('image') &&
          m.architecture?.output_modalities?.includes('text') &&
          Number(m.pricing?.prompt) === 0 &&
          Number(m.pricing?.completion) === 0,
      )
      .map((m: any) => ({
        id: m.id,
        name: m.name,
        contextLength: m.context_length,
      }));
  }
}

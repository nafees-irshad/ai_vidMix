import {
  BadGatewayException,
  BadRequestException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq, { APIError } from 'groq-sdk';
import type { ModelDefinition, ProviderAdapter } from '../models/model-definition.js';

@Injectable()
export class GroqProviderAdapter implements ProviderAdapter {
  readonly id = 'groq';

  constructor(private readonly config: ConfigService) {}

  async complete(
    model: ModelDefinition,
    messages: any[],
    maxTokens: number,
  ): Promise<string> {
    const options = model.providerOptions.groq;
    const imageLimit = model.providerOptions.limits?.maxImagesPerRequest;
    const imageCount = messages.reduce(
      (count, message) =>
        count +
        (Array.isArray(message.content)
          ? message.content.filter(
              (part: { type?: string }) => part.type === 'image_url',
            ).length
          : 0),
      0,
    );
    if (imageLimit && imageCount > imageLimit) {
      throw new BadRequestException(
        `Model "${model.key}" accepts at most ${imageLimit} images per request; received ${imageCount}.`,
      );
    }

    const client = new Groq({
      apiKey: this.config.getOrThrow<string>('GROQ_API_KEY'),
    });
    let content = '';
    try {
      const stream = await client.chat.completions.create({
        model: model.modelId,
        messages,
        temperature: options?.temperature ?? 1,
        max_completion_tokens: Math.min(
          maxTokens,
          options?.maxCompletionTokens ?? maxTokens,
        ),
        top_p: options?.topP ?? 1,
        reasoning_effort: options?.reasoningEffort ?? 'medium',
        stream: true,
        stop: options?.stop ?? null,
      });

      for await (const chunk of stream) {
        content += chunk.choices[0]?.delta?.content ?? '';
      }
    } catch (error) {
      if (error instanceof APIError) {
        throw new BadGatewayException({
          message: `Groq chat error${error.status ? ` (${error.status})` : ''}`,
          metadata: {
            upstreamStatus: error.status ?? null,
            provider_name: 'Groq',
            raw: error.error ?? error.message,
          },
          statusCode: HttpStatus.BAD_GATEWAY,
        });
      }
      throw error;
    }
    if (!content) {
      throw new BadGatewayException('Groq model returned an empty response.');
    }
    return content;
  }

  async speech(): Promise<Buffer> {
    throw new BadGatewayException(
      'The Groq adapter does not support speech generation.',
    );
  }
}

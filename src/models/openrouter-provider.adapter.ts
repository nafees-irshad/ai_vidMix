import { BadRequestException, Injectable } from '@nestjs/common';
import { OpenRouterService } from '../ai-service/openrouter.service.js';
import type { ProviderRouting } from '../ai-service/openrouter.service.js';
import type {
  ModelDefinition,
  ProviderAdapter,
  VoiceReference,
} from './model-definition.js';

@Injectable()
export class OpenRouterProviderAdapter implements ProviderAdapter {
  readonly id = 'openrouter';

  constructor(private readonly openrouter: OpenRouterService) {}

  async complete(
    model: ModelDefinition,
    messages: any[],
    maxTokens: number,
    excludeProviders: string[] = [],
  ): Promise<string> {
    const options = model.providerOptions.openrouter;
    const configured = options?.provider;
    const provider: ProviderRouting | undefined =
      configured || excludeProviders.length
        ? {
            ...configured,
            ...(excludeProviders.length && {
              ignore: [
                ...new Set([
                  ...(configured?.ignore ?? []),
                  ...excludeProviders,
                ]),
              ],
            }),
          }
        : undefined;

    return this.openrouter.chat(
      model.modelId,
      messages,
      maxTokens,
      provider,
      options?.reasoning,
    );
  }

  async speech(
    model: ModelDefinition,
    input: string,
    voice?: string,
    instructions?: string,
    reference?: VoiceReference,
  ) {
    const options = model.providerOptions.speech;
    if (!options?.providerSlug || !options.format) {
      throw new BadRequestException(
        `Model "${model.key}" has no speech configuration.`,
      );
    }
    return this.openrouter.speech({
      model: model.modelId,
      input,
      providerSlug: options.providerSlug,
      format: options.format,
      voice,
      instructions,
      reference,
    });
  }
}

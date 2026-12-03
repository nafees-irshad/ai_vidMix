import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { GroqProviderAdapter } from '../ai-service/groq-provider.adapter.js';
import { OpenRouterProviderAdapter } from './openrouter-provider.adapter.js';
import type { ProviderAdapter } from './model-definition.js';

@Injectable()
export class ProviderAdapterRegistry {
  private readonly adapters: ReadonlyMap<string, ProviderAdapter>;

  constructor(
    openrouter: OpenRouterProviderAdapter,
    groq: GroqProviderAdapter,
  ) {
    const adapters = new Map<string, ProviderAdapter>();
    adapters.set(openrouter.id, openrouter);
    adapters.set(groq.id, groq);
    this.adapters = adapters;
  }

  get(id: string): ProviderAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new InternalServerErrorException(
        `No provider adapter is registered for "${id}".`,
      );
    }
    return adapter;
  }
}

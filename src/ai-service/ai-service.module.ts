import { Module } from '@nestjs/common';
import { OpenRouterService } from './openrouter.service.js';
import { GroqProviderAdapter } from './groq-provider.adapter.js';

@Module({
  providers: [OpenRouterService, GroqProviderAdapter],
  exports: [OpenRouterService, GroqProviderAdapter],
})
export class AiServiceModule {}

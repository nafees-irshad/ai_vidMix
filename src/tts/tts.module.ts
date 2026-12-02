import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { OpenRouterModule } from '../openrouter/openrouter.module.js';
import { TtsController } from './tts.controller.js';
import { TtsService } from './tts.service.js';

@Module({
  imports: [AuthModule, OpenRouterModule],
  controllers: [TtsController],
  providers: [TtsService],
  exports: [TtsService],
})
export class TtsModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ModelsModule } from '../models/models.module.js';
import { AiServiceModule } from '../ai-service/ai-service.module.js';
import { VoicesModule } from '../voices/voices.module.js';
import { TtsController } from './tts.controller.js';
import { TtsService } from './tts.service.js';

@Module({
  imports: [AuthModule, ModelsModule, AiServiceModule, VoicesModule],
  controllers: [TtsController],
  providers: [TtsService],
  exports: [TtsService],
})
export class TtsModule {}
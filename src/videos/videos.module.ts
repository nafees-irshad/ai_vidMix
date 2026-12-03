import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MediaModule } from '../media/media.module.js';
import { ModelsModule } from '../models/models.module.js';
import { AiServiceModule } from '../ai-service/ai-service.module.js';
import { TtsModule } from '../tts/tts.module.js';
import { PlannerService } from './planner.service.js';
import { RenderService } from './render.service.js';
import { VideosController } from './videos.controller.js';
import { VideosService } from './videos.service.js';

@Module({
  imports: [AuthModule, AiServiceModule, MediaModule, ModelsModule, TtsModule],
  controllers: [VideosController],
  providers: [VideosService, PlannerService, RenderService],
})
export class VideosModule {}

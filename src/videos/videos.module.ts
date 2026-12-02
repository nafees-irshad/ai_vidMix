import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MediaModule } from '../media/media.module.js';
import { OpenRouterModule } from '../openrouter/openrouter.module.js';
import { TtsModule } from '../tts/tts.module.js';
import { PlannerService } from './planner.service.js';
import { RenderService } from './render.service.js';
import { VideosController } from './videos.controller.js';
import { VideosService } from './videos.service.js';

@Module({
  imports: [AuthModule, MediaModule, OpenRouterModule, TtsModule],
  controllers: [VideosController],
  providers: [VideosService, PlannerService, RenderService],
})
export class VideosModule {}

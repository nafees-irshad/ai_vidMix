import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { AiServiceModule } from '../ai-service/ai-service.module.js';
import { AiModel } from './ai-model.entity.js';
import { ModelCatalogueService } from './model-catalogue.service.js';
import { ModelsController } from './models.controller.js';
import { OpenRouterProviderAdapter } from './openrouter-provider.adapter.js';
import { ProviderAdapterRegistry } from './provider-adapter.registry.js';
import { TaskModelSelection } from './task-model-selection.entity.js';
import { VideoTask } from './video-task.entity.js';
import { VideoTaskService } from './video-task.service.js';

@Module({
  imports: [
    AuthModule,
    AiServiceModule,
    TypeOrmModule.forFeature([AiModel, VideoTask, TaskModelSelection]),
  ],
  controllers: [ModelsController],
  providers: [
    ModelCatalogueService,
    OpenRouterProviderAdapter,
    ProviderAdapterRegistry,
    VideoTaskService,
  ],
  exports: [
    ModelCatalogueService,
    ProviderAdapterRegistry,
    VideoTaskService,
  ],
})
export class ModelsModule {}

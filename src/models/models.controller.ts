import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { JwtPayload } from '../auth/current-user.decorator.js';
import { ModelCatalogueService } from './model-catalogue.service.js';
import { ModelCatalogueQueryDto } from './dto/model-catalogue-query.dto.js';
import { ModelSelectionDto } from './dto/model-selection.dto.js';
import { TestModelDto } from './dto/test-model.dto.js';
import { ProviderAdapterRegistry } from './provider-adapter.registry.js';
import { VideoTaskService } from './video-task.service.js';

@Controller('models')
@UseGuards(JwtAuthGuard)
export class ModelsController {
  constructor(
    private readonly catalogue: ModelCatalogueService,
    private readonly tasks: VideoTaskService,
    private readonly adapters: ProviderAdapterRegistry,
  ) {}

  @Get()
  list(@Query() query: ModelCatalogueQueryDto) {
    return this.catalogue.list(query.capability);
  }

  @Post('test')
  async test(@Body() dto: TestModelDto) {
    const model = await this.catalogue.resolve(dto.model, 'text');
    const response = await this.adapters
      .get(model.adapter)
      .complete(model, [{ role: 'user', content: dto.prompt }], 2048);
    return { model: model.key, modelId: model.modelId, response };
  }

  @Get('tasks/:taskId/selections')
  async selections(
    @CurrentUser() user: JwtPayload,
    @Param('taskId') taskId: string,
  ) {
    const task = await this.tasks.getOwned(user.sub, taskId);
    return this.tasks.getSelections(task.id);
  }

  @Post('tasks/:taskId/selections')
  async select(
    @CurrentUser() user: JwtPayload,
    @Param('taskId') taskId: string,
    @Body() dto: ModelSelectionDto,
  ) {
    const task = await this.tasks.getOwned(user.sub, taskId);
    const model = await this.catalogue.resolve(dto.model, dto.capability);
    await this.tasks.selectModel(task.id, dto.capability, model.key);
    return {
      taskId: task.id,
      capability: dto.capability,
      model: model.key,
    };
  }
}

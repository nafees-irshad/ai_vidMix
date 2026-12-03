import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import type { ModelCapability } from './model-definition.js';
import { TaskModelSelection } from './task-model-selection.entity.js';
import { VideoTask } from './video-task.entity.js';

@Injectable()
export class VideoTaskService {
  constructor(
    @InjectRepository(VideoTask)
    private readonly tasks: Repository<VideoTask>,
    @InjectRepository(TaskModelSelection)
    private readonly selections: Repository<TaskModelSelection>,
  ) {}

  async createOrFind(userId: number, videoFile: string) {
    const existing = await this.tasks.findOneBy({ userId, videoFile });
    if (existing) return existing;
    return this.tasks.save({ id: randomUUID(), userId, videoFile });
  }

  async resolve(
    userId: number,
    videoFile: string,
    taskId?: string,
  ): Promise<VideoTask> {
    const task = taskId
      ? await this.tasks.findOneBy({ id: taskId, userId, videoFile })
      : await this.createOrFind(userId, videoFile);
    if (!task) throw new NotFoundException('Video task not found');
    return task;
  }

  async getOwned(userId: number, taskId: string) {
    const task = await this.tasks.findOneBy({ id: taskId, userId });
    if (!task) throw new NotFoundException('Video task not found');
    return task;
  }

  async selectModel(
    taskId: string,
    capability: ModelCapability,
    modelKey: string,
  ) {
    await this.selections.save({ taskId, capability, modelKey });
  }

  async getSelections(taskId: string) {
    return this.selections.findBy({ taskId });
  }

  async getSelectedModel(taskId: string, capability: ModelCapability) {
    const selection = await this.selections.findOneBy({ taskId, capability });
    return selection?.modelKey;
  }
}

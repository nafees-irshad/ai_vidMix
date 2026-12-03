import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { ModelCapability } from './model-definition.js';

@Entity('task_model_selections')
@Index('IDX_task_model_selections_model_key', ['modelKey'])
export class TaskModelSelection {
  @PrimaryColumn({ name: 'task_id', length: 36 })
  taskId: string;

  @PrimaryColumn({ length: 16 })
  capability: ModelCapability;

  @Column({ name: 'model_key', length: 191 })
  modelKey: string;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

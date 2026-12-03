import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type {
  ModelCapability,
  ModelDefinition,
  ModelProviderOptions,
} from './model-definition.js';

@Entity('ai_models')
@Index('UQ_ai_models_model_id', ['modelId'], { unique: true })
export class AiModel implements ModelDefinition {
  @PrimaryColumn({ length: 191 })
  key: string;

  @Column({ name: 'display_name', length: 255 })
  displayName: string;

  @Column({ length: 100 })
  provider: string;

  @Column({ name: 'model_id', length: 255 })
  modelId: string;

  @Column({ type: 'json' })
  capabilities: ModelCapability[];

  @Column({ name: 'input_modalities', type: 'json' })
  inputModalities: string[];

  @Column({ name: 'output_modalities', type: 'json' })
  outputModalities: string[];

  @Column({ name: 'is_free', type: 'boolean', default: false })
  isFree: boolean;

  @Column({ length: 100 })
  adapter: string;

  @Column({ name: 'provider_options', type: 'json' })
  providerOptions: ModelProviderOptions;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

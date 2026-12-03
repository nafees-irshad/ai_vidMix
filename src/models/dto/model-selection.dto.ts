import { IsIn, IsString, MinLength } from 'class-validator';
import { MODEL_CAPABILITIES } from '../model-definition.js';
import type { ModelCapability } from '../model-definition.js';

export class ModelSelectionDto {
  @IsIn(MODEL_CAPABILITIES)
  capability: ModelCapability;

  @IsString()
  @MinLength(1)
  model: string;
}

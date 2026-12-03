import { IsIn, IsOptional } from 'class-validator';
import { MODEL_CAPABILITIES } from '../model-definition.js';
import type { ModelCapability } from '../model-definition.js';

export class ModelCatalogueQueryDto {
  @IsOptional()
  @IsIn(MODEL_CAPABILITIES)
  capability?: ModelCapability;
}

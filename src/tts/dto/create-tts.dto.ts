import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ACCENTS, STYLES } from '../voice-presets.js';
import type { Accent, Style } from '../voice-presets.js';

export class CreateTtsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text: string;

  @IsString()
  @MinLength(1)
  model: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  voice?: string;

  @IsOptional()
  @IsIn(STYLES)
  style: Style = 'tutorial';

  @IsOptional()
  @IsIn(ACCENTS)
  accent: Accent = 'us';
}

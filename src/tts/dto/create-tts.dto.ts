import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TTS_MODEL_KEYS } from '../tts-models.js';
import type { TtsModelKey } from '../tts-models.js';
import { ACCENTS, STYLES } from '../voice-presets.js';
import type { Accent, Style } from '../voice-presets.js';

export class CreateTtsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text: string;

  @IsIn(TTS_MODEL_KEYS)
  model: TtsModelKey;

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

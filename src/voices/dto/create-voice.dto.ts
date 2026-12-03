import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ACCENTS } from '../../tts/voice-presets.js';
import type { Accent } from '../../tts/voice-presets.js';

export class CreateVoiceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsIn(ACCENTS)
  accent: Accent;

  // Exact words spoken in the sample. Optional, but it improves the clone.
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  transcript?: string;

  // multipart form fields arrive as strings, so "true" is converted here
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  @Equals(true, {
    message:
      'consent must be true: only upload a voice you own or have permission to use',
  })
  consent: boolean;
}

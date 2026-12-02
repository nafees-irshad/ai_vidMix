import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TTS_MODEL_KEYS } from '../../tts/tts-models.js';
import type { TtsModelKey } from '../../tts/tts-models.js';
import { ACCENTS, STYLES } from '../../tts/voice-presets.js';
import type { Accent, Style } from '../../tts/voice-presets.js';

export class RenderBeatDto {
  // the moment in the video where the video pauses and this text is spoken
  @IsNumber()
  @Min(0)
  time: number;

  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  text: string;
}

export class RenderDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  // paste the "beats" array from /videos/plan, edit any time or text first if needed
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => RenderBeatDto)
  beats: RenderBeatDto[];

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

  @IsOptional()
  @IsBoolean()
  subtitles: boolean = true;
}

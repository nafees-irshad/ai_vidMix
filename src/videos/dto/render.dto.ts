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
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ACCENTS, STYLES } from '../../tts/voice-presets.js';
import type { Accent, Style } from '../../tts/voice-presets.js';

export class RenderBeatDto {
  // the moment in the video where the video pauses and this text is spoken
  @IsNumber({ allowNaN: false, allowInfinity: false })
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

  @IsOptional()
  @IsUUID()
  taskId?: string;

  // paste the "beats" array from /videos/plan or /videos/narrate, edit any time or text first if needed
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => RenderBeatDto)
  beats: RenderBeatDto[];

  @IsOptional()
  @IsString()
  @MinLength(1)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  voice?: string;

  // cloned voice used for every scene of the video (from POST /voices)
  @IsOptional()
  @IsUUID()
  voiceId?: string;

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

import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { STYLES } from '../../tts/voice-presets.js';
import type { Style } from '../../tts/voice-presets.js';

export class NarrateDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  // Model key from GET /models?capability=vision
  @IsOptional()
  @IsString()
  @MinLength(1)
  model?: string;

  @IsOptional()
  @IsUUID()
  taskId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  excludeProviders?: string[];

  // Notes, an explanation or pasted manual text. Optional: without it the model only describes what is visible.
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  description?: string;

  @IsOptional()
  @IsIn(STYLES)
  style: Style = 'tutorial';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxScenes: number = 8;

  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(40)
  maxFrames: number = 24;
}

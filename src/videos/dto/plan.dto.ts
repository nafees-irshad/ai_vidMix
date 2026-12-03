import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ArrayMaxSize,
} from 'class-validator';

export class PlanDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  // Model key or provider model ID from GET /models?capability=vision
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

  // Your narration script. One line per beat, or one sentence per beat if it is a single paragraph.
  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  description: string;

  // How many frames to show the model (about 1 per second, capped here)
  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(40)
  maxFrames: number = 24;
}

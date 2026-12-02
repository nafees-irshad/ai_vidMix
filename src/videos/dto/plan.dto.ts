import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PlanDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  // OpenRouter model id, from GET /videos/vision-models
  @Matches(/^[\w.\-]+\/[\w.\-:]+$/)
  model: string;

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

import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class MergeDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  @Matches(/^[0-9a-f-]{36}\.(mp3|wav)$/i)
  audioFile: string;

  // 'audio': final length = audio length (video freezes on its last frame if shorter, or is cut if longer)
  // 'video': final length = video length (audio padded with silence or cut)
  @IsOptional()
  @IsIn(['audio', 'video'])
  fit: 'audio' | 'video' = 'audio';

  @IsOptional()
  @IsBoolean()
  subtitles: boolean = true;

  // the same script you sent to /tts
  @ValidateIf((o) => o.subtitles)
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  subtitleText?: string;
}

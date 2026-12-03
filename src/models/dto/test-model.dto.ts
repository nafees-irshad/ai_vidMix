import { IsString, MaxLength, MinLength } from 'class-validator';

export class TestModelDto {
  @IsString()
  @MinLength(1)
  model: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  prompt: string;
}

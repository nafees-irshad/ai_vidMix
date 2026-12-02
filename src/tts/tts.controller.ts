import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { JwtPayload } from '../auth/current-user.decorator.js';
import { CreateTtsDto } from './dto/create-tts.dto.js';
import { TtsService } from './tts.service.js';

@Controller('tts')
@UseGuards(JwtAuthGuard)
export class TtsController {
  constructor(private tts: TtsService) {}

  // must stay above ':file'
  @Get('models')
  models() {
    return this.tts.catalog();
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateTtsDto) {
    return this.tts.generate(user.sub, dto);
  }

  @Get(':file')
  async download(@CurrentUser() user: JwtPayload, @Param('file') file: string) {
    const { stream, type } = await this.tts.openStream(user.sub, file);
    return new StreamableFile(stream, { type });
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { JwtPayload } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { userDir } from '../common/storage.js';
import { CreateVoiceDto } from './dto/create-voice.dto.js';
import { VoicesService } from './voices.service.js';

const ALLOWED = ['.wav', '.mp3', '.m4a', '.ogg', '.webm', '.flac'];

const uploadOptions = {
  storage: multer.diskStorage({
    destination: (req: any, _file, cb) => {
      const dir = userDir('voice', req.user.sub);
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) =>
      cb(
        null,
        `raw-${randomUUID()}${extname(file.originalname).toLowerCase()}`,
      ),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req: any, file: { originalname: string }, cb: any) => {
    if (ALLOWED.includes(extname(file.originalname).toLowerCase()))
      return cb(null, true);
    cb(
      new BadRequestException(`Only ${ALLOWED.join(', ')} files are allowed`),
      false,
    );
  },
};

@Controller('voices')
@UseGuards(JwtAuthGuard)
export class VoicesController {
  constructor(private voices: VoicesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('sample', uploadOptions))
  create(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateVoiceDto,
  ) {
    if (!file)
      throw new BadRequestException(
        'Send the audio sample in the "sample" field',
      );
    return this.voices.create(user.sub, file, dto);
  }

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.voices.list(user.sub);
  }

  @Get(':id/sample')
  async sample(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return new StreamableFile(await this.voices.openSample(user.sub, id), {
      type: 'audio/wav',
    });
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.voices.remove(user.sub, id);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  StreamableFile,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { JwtPayload } from '../auth/current-user.decorator.js';
import { userDir } from '../common/storage.js';
import { ModelCatalogueService } from '../models/model-catalogue.service.js';
import { MergeDto } from './dto/merge.dto.js';
import { NarrateDto } from './dto/narrate.dto.js';
import { PlanDto } from './dto/plan.dto.js';
import { RenderDto } from './dto/render.dto.js';
import { NarratorService } from './narrator.service.js';
import { PlannerService } from './planner.service.js';
import { RenderService } from './render.service.js';
import { VideosService } from './videos.service.js';

const ALLOWED = ['.mp4', '.mov', '.mkv', '.webm'];

const uploadOptions = {
  storage: multer.diskStorage({
    destination: (req: any, _file, cb) => {
      const dir = userDir('video', req.user.sub);
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) =>
      cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req: any, file: { originalname: string }, cb: any) => {
    if (ALLOWED.includes(extname(file.originalname).toLowerCase()))
      return cb(null, true);
    cb(
      new BadRequestException(`Only ${ALLOWED.join(', ')} files are allowed`),
      false,
    );
  },
};

@Controller('videos')
@UseGuards(JwtAuthGuard)
export class VideosController {
  constructor(
    private videos: VideosService,
    private planner: PlannerService,
    private narrator: NarratorService,
    private renderer: RenderService,
    private catalogue: ModelCatalogueService,
  ) {}

  @Get('vision-models')
  visionModels() {
    return this.catalogue.list('vision');
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('video', uploadOptions))
  upload(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file)
      throw new BadRequestException('Send a file in the "video" field');
    return this.videos.registerUpload(user.sub, file);
  }

  // Your own script: the model only decides WHEN each line belongs in the video
  @Post('plan')
  plan(@CurrentUser() user: JwtPayload, @Body() dto: PlanDto) {
    return this.planner.plan(user.sub, dto);
  }

  // The model writes the narration from the video and your description
  @Post('narrate')
  narrate(@CurrentUser() user: JwtPayload, @Body() dto: NarrateDto) {
    return this.narrator.narrate(user.sub, dto);
  }

  @Post('render')
  render(@CurrentUser() user: JwtPayload, @Body() dto: RenderDto) {
    return this.renderer.render(user.sub, dto);
  }

  @Post('merge')
  merge(@CurrentUser() user: JwtPayload, @Body() dto: MergeDto) {
    return this.videos.merge(user.sub, dto);
  }

  @Get('output/:file')
  async output(@CurrentUser() user: JwtPayload, @Param('file') file: string) {
    const { stream, type } = await this.videos.openOutput(user.sub, file);
    return new StreamableFile(stream, { type });
  }
}

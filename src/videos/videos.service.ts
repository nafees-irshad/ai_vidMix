import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { userDir } from '../common/storage.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { buildSrt } from '../media/subtitles.js';
import { VideoTaskService } from '../models/video-task.service.js';
import { MergeDto } from './dto/merge.dto.js';

const OUTPUT_RE = /^[0-9a-f-]{36}\.(mp4|srt)$/i;
const MIME = { mp4: 'video/mp4', srt: 'text/plain; charset=utf-8' } as const;

@Injectable()
export class VideosService {
  constructor(
    private ffmpeg: FfmpegService,
    private tasks: VideoTaskService,
  ) {}

  private async mustExist(path: string, label: string) {
    try {
      await access(path);
    } catch {
      throw new NotFoundException(`${label} not found`);
    }
  }

  async registerUpload(
    userId: number,
    file: { path: string; filename: string; size: number },
  ) {
    try {
      const info = await this.ffmpeg.probe(file.path);
      if (!info.hasVideo)
        throw new BadRequestException('File has no video stream');
      const task = await this.tasks.createOrFind(userId, file.filename);
      return {
        file: file.filename,
        taskId: task.id,
        sizeBytes: file.size,
        ...info,
      };
    } catch (e) {
      await rm(file.path, { force: true });
      throw e;
    }
  }

  async merge(userId: number, dto: MergeDto) {
    const videoPath = join(userDir('video', userId), dto.videoFile);
    const audioPath = join(userDir('audio', userId), dto.audioFile);
    await this.mustExist(videoPath, 'Video');
    await this.mustExist(audioPath, 'Audio');

    const [video, audio] = await Promise.all([
      this.ffmpeg.probe(videoPath),
      this.ffmpeg.probe(audioPath),
    ]);
    if (!video.hasVideo)
      throw new BadRequestException('Video file has no video stream');
    if (!audio.hasAudio)
      throw new BadRequestException('Audio file has no audio stream');

    const targetDuration =
      dto.fit === 'video' ? video.duration : audio.duration;

    const id = randomUUID();
    const outDir = userDir('output', userId);
    await mkdir(outDir, { recursive: true });

    let srtName: string | undefined;
    if (dto.subtitles && dto.subtitleText) {
      srtName = `${id}.srt`;
      await writeFile(
        join(outDir, srtName),
        buildSrt(dto.subtitleText, audio.duration),
        'utf8',
      );
    }

    const outName = `${id}.mp4`;
    await this.ffmpeg.merge({
      videoPath,
      audioPath,
      outDir,
      outName,
      srtName,
      videoDuration: video.duration,
      targetDuration,
    });

    return {
      file: outName,
      url: `/videos/output/${outName}`,
      subtitleFile: srtName ?? null,
      durationSeconds: targetDuration,
      fit: dto.fit,
    };
  }

  async openOutput(userId: number, file: string) {
    if (!OUTPUT_RE.test(file)) throw new NotFoundException();
    const path = join(userDir('output', userId), file);
    await this.mustExist(path, 'File');
    const ext = file.split('.').pop()!.toLowerCase() as 'mp4' | 'srt';
    return { stream: createReadStream(path), type: MIME[ext] };
  }
}

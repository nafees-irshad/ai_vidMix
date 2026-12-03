import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Repository } from 'typeorm';
import { userDir } from '../common/storage.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import type { VoiceReference } from '../models/model-definition.js';
import { CreateVoiceDto } from './dto/create-voice.dto.js';
import { Voice } from './voice.entity.js';

const MIN_SAMPLE_SECONDS = 5;
const MAX_SAMPLE_SECONDS = 30;

@Injectable()
export class VoicesService {
  constructor(
    @InjectRepository(Voice) private readonly voices: Repository<Voice>,
    private readonly ffmpeg: FfmpegService,
  ) {}

  private present(v: Voice) {
    return {
      id: v.id,
      name: v.name,
      accent: v.accent,
      durationSeconds: v.durationSeconds,
      hasTranscript: Boolean(v.transcript),
      previewUrl: `/voices/${v.id}/sample`,
      createdAt: v.createdAt,
    };
  }

  async create(userId: number, upload: { path: string }, dto: CreateVoiceDto) {
    const id = randomUUID();
    const dir = userDir('voice', userId);
    const sampleFile = `${id}.wav`;
    const finalPath = join(dir, sampleFile);
    await mkdir(dir, { recursive: true });

    try {
      const info = await this.ffmpeg.probe(upload.path);
      if (!info.hasAudio)
        throw new BadRequestException('The file has no audio track');

      await this.ffmpeg.prepareVoiceSample(
        upload.path,
        finalPath,
        MAX_SAMPLE_SECONDS,
      );
      const prepared = await this.ffmpeg.probe(finalPath);
      if (prepared.duration < MIN_SAMPLE_SECONDS) {
        throw new BadRequestException(
          `Only ${prepared.duration.toFixed(1)}s of usable speech found. Use at least ${MIN_SAMPLE_SECONDS}s of clear speech (10 to 30s is best).`,
        );
      }

      const voice = await this.voices.save(
        this.voices.create({
          id,
          userId,
          name: dto.name,
          accent: dto.accent,
          sampleFile,
          transcript: dto.transcript?.trim() || null,
          durationSeconds: Number(prepared.duration.toFixed(2)),
        }),
      );
      return this.present(voice);
    } catch (e) {
      await rm(finalPath, { force: true });
      throw e;
    } finally {
      await rm(upload.path, { force: true }); // the raw upload is never kept
    }
  }

  async list(userId: number) {
    const rows = await this.voices.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return rows.map((v) => this.present(v));
  }

  async get(userId: number, id: string) {
    const voice = await this.voices.findOneBy({ id, userId });
    if (!voice) throw new NotFoundException('Voice not found');
    return voice;
  }

  async openSample(userId: number, id: string) {
    const voice = await this.get(userId, id);
    return createReadStream(join(userDir('voice', userId), voice.sampleFile));
  }

  async remove(userId: number, id: string) {
    const voice = await this.get(userId, id);
    await this.voices.delete({ id, userId });
    await rm(join(userDir('voice', userId), voice.sampleFile), { force: true });
    return { deleted: id };
  }

  // The reference sent with each TTS request, so every scene uses the same voice
  async loadReference(userId: number, id: string): Promise<VoiceReference> {
    const voice = await this.get(userId, id);
    const bytes = await readFile(
      join(userDir('voice', userId), voice.sampleFile),
    );
    return {
      dataUri: `data:audio/wav;base64,${bytes.toString('base64')}`,
      format: 'wav',
      transcript: voice.transcript ?? undefined,
    };
  }
}

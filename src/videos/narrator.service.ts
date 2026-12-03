import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { userDir } from '../common/storage.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { ModelCatalogueService } from '../models/model-catalogue.service.js';
import { ProviderAdapterRegistry } from '../models/provider-adapter.registry.js';
import { VideoTaskService } from '../models/video-task.service.js';
import { NarrateDto } from './dto/narrate.dto.js';
import { NarrationError, parseNarration } from './narration.js';
import { sampleTimes } from './planner.service.js';

const MAX_NARRATION_CHARS = 400; // about 60 spoken words
const ATTEMPTS = 2;

@Injectable()
export class NarratorService {
  constructor(
    private ffmpeg: FfmpegService,
    private catalogue: ModelCatalogueService,
    private adapters: ProviderAdapterRegistry,
    private tasks: VideoTaskService,
  ) {}

  async narrate(userId: number, dto: NarrateDto) {
    const videoPath = join(userDir('video', userId), dto.videoFile);
    try {
      await access(videoPath);
    } catch {
      throw new NotFoundException('Video not found');
    }

    const info = await this.ffmpeg.probe(videoPath);
    if (!info.hasVideo)
      throw new BadRequestException('File has no video stream');

    const task = await this.tasks.resolve(userId, dto.videoFile, dto.taskId);
    const modelKey =
      dto.model ?? (await this.tasks.getSelectedModel(task.id, 'vision'));
    if (!modelKey) {
      throw new BadRequestException(
        'Select a vision model or provide one in the request.',
      );
    }
    const model = await this.catalogue.resolve(modelKey, 'vision');
    await this.tasks.selectModel(task.id, 'vision', model.key);

    const maxImages = model.providerOptions.limits?.maxImagesPerRequest;
    const frameLimit = maxImages
      ? Math.min(dto.maxFrames, maxImages)
      : dto.maxFrames;
    const times = sampleTimes(info.duration, frameLimit);

    const warnings: string[] = [];
    if (frameLimit < dto.maxFrames) {
      warnings.push(
        `${model.displayName} accepts at most ${maxImages} images per request; sampled ${times.length} frames.`,
      );
    }
    if (times.length > 1 && times[1] - times[0] > 2) {
      warnings.push(
        `Frames are ${(times[1] - times[0]).toFixed(1)}s apart, so quick actions between frames can be missed.`,
      );
    }

    const tmp = await mkdtemp(join(tmpdir(), 'frames-'));
    try {
      const content: any[] = [];
      for (let i = 0; i < times.length; i++) {
        const framePath = join(tmp, `${i}.jpg`);
        await this.ffmpeg.extractFrame(videoPath, times[i], framePath, 640);
        const b64 = (await readFile(framePath)).toString('base64');
        content.push({ type: 'text', text: `Frame at t=${times[i]}s` });
        content.push({
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${b64}` },
        });
      }
      content.push({
        type: 'text',
        text: this.instructions(dto, times.length, info.duration),
      });

      let lastError = 'unknown error';
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const parts =
          attempt === 1
            ? content
            : [
                ...content,
                {
                  type: 'text',
                  text: `Your previous reply could not be used (${lastError}). Reply again with ONLY the JSON array.`,
                },
              ];

        const raw = await this.adapters
          .get(model.adapter)
          .complete(
            model,
            [{ role: 'user', content: parts }],
            8000,
            dto.excludeProviders,
          );

        try {
          const scenes = parseNarration(raw, times, {
            maxScenes: dto.maxScenes,
            maxChars: MAX_NARRATION_CHARS,
          });
          return {
            videoFile: dto.videoFile,
            taskId: task.id,
            durationSeconds: info.duration,
            model: model.modelId,
            modelKey: model.key,
            framesSent: times.length,
            source: dto.description?.trim()
              ? 'description + video'
              : 'video only',
            beats: scenes.map((s, i) => ({
              index: i + 1,
              time: s.time,
              text: s.text,
              reason: s.reason,
            })),
            warnings,
          };
        } catch (e) {
          if (!(e instanceof NarrationError)) throw e;
          lastError = e.message;
        }
      }

      throw new BadGatewayException(
        `The model's reply could not be used after ${ATTEMPTS} attempts (${lastError}). Try again or pick another vision model.`,
      );
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }

  private instructions(dto: NarrateDto, frameCount: number, duration: number) {
    const source = dto.description?.trim()
      ? [
          'Source material from the author. It is the only trusted source for names, purposes and explanations of what the fields and controls do:',
          '"""',
          dto.description.trim(),
          '"""',
        ].join('\n')
      : 'No description was provided. Describe only what is clearly visible, and do not guess the purpose of anything.';

    return [
      `You are writing the voice-over for a software tutorial. It is a screen recording that is ${duration.toFixed(1)} seconds long.`,
      `The ${frameCount} frames above are labelled with their timestamps.`,
      '',
      source,
      '',
      'Write the narration as scenes, in order. For each scene choose the time of the frame where the video shows what the narration is about.',
      '',
      'Rules:',
      '- Explain what each thing is and why it matters, using the explanations in the source material. Do not just read out actions like "enter the code".',
      '- Every fact must come from the source material or from text that is visible on screen. Do not invent features, numbers, rules or benefits.',
      '- Use the exact labels shown on screen.',
      `- Write natural spoken English in a ${dto.style} tone, in 1 to 3 short sentences (about 40 words at most) per scene.`,
      `- At most ${dto.maxScenes} scenes. Skip idle moments. The first scene says what this screen is for.`,
      '- Times must come from the frames above and never go backwards.',
      '- Never mention frames, images or screenshots.',
      '',
      'Return ONLY a JSON array, no markdown, like:',
      '[{"time":0,"narration":"...","reason":"what is on screen, max 12 words"}]',
    ].join('\n');
  }
}

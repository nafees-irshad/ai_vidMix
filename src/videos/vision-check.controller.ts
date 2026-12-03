import {
  Body,
  Controller,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Matches } from 'class-validator';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { JwtPayload } from '../auth/current-user.decorator.js';
import { userDir } from '../common/storage.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { OpenRouterService } from '../ai-service/openrouter.service.js';

class VisionCheckDto {
  @Matches(/^[0-9a-f-]{36}\.(mp4|mov|mkv|webm)$/i)
  videoFile: string;

  @Matches(/^[\w.\-]+\/[\w.\-:]+$/)
  model: string;
}

@Controller('videos')
@UseGuards(JwtAuthGuard)
export class VisionCheckController {
  constructor(
    private ffmpeg: FfmpegService,
    private openrouter: OpenRouterService,
  ) {}

  @Post('vision-check')
  async check(@CurrentUser() user: JwtPayload, @Body() dto: VisionCheckDto) {
    const videoPath = join(userDir('video', user.sub), dto.videoFile);
    try {
      await access(videoPath);
    } catch {
      throw new NotFoundException('Video not found');
    }
    const info = await this.ffmpeg.probe(videoPath);

    const tmp = await mkdtemp(join(tmpdir(), 'check-'));
    try {
      const frames: string[] = [];
      for (let i = 0; i < 6; i++) {
        const t = Math.min(
          (info.duration * i) / 6,
          Math.max(0, info.duration - 0.2),
        );
        const p = join(tmp, `${i}.jpg`);
        await this.ffmpeg.extractFrame(videoPath, t, p, 640);
        frames.push((await readFile(p)).toString('base64'));
      }
      const img = (b64: string) => ({
        type: 'image_url',
        image_url: { url: `data:image/jpeg;base64,${b64}` },
      });

      const step = async (name: string, fn: () => Promise<string>) => {
        try {
          return { step: name, ok: true, reply: (await fn()).slice(0, 80) };
        } catch (e: any) {
          return {
            step: name,
            ok: false,
            error: String(e.message ?? e).slice(0, 400),
          };
        }
      };

      return {
        model: dto.model,
        results: [
          await step('1. text only, small budget', () =>
            this.openrouter.chat(
              dto.model,
              [{ role: 'user', content: 'Reply with the single word: ok' }],
              50,
            ),
          ),
          await step('2. text only, budget 8000', () =>
            this.openrouter.chat(
              dto.model,
              [{ role: 'user', content: 'Reply with the single word: ok' }],
              8000,
            ),
          ),
          await step('3. one image', () =>
            this.openrouter.chat(
              dto.model,
              [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: 'Describe this image in 6 words.' },
                    img(frames[0]),
                  ],
                },
              ],
              300,
            ),
          ),
          await step('4. six images', () =>
            this.openrouter.chat(
              dto.model,
              [
                {
                  role: 'user',
                  content: [
                    {
                      type: 'text',
                      text: 'Describe these images in 10 words total.',
                    },
                    ...frames.map(img),
                  ],
                },
              ],
              300,
            ),
          ),
        ],
      };
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }
}

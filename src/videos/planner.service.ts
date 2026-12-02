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
import { normalizeTimes, splitBeats } from '../media/beats.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { OpenRouterService } from '../openrouter/openrouter.service.js';
import { PlanDto } from './dto/plan.dto.js';

const MAX_BEATS = 60;

// About one frame per second; longer videos get a wider step so the frame count stays capped
function sampleTimes(duration: number, maxFrames: number): number[] {
  const step = Math.max(1, duration / maxFrames);
  const out: number[] = [];
  for (let t = 0; t < duration - 0.2; t += step)
    out.push(Math.round(t * 10) / 10);
  return out.length ? out : [0];
}

function parseAnchors(
  raw: string,
): Map<number, { time: number; reason: string }> {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  const a = cleaned.indexOf('[');
  const b = cleaned.lastIndexOf(']');
  if (a < 0 || b < a) {
    throw new BadGatewayException(
      `Model did not return JSON: ${cleaned.slice(0, 200)}`,
    );
  }

  let arr: any[];
  try {
    arr = JSON.parse(cleaned.slice(a, b + 1));
  } catch {
    throw new BadGatewayException(
      `Model returned invalid JSON: ${cleaned.slice(0, 200)}`,
    );
  }

  const map = new Map<number, { time: number; reason: string }>();
  for (const item of arr) {
    const beat = Number(item?.beat);
    const time = Number(item?.time);
    if (Number.isInteger(beat) && Number.isFinite(time)) {
      map.set(beat, { time, reason: String(item?.reason ?? '') });
    }
  }
  return map;
}

@Injectable()
export class PlannerService {
  constructor(
    private ffmpeg: FfmpegService,
    private openrouter: OpenRouterService,
  ) {}

  async plan(userId: number, dto: PlanDto) {
    const videoPath = join(userDir('video', userId), dto.videoFile);
    try {
      await access(videoPath);
    } catch {
      throw new NotFoundException('Video not found');
    }

    const info = await this.ffmpeg.probe(videoPath);
    if (!info.hasVideo)
      throw new BadRequestException('File has no video stream');

    const beatTexts = splitBeats(dto.description);
    if (!beatTexts.length)
      throw new BadRequestException('Description is empty');
    if (beatTexts.length > MAX_BEATS) {
      throw new BadRequestException(
        `Description has ${beatTexts.length} beats (max ${MAX_BEATS}).`,
      );
    }

    const times = sampleTimes(info.duration, dto.maxFrames);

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
        text: this.instructions(beatTexts, times.length, info.duration),
      });

      // large token budget: some free models spend tokens on reasoning before answering
      const raw = await this.openrouter.chat(
        dto.model,
        [{ role: 'user', content }],
        8000,
      );
      const anchors = parseAnchors(raw);

      const warnings: string[] = [];
      const rawTimes = beatTexts.map((_, i) => {
        const found = anchors.get(i + 1);
        if (!found) {
          warnings.push(
            `Model gave no time for beat ${i + 1}; it uses the previous beat's time.`,
          );
          return NaN;
        }
        return found.time;
      });
      const finalTimes = normalizeTimes(rawTimes, info.duration);

      return {
        videoFile: dto.videoFile,
        durationSeconds: info.duration,
        model: dto.model,
        framesSent: times.length,
        beats: beatTexts.map((text, i) => ({
          index: i + 1,
          time: finalTimes[i],
          text,
          reason: anchors.get(i + 1)?.reason ?? '',
        })),
        warnings,
      };
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }

  private instructions(beats: string[], frameCount: number, duration: number) {
    return [
      `You are aligning a narration script to a screen recording that is ${duration.toFixed(1)} seconds long.`,
      `The ${frameCount} frames above are labelled with their timestamps.`,
      '',
      'Below are the narration beats, in order. For each beat, choose the timestamp where the video first shows the thing that beat talks about: the moment the cursor reaches the field or control, or the moment it is highlighted or being edited.',
      '',
      'Rules:',
      '- Use only the timestamps of the frames above.',
      '- Times must never go backwards. Several beats may share one timestamp.',
      '- A beat that is only an introduction or overview takes the same timestamp as the previous beat (the first frame, if it is the first beat).',
      '- Give exactly one entry per beat.',
      '- "reason" is at most 12 words describing what is visible.',
      '',
      'Beats:',
      ...beats.map((b, i) => `${i + 1}. ${b}`),
      '',
      'Return ONLY a JSON array, no markdown, like:',
      '[{"beat":1,"time":0,"reason":"..."},{"beat":2,"time":3,"reason":"..."}]',
    ].join('\n');
  }
}

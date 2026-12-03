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
import { splitBeats } from '../media/beats.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { ModelCatalogueService } from '../models/model-catalogue.service.js';
import { ProviderAdapterRegistry } from '../models/provider-adapter.registry.js';
import { VideoTaskService } from '../models/video-task.service.js';
import { PlanDto } from './dto/plan.dto.js';

const MAX_BEATS = 60;

// About one frame per second; longer videos get a wider step so the frame count stays capped
export function sampleTimes(duration: number, maxFrames: number): number[] {
  if (maxFrames > 1 && maxFrames <= 3) {
    const last = Math.max(0, duration - 0.2);
    return [
      ...new Set(
        Array.from({ length: maxFrames }, (_, index) =>
          Math.round(((last * index) / (maxFrames - 1)) * 10) / 10,
        ),
      ),
    ];
  }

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

  if (!Array.isArray(arr)) {
    throw new BadGatewayException('Model response must be a JSON array.');
  }

  const map = new Map<number, { time: number; reason: string }>();
  for (const item of arr) {
    const beat = Number(item?.beat);
    const time = Number(item?.time);

    if (!Number.isInteger(beat) || beat < 1 || !Number.isFinite(time)) {
      throw new BadGatewayException(
        'Model returned a malformed beat or timestamp.',
      );
    }

    if (map.has(beat)) {
      throw new BadGatewayException(
        `Model returned duplicate timestamps for beat ${beat}.`,
      );
    }

    map.set(beat, { time, reason: String(item?.reason ?? '') });
  }
  return map;
}

function validateAnchors(
  anchors: Map<number, { time: number; reason: string }>,
  beatCount: number,
  frameTimes: number[],
  duration: number,
): { time: number; reason: string }[] {
  const validated: { time: number; reason: string }[] = [];
  let previous = 0;

  for (let index = 1; index <= beatCount; index++) {
    const anchor = anchors.get(index);

    if (!anchor) {
      throw new BadGatewayException(
        `Model did not return a timestamp for beat ${index}. Please retry planning.`,
      );
    }

    if (anchor.time < 0 || anchor.time >= duration) {
      throw new BadGatewayException(
        `Model returned an out-of-range timestamp (${anchor.time}s) for beat ${index}.`,
      );
    }

    // Accept only timestamps belonging to frames actually sent to the model.
    const matchedFrame = frameTimes.find(
      (frameTime) => Math.abs(frameTime - anchor.time) <= 0.11,
    );

    if (matchedFrame === undefined) {
      throw new BadGatewayException(
        `Model timestamp ${anchor.time}s for beat ${index} does not match a sampled frame. Please retry planning.`,
      );
    }

    if (index > 1 && matchedFrame < previous) {
      throw new BadGatewayException(
        `Model timestamps go backwards at beat ${index}. Please retry planning.`,
      );
    }

    validated.push({ time: matchedFrame, reason: anchor.reason });
    previous = matchedFrame;
  }

  if (anchors.size > beatCount) {
    throw new BadGatewayException(
      `Model returned ${anchors.size} timestamps for ${beatCount} beats.`,
    );
  }

  return validated;
}

@Injectable()
export class PlannerService {
  constructor(
    private ffmpeg: FfmpegService,
    private catalogue: ModelCatalogueService,
    private adapters: ProviderAdapterRegistry,
    private tasks: VideoTaskService,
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

    const task = await this.tasks.resolve(userId, dto.videoFile, dto.taskId);
    const modelKey =
      dto.model ?? (await this.tasks.getSelectedModel(task.id, 'vision'));
    if (!modelKey) {
      throw new BadRequestException(
        'Select a vision model or provide one in the planning request.',
      );
    }
    const model = await this.catalogue.resolve(modelKey, 'vision');
    await this.tasks.selectModel(task.id, 'vision', model.key);

    const beatTexts = splitBeats(dto.description);
    if (!beatTexts.length)
      throw new BadRequestException('Description is empty');
    if (beatTexts.length > MAX_BEATS) {
      throw new BadRequestException(
        `Description has ${beatTexts.length} beats (max ${MAX_BEATS}).`,
      );
    }

    const maxImages = model.providerOptions.limits?.maxImagesPerRequest;
    const frameLimit = maxImages
      ? Math.min(dto.maxFrames, maxImages)
      : dto.maxFrames;
    const times = sampleTimes(info.duration, frameLimit);
    const warnings =
      frameLimit < dto.maxFrames
        ? [
            `${model.displayName} accepts at most ${maxImages} images per request; sampled ${times.length} frames.`,
          ]
        : [];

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
      const raw = await this.adapters.get(model.adapter).complete(
        model,
        [{ role: 'user', content }],
        8000,
        dto.excludeProviders,
      );
      const anchors = parseAnchors(raw);
      const validatedAnchors = validateAnchors(
        anchors,
        beatTexts.length,
        times,
        info.duration,
      );

      return {
        videoFile: dto.videoFile,
        taskId: task.id,
        durationSeconds: info.duration,
        model: model.modelId,
        modelKey: model.key,
        framesSent: times.length,
        beats: beatTexts.map((text, i) => ({
          index: i + 1,
          time: validatedAnchors[i].time,
          text,
          reason: validatedAnchors[i].reason,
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

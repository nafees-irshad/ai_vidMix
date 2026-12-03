import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { userDir } from '../common/storage.js';
import { groupBeats } from '../media/beats.js';
import { FfmpegService } from '../media/ffmpeg.service.js';
import { buildCues, formatSrt } from '../media/subtitles.js';
import type { Cue } from '../media/subtitles.js';
import { ModelCatalogueService } from '../models/model-catalogue.service.js';
import { VideoTaskService } from '../models/video-task.service.js';
import { TtsService } from '../tts/tts.service.js';
import { VoicesService } from '../voices/voices.service.js';
import { RenderDto } from './dto/render.dto.js';

const HOLD_PAD = 0.35; // pause kept after the voice ends, before the video moves on
const MAX_TTS_CHARS = 4000;

@Injectable()
export class RenderService {
  constructor(
    private ffmpeg: FfmpegService,
    private tts: TtsService,
    private catalogue: ModelCatalogueService,
    private tasks: VideoTaskService,
    private voices: VoicesService,
  ) {}

  async render(userId: number, dto: RenderDto) {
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
      dto.model ?? (await this.tasks.getSelectedModel(task.id, 'tts'));
    if (!modelKey) {
      throw new BadRequestException(
        'Select a TTS model or provide one in the render request.',
      );
    }
    const model = await this.catalogue.resolve(modelKey, 'tts');
    await this.tasks.selectModel(task.id, 'tts', model.key);
    const speech = model.providerOptions.speech;

    dto.beats.forEach((b, i) => {
      if (!Number.isFinite(b.time) || b.time < 0) {
        throw new BadRequestException(
          `Beat ${i + 1}: timestamp must be a finite, non-negative number.`,
        );
      }
      if (b.time > info.duration - 0.1) {
        throw new BadRequestException(
          `Beat ${i + 1}: time ${b.time}s is past the end of the video (${info.duration.toFixed(2)}s)`,
        );
      }
      if (i > 0 && b.time < dto.beats[i - 1].time) {
        throw new BadRequestException(
          `Beat ${i + 1}: time goes backwards. Beats must be in video order.`,
        );
      }
    });

    const scenes = groupBeats(
      dto.beats
        .map((b) => ({ time: b.time, text: b.text.trim() }))
        .filter((b) => b.text),
    );
    if (!scenes.length) throw new BadRequestException('No narration text');
    for (const s of scenes) {
      if (s.text.length > MAX_TTS_CHARS) {
        throw new BadRequestException(
          `Narration at ${s.time}s is ${s.text.length} characters (max ${MAX_TTS_CHARS}). Give some beats later times.`,
        );
      }
    }

    // Loaded once, then sent with every scene so the whole video uses the same voice
    const reference = dto.voiceId
      ? await this.voices.loadReference(userId, dto.voiceId)
      : undefined;
    if (reference && !speech?.supportsCloning) {
      throw new BadRequestException(
        `Model "${model.key}" is not set up for voice cloning. Use a model with supportsCloning enabled.`,
      );
    }

    const warnings: string[] = [];
    if (!reference && !dto.voice && !speech?.defaultVoice) {
      warnings.push(
        'No voiceId, voice or default voice is set for this model, so it may pick a different voice for each scene. Create a voice with POST /voices and pass voiceId.',
      );
    }

    const id = randomUUID();
    const outDir = userDir('output', userId);
    const workDir = join(process.cwd(), 'storage', 'tmp', id);
    await mkdir(outDir, { recursive: true });
    await mkdir(workDir, { recursive: true });

    try {
      const fps = info.fps && info.fps > 0 ? info.fps : 30;
      const report: any[] = [];
      const allCues: Cue[] = [];
      const files: string[] = [];
      let prev = 0; // where the previous pause happened in the source video
      let offset = 0; // current position in the final video

      for (let i = 0; i < scenes.length; i++) {
        const n = i + 1;
        const scene = scenes[i];
        const play = scene.time - prev; // video plays this long first, silently

        const { audio, ext } = await this.tts.synthesize({
          text: scene.text,
          model: model.key,
          voice: dto.voice,
          style: dto.style,
          accent: dto.accent,
          reference,
        });
        const audioPath = join(workDir, `a${n}.${ext}`);
        await writeFile(audioPath, audio);
        const audioSeconds = (await this.ffmpeg.probe(audioPath)).duration;

        const hold = audioSeconds + HOLD_PAD; // video stays frozen while the voice speaks
        const total = play + hold;

        let srtName: string | undefined;
        if (dto.subtitles) {
          const cues = buildCues(scene.text, audioSeconds);
          srtName = `s${n}.srt`;
          await writeFile(
            join(workDir, srtName),
            formatSrt(cues, play),
            'utf8',
          );
          allCues.push(
            ...cues.map((c) => ({
              ...c,
              start: c.start + play + offset,
              end: c.end + play + offset,
            })),
          );
        }

        const outName = `seg${n}.mp4`;
        await this.ffmpeg.renderSegment({
          videoPath,
          start: prev,
          duration: play,
          audioPath,
          audioDelay: play,
          totalLength: total,
          srtName,
          workDir,
          outName,
          fps,
        });
        files.push(outName);

        report.push({
          scene: n,
          pausedAt: scene.time,
          playSeconds: Number(play.toFixed(2)),
          audioSeconds: Number(audioSeconds.toFixed(2)),
          holdSeconds: Number(hold.toFixed(2)),
          text: scene.text,
        });
        offset += total;
        prev = scene.time;
      }

      // whatever is left of the video after the last pause plays normally
      const tail = info.duration - prev;
      if (tail > 0.3) {
        const outName = 'tail.mp4';
        await this.ffmpeg.renderSegment({
          videoPath,
          start: prev,
          duration: tail,
          totalLength: tail,
          workDir,
          outName,
          fps,
        });
        files.push(outName);
        offset += tail;
      }

      const outFile = `${id}.mp4`;
      await this.ffmpeg.concat(workDir, files, join(outDir, outFile));

      let subtitleFile: string | null = null;
      if (allCues.length) {
        subtitleFile = `${id}.srt`;
        await writeFile(join(outDir, subtitleFile), formatSrt(allCues), 'utf8');
      }

      return {
        taskId: task.id,
        model: model.key,
        voiceId: dto.voiceId ?? null,
        file: outFile,
        url: `/videos/output/${outFile}`,
        subtitleFile,
        subtitleUrl: subtitleFile ? `/videos/output/${subtitleFile}` : null,
        sourceSeconds: Number(info.duration.toFixed(2)),
        durationSeconds: Number(offset.toFixed(2)),
        scenes: report,
        warnings,
      };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }
}

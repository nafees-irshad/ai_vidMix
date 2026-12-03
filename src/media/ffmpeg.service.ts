import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { spawn } from 'node:child_process';

function resolveBin(cmd: string): string {
  if (cmd === 'ffmpeg') return process.env.FFMPEG_PATH || 'ffmpeg';
  if (cmd === 'ffprobe') return process.env.FFPROBE_PATH || 'ffprobe';
  return cmd;
}

function run(cmd: string, args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const bin = resolveBin(cmd);
    const p = spawn(bin, args, { cwd, windowsHide: true });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)));
    p.on('error', (e) =>
      reject(
        new InternalServerErrorException(`Cannot start "${bin}": ${e.message}`),
      ),
    );
    p.on('close', (code) =>
      code === 0
        ? resolve(stdout)
        : reject(
            new InternalServerErrorException(
              `${cmd} failed: ${stderr.slice(-800)}`,
            ),
          ),
    );
  });
}

// FFmpeg prints scene info to stderr, so this returns stderr instead of stdout
function runStderr(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const bin = resolveBin(cmd);
    const p = spawn(bin, args, { windowsHide: true });
    let stderr = '';
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', (e) =>
      reject(
        new InternalServerErrorException(`Cannot start "${bin}": ${e.message}`),
      ),
    );
    p.on('close', (code) =>
      code === 0
        ? resolve(stderr)
        : reject(
            new InternalServerErrorException(
              `${cmd} failed: ${stderr.slice(-800)}`,
            ),
          ),
    );
  });
}

export interface MediaInfo {
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
  width?: number;
  height?: number;
  fps?: number;
}

export interface MergeParams {
  videoPath: string;
  audioPath: string;
  outDir: string;
  outName: string;
  srtName?: string;
  videoDuration: number;
  targetDuration: number;
}

export interface SegmentRenderParams {
  videoPath: string;
  start: number; // where in the source video this clip starts
  duration: number; // seconds of video to play before holding (0 = just hold one frame)
  audioPath?: string; // omit for a silent clip
  audioDelay?: number; // seconds of silence before the audio starts
  totalLength: number; // final clip length; the last frame is held to reach it
  srtName?: string; // relative to workDir
  workDir: string;
  outName: string; // relative to workDir
  fps: number;
}

@Injectable()
export class FfmpegService {
  async probe(path: string): Promise<MediaInfo> {
    const out = await run('ffprobe', [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      path,
    ]);
    const json = JSON.parse(out);
    const v = json.streams?.find((s: any) => s.codec_type === 'video');
    const a = json.streams?.find((s: any) => s.codec_type === 'audio');
    const [num, den] = String(v?.r_frame_rate ?? '0/1')
      .split('/')
      .map(Number);

    return {
      duration: Number(json.format?.duration ?? 0),
      hasVideo: Boolean(v),
      hasAudio: Boolean(a),
      width: v?.width,
      height: v?.height,
      fps: den ? Math.round((num / den) * 100) / 100 : undefined,
    };
  }

  // Timestamps (seconds) where the picture changes noticeably
  async detectScenes(path: string, threshold = 0.3): Promise<number[]> {
    const err = await runStderr('ffmpeg', [
      '-nostats',
      '-i',
      path,
      '-an',
      '-vf',
      `select='gt(scene,${threshold})',showinfo`,
      '-f',
      'null',
      '-',
    ]);
    return [...err.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
  }

  async extractFrame(
    videoPath: string,
    time: number,
    outPath: string,
    width = 768,
  ) {
    await run('ffmpeg', [
      '-y',
      '-ss',
      time.toFixed(2),
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      `scale=${width}:-2`,
      '-q:v',
      '4',
      outPath,
    ]);
  }

  // Cleans a voice sample for cloning: mono 44.1 kHz WAV, leading silence removed, level-normalised.
  async prepareVoiceSample(inPath: string, outPath: string, maxSeconds = 30) {
    await run('ffmpeg', [
      '-y',
      '-i',
      inPath,
      '-vn',
      '-t',
      String(maxSeconds),
      '-ac',
      '1',
      '-ar',
      '44100',
      '-af',
      'silenceremove=start_periods=1:start_duration=0.1:start_threshold=-45dB,highpass=f=60,loudnorm=I=-20:TP=-2:LRA=11',
      '-c:a',
      'pcm_s16le',
      outPath,
    ]);
  }

  // One clip = play a slice of the video, then freeze on its last frame while the narration plays.
  async renderSegment(p: SegmentRenderParams) {
    const still = p.duration < 0.05;
    const played = still ? 1 / p.fps : p.duration;
    const extra = Math.max(0, p.totalLength - played);

    const vf: string[] = [];
    if (still) vf.push('trim=end_frame=1'); // freeze-only clip: keep one frame
    vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    if (extra > 0.02)
      vf.push(`tpad=stop_mode=clone:stop_duration=${extra.toFixed(3)}`);
    if (p.srtName) {
      vf.push(
        `subtitles=${p.srtName}:force_style='FontSize=18,Outline=1,Shadow=0,MarginV=30'`,
      );
    }

    const af: string[] = [];
    if (p.audioDelay && p.audioDelay > 0.01) {
      af.push(`adelay=${Math.round(p.audioDelay * 1000)}:all=1`);
    }
    af.push('apad');

    const audioInput = p.audioPath
      ? ['-i', p.audioPath]
      : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];

    await run(
      'ffmpeg',
      [
        '-y',
        '-ss',
        p.start.toFixed(3),
        '-t',
        (still ? 0.5 : p.duration).toFixed(3),
        '-i',
        p.videoPath,
        ...audioInput,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-vf',
        vf.join(','),
        '-af',
        af.join(','),
        '-t',
        p.totalLength.toFixed(3),
        '-r',
        String(p.fps),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-ac',
        '2',
        p.outName,
      ],
      p.workDir,
    );
  }

  // Joins already-encoded clips without re-encoding
  async concat(workDir: string, files: string[], outPath: string) {
    const { writeFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    await writeFile(
      join(workDir, 'list.txt'),
      files.map((f) => `file '${f}'`).join('\n'),
      'utf8',
    );
    await run(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        'list.txt',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        outPath,
      ],
      workDir,
    );
  }

  // Old single-audio merge, still used by POST /videos/merge
  async merge(p: MergeParams) {
    const extra = Math.max(0, p.targetDuration - p.videoDuration);

    const vf = ['scale=trunc(iw/2)*2:trunc(ih/2)*2'];
    if (extra > 0.05)
      vf.push(`tpad=stop_mode=clone:stop_duration=${extra.toFixed(3)}`);
    if (p.srtName) {
      vf.push(
        `subtitles=${p.srtName}:force_style='FontSize=18,Outline=1,Shadow=0,MarginV=30'`,
      );
    }

    await run(
      'ffmpeg',
      [
        '-y',
        '-i',
        p.videoPath,
        '-i',
        p.audioPath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-vf',
        vf.join(','),
        '-af',
        'apad',
        '-t',
        p.targetDuration.toFixed(3),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        p.outName,
      ],
      p.outDir,
    );
  }
}

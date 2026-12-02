import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { OpenRouterService } from '../openrouter/openrouter.service.js';
import { CreateTtsDto } from './dto/create-tts.dto.js';
import { TTS_MODELS } from './tts-models.js';
import type { TtsModelKey } from './tts-models.js';
import {
  ACCENTS,
  ACCENT_INSTRUCTIONS,
  STYLES,
  STYLE_INSTRUCTIONS,
} from './voice-presets.js';
import type { Accent, Style } from './voice-presets.js';
import { pcmToWav } from './wav.js';

const FILE_RE = /^[0-9a-f-]{36}\.(mp3|wav)$/i;
const MIME = { mp3: 'audio/mpeg', wav: 'audio/wav' } as const;

export interface TtsRequest {
  text: string;
  model: TtsModelKey;
  voice?: string;
  style: Style;
  accent: Accent;
}

@Injectable()
export class TtsService {
  private readonly baseDir = join(process.cwd(), 'storage', 'audio');

  constructor(private openrouter: OpenRouterService) {}

  // Returns playable audio (mp3, or wav for pcm models) without saving it
  async synthesize(
    req: TtsRequest,
  ): Promise<{ audio: Buffer; ext: 'mp3' | 'wav' }> {
    const cfg = TTS_MODELS[req.model];
    const voice = req.voice ?? cfg.defaultVoice;
    const instructions = cfg.supportsInstructions
      ? `${STYLE_INSTRUCTIONS[req.style]} ${ACCENT_INSTRUCTIONS[req.accent]}`
      : undefined;

    const raw = await this.openrouter.speech({
      model: cfg.id,
      input: req.text,
      format: cfg.format,
      providerSlug: cfg.providerSlug,
      voice,
      instructions,
    });

    return cfg.format === 'pcm'
      ? { audio: pcmToWav(raw, cfg.sampleRate ?? 24000), ext: 'wav' }
      : { audio: raw, ext: 'mp3' };
  }

  async generate(userId: number, dto: CreateTtsDto) {
    const cfg = TTS_MODELS[dto.model];
    const { audio, ext } = await this.synthesize(dto);
    const file = `${randomUUID()}.${ext}`;

    await mkdir(join(this.baseDir, String(userId)), { recursive: true });
    await writeFile(join(this.baseDir, String(userId), file), audio);

    return {
      file,
      url: `/tts/${file}`,
      model: dto.model,
      voice: dto.voice ?? cfg.defaultVoice ?? null,
      instructionsApplied: cfg.supportsInstructions,
      characters: dto.text.length,
    };
  }

  async openStream(userId: number, file: string) {
    if (!FILE_RE.test(file)) throw new NotFoundException();
    const path = join(this.baseDir, String(userId), file);
    try {
      await access(path);
    } catch {
      throw new NotFoundException('Audio not found');
    }
    const ext = file.split('.').pop() as 'mp3' | 'wav';
    return { stream: createReadStream(path), type: MIME[ext] };
  }

  async catalog() {
    const live = await this.openrouter.listSpeechModels();
    return {
      styles: STYLES,
      accents: ACCENTS,
      models: Object.entries(TTS_MODELS).map(([key, cfg]) => ({
        key,
        id: cfg.id,
        defaultVoice: cfg.defaultVoice ?? null,
        supportsInstructions: cfg.supportsInstructions,
        voices: live.find((m) => m.id === cfg.id)?.supported_voices ?? [],
      })),
    };
  }
}

import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ModelCatalogueService } from '../models/model-catalogue.service.js';
import { ProviderAdapterRegistry } from '../models/provider-adapter.registry.js';
import { OpenRouterService } from '../ai-service/openrouter.service.js';
import { CreateTtsDto } from './dto/create-tts.dto.js';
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
  model: string;
  voice?: string;
  style: Style;
  accent: Accent;
}

@Injectable()
export class TtsService {
  private readonly baseDir = join(process.cwd(), 'storage', 'audio');

  constructor(
    private readonly catalogue: ModelCatalogueService,
    private readonly adapters: ProviderAdapterRegistry,
    private readonly openrouter: OpenRouterService,
  ) {}

  // Returns playable audio (mp3, or wav for pcm models) without saving it
  async synthesize(
    req: TtsRequest,
  ): Promise<{ audio: Buffer; ext: 'mp3' | 'wav' }> {
    const model = await this.catalogue.resolve(req.model, 'tts');
    const speech = model.providerOptions.speech;
    if (!speech?.format) {
      throw new InternalServerErrorException(
        `TTS model "${model.key}" has no configured output format.`,
      );
    }
    const voice = req.voice ?? speech.defaultVoice;
    const instructions = speech.supportsInstructions
      ? `${STYLE_INSTRUCTIONS[req.style]} ${ACCENT_INSTRUCTIONS[req.accent]}`
      : undefined;

    const raw = await this.adapters
      .get(model.adapter)
      .speech(model, req.text, voice, instructions);

    return speech.format === 'pcm'
      ? { audio: pcmToWav(raw, speech.sampleRate ?? 24000), ext: 'wav' }
      : { audio: raw, ext: 'mp3' };
  }

  async generate(userId: number, dto: CreateTtsDto) {
    const model = await this.catalogue.resolve(dto.model, 'tts');
    const speech = model.providerOptions.speech;
    const { audio, ext } = await this.synthesize(dto);
    const file = `${randomUUID()}.${ext}`;

    await mkdir(join(this.baseDir, String(userId)), { recursive: true });
    await writeFile(join(this.baseDir, String(userId), file), audio);

    return {
      file,
      url: `/tts/${file}`,
      model: model.key,
      voice: dto.voice ?? speech?.defaultVoice ?? null,
      instructionsApplied: speech?.supportsInstructions ?? false,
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
    const models = await this.catalogue.list('tts');
    const live = await this.openrouter.listSpeechModels();
    return {
      styles: STYLES,
      accents: ACCENTS,
      models: models.map((model) => ({
        key: model.key,
        id: model.modelId,
        name: model.displayName,
        provider: model.provider,
        isFree: model.isFree,
        defaultVoice: model.providerOptions.speech?.defaultVoice ?? null,
        supportsInstructions:
          model.providerOptions.speech?.supportsInstructions ?? false,
        voices:
          live.find((entry) => entry.id === model.modelId)?.supported_voices ??
          [],
      })),
    };
  }
}

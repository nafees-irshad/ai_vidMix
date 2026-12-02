export const TTS_MODEL_KEYS = ['heygen', 'fish'] as const;
export type TtsModelKey = (typeof TTS_MODEL_KEYS)[number];

export interface TtsModelConfig {
  id: string;
  providerSlug: string;
  format: 'mp3' | 'pcm';
  sampleRate?: number; // only for pcm
  defaultVoice?: string;
  supportsInstructions: boolean;
}

export const TTS_MODELS: Record<TtsModelKey, TtsModelConfig> = {
  heygen: {
    id: 'heygen/heygen-voice-1-turbo:free',
    providerSlug: 'heygen',
    format: 'pcm',
    sampleRate: 24000, // assumption, see note below
    defaultVoice: 'nadine',
    supportsInstructions: false,
  },
  fish: {
    id: 'fish-audio/s2.1-pro-free:free',
    providerSlug: 'fish-audio',
    format: 'mp3',
    supportsInstructions: true, // Fish Audio honors delivery directions
  },
};

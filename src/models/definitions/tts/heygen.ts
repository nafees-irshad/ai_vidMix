import type { ModelDefinition } from '../../model-definition.js';

const heygen: ModelDefinition = {
  key: 'heygen',
  displayName: 'HeyGen Voice 1 Turbo',
  provider: 'heygen',
  modelId: 'heygen/heygen-voice-1-turbo:free',
  capabilities: ['tts'],
  inputModalities: ['text'],
  outputModalities: ['audio'],
  isFree: true,
  adapter: 'openrouter',
  providerOptions: {
    openrouter: { provider: { only: ['heygen'] } },
    speech: {
      providerSlug: 'heygen',
      format: 'pcm',
      sampleRate: 24000,
      defaultVoice: 'nadine',
      supportsInstructions: false,
    },
  },
};

export default heygen;

import type { ModelDefinition } from '../../model-definition.js';

const fish: ModelDefinition = {
  key: 'fish',
  displayName: 'Fish Audio S2.1 Pro',
  provider: 'fish-audio',
  modelId: 'fish-audio/s2.1-pro-free:free',
  capabilities: ['tts'],
  inputModalities: ['text'],
  outputModalities: ['audio'],
  isFree: true,
  adapter: 'openrouter',
  providerOptions: {
    openrouter: { provider: { only: ['fish-audio'] } },
    speech: {
      providerSlug: 'fish-audio',
      format: 'mp3',
      supportsInstructions: true,
      supportsCloning: true, // set to false if the free endpoint turns out not to accept references
    },
  },
};

export default fish;

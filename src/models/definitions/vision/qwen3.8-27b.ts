import type { ModelDefinition } from '../../model-definition.js';

const qwen: ModelDefinition = {
  key: 'qwen/qwen3.8-27b',
  displayName: 'Qwen3.8 27B (Groq)',
  provider: 'groq',
  modelId: 'qwen/qwen3.8-27b',
  capabilities: ['text', 'vision'],
  inputModalities: ['text', 'image'],
  outputModalities: ['text'],
  isFree: false,
  adapter: 'groq',
  providerOptions: {
    limits: { maxImagesPerRequest: 3 },
    groq: {
      temperature: 0.6,
      topP: 0.95,
      maxCompletionTokens: 2048,
      reasoningEffort: 'default',
      stop: null,
    },
  },
};

export default qwen;

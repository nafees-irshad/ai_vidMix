import type { ModelDefinition } from '../../model-definition.js';

const nemotron: ModelDefinition = {
  key: 'nvidia/nemotron-3.5-super-vl:free',
  displayName: 'Nemotron 3.5 SuperVL (OpenRouter Free)',
  provider: 'nvidia',
  modelId: 'nvidia/nemotron-3.5-super-vl:free',
  capabilities: ['text', 'vision'],
  inputModalities: ['text', 'image'],
  outputModalities: ['text'],
  isFree: true,
  adapter: 'openrouter',
  providerOptions: {
    openrouter: {
      reasoning: { enabled: true },
    },
  },
};

export default nemotron;

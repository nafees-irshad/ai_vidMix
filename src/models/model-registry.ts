import fish from './definitions/tts/fish.js';
import heygen from './definitions/tts/heygen.js';
import nemotron from './definitions/vision/nemotron-3.5-super-vl.js';
import qwen from './definitions/vision/qwen3.8-27b.js';
import type { ModelDefinition } from './model-definition.js';

export const MODEL_DEFINITIONS: readonly ModelDefinition[] = [
  heygen,
  fish,
  qwen,
  nemotron,
];

export const MODEL_REPLACEMENTS = [
  { previousKey: 'gpt-oss-120b', replacementKey: qwen.key },
] as const;

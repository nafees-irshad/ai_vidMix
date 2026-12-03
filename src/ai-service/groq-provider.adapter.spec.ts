import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelDefinition } from '../models/model-definition.js';
import { GroqProviderAdapter } from './groq-provider.adapter.js';

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock('groq-sdk', () => ({
  APIError: class APIErrorMock extends Error {},
  default: class GroqMock {
    chat = { completions: { create: createMock } };
  },
}));

describe('GroqProviderAdapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('streams Qwen 3.8 27B and collects its text', async () => {
    async function* chunks() {
      yield { choices: [{ delta: { content: 'Hello ' } }] };
      yield { choices: [{ delta: { content: 'from Groq' } }] };
    }
    createMock.mockResolvedValue(chunks());
    const adapter = new GroqProviderAdapter(
      new ConfigService({ GROQ_API_KEY: 'test-key' }),
    );
    const model: ModelDefinition = {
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

    const response = await adapter.complete(
      model,
      [{ role: 'user', content: 'Say hello.' }],
      8000,
    );

    expect(response).toBe('Hello from Groq');
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
      model: 'qwen/qwen3.8-27b',
      temperature: 0.6,
      max_completion_tokens: 2048,
      top_p: 0.95,
      reasoning_effort: 'default',
      stream: true,
      stop: null,
      }),
    );
  });

  it('rejects image payloads above the model limit', async () => {
    const adapter = new GroqProviderAdapter(
      new ConfigService({ GROQ_API_KEY: 'test-key' }),
    );
    const model: ModelDefinition = {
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
      },
    };
    const images = Array.from({ length: 4 }, () => ({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,abc' },
    }));

    await expect(
      adapter.complete(
        model,
        [{ role: 'user', content: images }],
        2048,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createMock).not.toHaveBeenCalled();
  });
});

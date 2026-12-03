import { BadGatewayException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelDefinition } from '../models/model-definition.js';
import { OpenRouterProviderAdapter } from '../models/openrouter-provider.adapter.js';
import { OpenRouterService } from './openrouter.service.js';

describe('OpenRouterService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends provider exclusions for a chat request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const service = new OpenRouterService(
      new ConfigService({ OPENROUTER_API_KEY: 'test-key' }),
    );

    await service.chat(
      'provider/model',
      [{ role: 'user', content: 'hello' }],
      100,
      { ignore: ['Nvidia'] },
      { enabled: true },
    );

    const request = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(request.body as string);
    expect(body.provider).toEqual({ ignore: ['Nvidia'] });
    expect(body.reasoning).toEqual({ enabled: true });
  });

  it('merges model-level and request-level provider exclusions', async () => {
    const client = new OpenRouterService(
      new ConfigService({ OPENROUTER_API_KEY: 'test-key' }),
    );
    const chat = vi.spyOn(client, 'chat').mockResolvedValue('ok');
    const adapter = new OpenRouterProviderAdapter(client);
    const model: ModelDefinition = {
      key: 'vision-model',
      displayName: 'Vision model',
      provider: 'example',
      modelId: 'example/vision-model',
      capabilities: ['text', 'vision'],
      inputModalities: ['text', 'image'],
      outputModalities: ['text'],
      isFree: true,
      adapter: 'openrouter',
      providerOptions: {
        openrouter: {
          provider: { ignore: ['Nvidia'] },
          reasoning: { enabled: true },
        },
      },
    };

    await adapter.complete(model, [], 100, ['OtherProvider']);

    expect(chat).toHaveBeenCalledWith(
      model.modelId,
      [],
      100,
      { ignore: ['Nvidia', 'OtherProvider'] },
      { enabled: true },
    );
  });

  it('preserves the upstream status, provider, and error body', async () => {
    const rawResponse = JSON.stringify({
      error: {
        message: 'input rejected by content safety screening',
        metadata: { provider_name: 'Nvidia' },
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(rawResponse, {
          status: 422,
          statusText: 'Unprocessable Entity',
        }),
      ),
    );
    const service = new OpenRouterService(
      new ConfigService({ OPENROUTER_API_KEY: 'test-key' }),
    );

    try {
      await service.chat('provider/model', [
        { role: 'user', content: 'hello' },
      ]);
      throw new Error('Expected the OpenRouter request to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(BadGatewayException);
      const response = (error as BadGatewayException).getResponse() as {
        message: string;
        metadata: {
          upstreamStatus: number;
          provider_name: string;
          upstreamError: { error: { message: string } };
          raw: string;
        };
      };
      expect((error as BadGatewayException).getStatus()).toBe(
        HttpStatus.BAD_GATEWAY,
      );
      expect(response.message).toContain('422');
      expect(response.message).toContain('Nvidia');
      expect(response.metadata.upstreamStatus).toBe(422);
      expect(response.metadata.provider_name).toBe('Nvidia');
      expect(response.metadata.upstreamError.error.message).toBe(
        'input rejected by content safety screening',
      );
      expect(response.metadata.raw).toBe(rawResponse);
    }
  });
});

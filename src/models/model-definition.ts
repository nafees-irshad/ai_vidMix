export const MODEL_CAPABILITIES = ['text', 'vision', 'tts'] as const;
export type ModelCapability = (typeof MODEL_CAPABILITIES)[number];

// A short voice sample sent with a TTS request for stateless cloning
export interface VoiceReference {
  dataUri: string;
  format: 'wav';
  transcript?: string;
}

export interface ModelProviderOptions {
  openrouter?: {
    provider?: {
      only?: string[];
      ignore?: string[];
    };
    reasoning?: {
      enabled?: boolean;
    };
  };
  speech?: {
    providerSlug?: string;
    format?: 'mp3' | 'pcm';
    sampleRate?: number;
    defaultVoice?: string;
    supportsInstructions?: boolean;
    supportsCloning?: boolean;
  };
  limits?: {
    maxImagesPerRequest?: number;
  };
  groq?: {
    temperature?: number;
    topP?: number;
    maxCompletionTokens?: number;
    reasoningEffort?: 'none' | 'default' | 'low' | 'medium' | 'high';
    stop?: string | string[] | null;
  };
  [key: string]: unknown;
}

export interface ModelDefinition {
  key: string;
  displayName: string;
  provider: string;
  modelId: string;
  capabilities: ModelCapability[];
  inputModalities: string[];
  outputModalities: string[];
  isFree: boolean;
  adapter: string;
  providerOptions: ModelProviderOptions;
}

export interface ProviderAdapter {
  readonly id: string;
  complete(
    model: ModelDefinition,
    messages: any[],
    maxTokens: number,
    excludeProviders?: string[],
  ): Promise<string>;
  speech(
    model: ModelDefinition,
    input: string,
    voice?: string,
    instructions?: string,
    reference?: VoiceReference,
  ): Promise<Buffer>;
}

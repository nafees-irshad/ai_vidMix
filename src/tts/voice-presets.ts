export const STYLES = [
  'tutorial',
  'commentary',
  'documentary',
  'casual',
] as const;
export const ACCENTS = ['us', 'uk'] as const;

export type Style = (typeof STYLES)[number];
export type Accent = (typeof ACCENTS)[number];

// Used only by models that support instructions (Fish Audio).
export const STYLE_INSTRUCTIONS: Record<Style, string> = {
  tutorial:
    'Speak like a clear, patient tutorial narrator. Moderate pace, friendly and calm.',
  commentary:
    'Speak like an energetic, casual commentator. Expressive and upbeat.',
  documentary:
    'Speak like a documentary narrator. Calm, measured and authoritative.',
  casual:
    'Speak like a friendly person chatting with a friend. Relaxed and warm.',
};

export const ACCENT_INSTRUCTIONS: Record<Accent, string> = {
  us: 'Use a neutral American English accent.',
  uk: 'Use a British English accent.',
};

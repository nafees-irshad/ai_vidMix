export interface NarrationScene {
  time: number;
  text: string;
  reason: string;
}

export class NarrationError extends Error {}

export interface ParseOptions {
  maxScenes: number;
  maxChars: number;
}

// Turns a model reply into validated scenes. Every time is snapped to a frame that was actually sent.
export function parseNarration(
  raw: string,
  frameTimes: number[],
  opts: ParseOptions,
): NarrationScene[] {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  const a = cleaned.indexOf('[');
  const b = cleaned.lastIndexOf(']');
  if (a < 0 || b < a) {
    throw new NarrationError(
      `reply was not a JSON array: ${cleaned.slice(0, 120)}`,
    );
  }

  let arr: unknown;
  try {
    arr = JSON.parse(cleaned.slice(a, b + 1));
  } catch {
    throw new NarrationError('reply contained invalid JSON');
  }
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new NarrationError('reply must be a non-empty JSON array');
  }
  if (arr.length > opts.maxScenes) {
    throw new NarrationError(
      `reply had ${arr.length} scenes, the limit is ${opts.maxScenes}`,
    );
  }

  const scenes: NarrationScene[] = [];
  let previous = 0;
  arr.forEach((item: any, i: number) => {
    const time = Number(item?.time);
    const text = String(item?.narration ?? item?.text ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!Number.isFinite(time))
      throw new NarrationError(`scene ${i + 1} has no valid time`);
    if (!text) throw new NarrationError(`scene ${i + 1} has no narration`);
    if (text.length > opts.maxChars) {
      throw new NarrationError(
        `scene ${i + 1} narration is ${text.length} characters, the limit is ${opts.maxChars}`,
      );
    }

    // snap to the nearest frame that was really sent to the model
    const snapped = frameTimes.reduce(
      (best, t) => (Math.abs(t - time) < Math.abs(best - time) ? t : best),
      frameTimes[0],
    );
    const finalTime = Math.max(snapped, previous); // never go backwards
    previous = finalTime;
    scenes.push({ time: finalTime, text, reason: String(item?.reason ?? '') });
  });
  return scenes;
}

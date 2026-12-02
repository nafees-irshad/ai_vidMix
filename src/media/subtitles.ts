export interface Cue {
  start: number;
  end: number;
  text: string;
}

const pad = (n: number, l = 2) => String(n).padStart(l, '0');

function timestamp(sec: number) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

function splitText(text: string, maxChars: number): string[] {
  const sentences =
    text
      .replace(/\s+/g, ' ')
      .trim()
      .match(/[^.!?]+[.!?]*/g) ?? [];
  const out: string[] = [];
  for (const sentence of sentences) {
    let line = '';
    for (const word of sentence.trim().split(' ')) {
      if (line && (line + ' ' + word).length > maxChars) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

// Spreads the text over `duration` seconds, proportional to character count.
export function buildCues(
  text: string,
  duration: number,
  maxChars = 42,
): Cue[] {
  const chunks = splitText(text, maxChars);
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;

  let t = 0;
  return chunks.map((chunk, i) => {
    const start = t;
    const end =
      i === chunks.length - 1
        ? duration
        : t + (duration * chunk.length) / total;
    t = end;
    return { start, end, text: chunk };
  });
}

export function formatSrt(cues: Cue[], offset = 0): string {
  return cues
    .map(
      (c, i) =>
        `${i + 1}\n${timestamp(c.start + offset)} --> ${timestamp(c.end + offset)}\n${c.text}\n`,
    )
    .join('\n');
}

export function buildSrt(
  text: string,
  duration: number,
  maxChars = 60,
): string {
  return formatSrt(buildCues(text, duration, maxChars));
}

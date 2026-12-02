export interface Beat {
  time: number;
  text: string;
}

// One beat per line if the description has several lines, otherwise one beat per sentence.
export function splitBeats(description: string): string[] {
  const text = description.replace(/\r/g, '').trim();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const units =
    lines.length > 1
      ? lines
      : (text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []);
  return units.map((u) => u.trim()).filter(Boolean);
}

// Times may never go backwards and must stay inside the video.
export function normalizeTimes(times: number[], duration: number): number[] {
  const last = Math.max(0, duration - 0.2);
  let prev = 0;
  return times.map((t) => {
    const v = Math.min(Math.max(Number.isFinite(t) ? t : prev, prev), last);
    prev = v;
    return Math.round(v * 100) / 100;
  });
}

// Beats that point at (almost) the same moment are spoken together in one pause.
export function groupBeats(beats: Beat[], tolerance = 0.4): Beat[] {
  const out: Beat[] = [];
  for (const b of beats) {
    const lastScene = out[out.length - 1];
    if (lastScene && b.time - lastScene.time < tolerance) {
      lastScene.text = `${lastScene.text} ${b.text}`;
    } else {
      out.push({ time: b.time, text: b.text });
    }
  }
  return out;
}

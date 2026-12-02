export interface Segment {
  index: number;
  start: number;
  end: number;
  duration: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// Cuts that are too close together are merged, and long stretches are split evenly.
// Screen recordings often have few scene cuts, so the split is what keeps segments small.
export function buildSegments(
  cuts: number[],
  duration: number,
  minLen = 3,
  maxLen = 10,
): Segment[] {
  const ranges: [number, number][] = [];
  let start = 0;

  for (const c of [...cuts].sort((a, b) => a - b)) {
    if (c <= start || c >= duration) continue;
    if (c - start >= minLen) {
      ranges.push([start, c]);
      start = c;
    }
  }
  if (duration - start < minLen && ranges.length)
    ranges[ranges.length - 1][1] = duration;
  else ranges.push([start, duration]);

  const out: Segment[] = [];
  for (const [s, e] of ranges) {
    const parts = Math.max(1, Math.ceil((e - s) / maxLen));
    const step = (e - s) / parts;
    for (let i = 0; i < parts; i++) {
      const a = s + i * step;
      const b = i === parts - 1 ? e : a + step;
      out.push({
        index: out.length + 1,
        start: r2(a),
        end: r2(b),
        duration: r2(b - a),
      });
    }
  }
  return out;
}

// LRC 解析：参考 MusicFree 的 lrcParser 思路，支持多时间戳与翻译行。
export interface LyricLine {
  time: number;
  text: string;
}

const TIME_TAG = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const META_TAG = /^\[(?:ar|ti|al|by|offset|length):/i;

export function parseLrc(lrc: string | null): LyricLine[] {
  if (!lrc) return [];
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || META_TAG.test(line)) continue;
    TIME_TAG.lastIndex = 0;
    const matches = Array.from(line.matchAll(TIME_TAG));
    if (matches.length === 0) continue;
    const text = line.replace(TIME_TAG, '').trim();
    if (text === '') continue;
    for (const match of matches) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] === undefined ? 0 : Number(match[3]) / 10 ** match[3].length;
      lines.push({ time: minutes * 60 + seconds + fraction, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

export function currentLineIndex(lines: LyricLine[], time: number): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}

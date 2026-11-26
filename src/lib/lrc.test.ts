import { describe, expect, it } from 'vitest';
import { currentLineIndex, parseLrc } from './lrc';

describe('lrc', () => {
  it('parses timestamps and ignores metadata', () => {
    const lines = parseLrc('[ti:示例]\n[00:01.00]第一行\n[00:02.50]第二行\n[01:03]第三行');
    expect(lines.map((line) => line.time)).toEqual([1, 2.5, 63]);
    expect(lines.map((line) => line.text)).toEqual(['第一行', '第二行', '第三行']);
  });

  it('finds the active line', () => {
    const lines = parseLrc('[00:01.00]A\n[00:02.00]B\n[00:03.00]C');
    expect(currentLineIndex(lines, 0)).toBe(-1);
    expect(currentLineIndex(lines, 1.2)).toBe(0);
    expect(currentLineIndex(lines, 2.9)).toBe(1);
    expect(currentLineIndex(lines, 10)).toBe(2);
  });
});

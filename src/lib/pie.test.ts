import { describe, expect, it } from 'vitest';
import { describePercent, pieWedges } from './pie.ts';

const slice = (category: string, fraction: number) => ({ category, color: '#123456', fraction });

describe('pieWedges', () => {
  it('has no wedges for no slices or empty slices', () => {
    expect(pieWedges([], 50, 50, 40, 25)).toEqual([]);
    expect(pieWedges([slice('a', 0)], 50, 50, 40, 25)).toEqual([]);
  });

  it('starts at the top and goes clockwise, covering the whole circle', () => {
    const wedges = pieWedges([slice('a', 0.25), slice('b', 0.25), slice('c', 0.5)], 50, 50, 40, 25);
    expect(wedges.map((w) => w.category)).toEqual(['a', 'b', 'c']);
    expect(wedges[0].startAngle).toBe(0);
    expect(wedges[0].endAngle).toBeCloseTo(Math.PI / 2);
    expect(wedges[1].startAngle).toBeCloseTo(Math.PI / 2);
    expect(wedges[2].endAngle).toBeCloseTo(Math.PI * 2);
    // The first wedge starts at the top of the outer circle: (cx, cy - r).
    expect(wedges[0].d.startsWith('M 50 10 ')).toBe(true);
  });

  it('draws each wedge as an outer arc, a line in, an inner arc back and a close', () => {
    const [w] = pieWedges([slice('a', 0.25), slice('b', 0.75)], 50, 50, 40, 25);
    expect(w.d).toBe('M 50 10 A 40 40 0 0 1 90 50 L 75 50 A 25 25 0 0 0 50 25 Z');
  });

  it('uses the large-arc flag only for a slice over half the circle', () => {
    const wedges = pieWedges([slice('a', 0.6), slice('b', 0.4)], 50, 50, 40, 25);
    expect(wedges[0].d).toContain('A 40 40 0 1 1');
    expect(wedges[0].d).toContain('A 25 25 0 1 0');
    expect(wedges[1].d).toContain('A 40 40 0 0 1');
    const half = pieWedges([slice('a', 0.5), slice('b', 0.5)], 50, 50, 40, 25);
    expect(half[0].d).toContain('A 40 40 0 0 1');
  });

  it('draws a single slice as a full ring (two circles)', () => {
    const [w] = pieWedges([slice('only', 1)], 50, 50, 40, 25);
    expect(w.startAngle).toBe(0);
    expect(w.endAngle).toBeCloseTo(Math.PI * 2);
    expect(w.d.match(/A /g)).toHaveLength(4);
    expect(w.d.match(/M /g)).toHaveLength(2);
  });

  it('produces finite coordinates for tiny slices and many slices', () => {
    const slices = Array.from({ length: 12 }, (_, i) => slice(`c${i}`, i === 0 ? 0.9 : 0.1 / 11));
    const wedges = pieWedges(slices, 60, 60, 50, 30);
    expect(wedges).toHaveLength(12);
    for (const w of wedges) {
      const numbers = w.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(numbers.every(Number.isFinite)).toBe(true);
    }
    expect(wedges[11].endAngle).toBeCloseTo(Math.PI * 2, 5);
  });

  it('skips empty slices without leaving a gap', () => {
    const wedges = pieWedges([slice('a', 0.5), slice('zero', 0), slice('b', 0.5)], 50, 50, 40, 25);
    expect(wedges.map((w) => w.category)).toEqual(['a', 'b']);
    expect(wedges[1].startAngle).toBeCloseTo(Math.PI);
  });
});

describe('describePercent', () => {
  it('shows whole percentages and "<1 %" for a slice that rounds to zero', () => {
    expect(describePercent(42, 0.42)).toBe('42 %');
    expect(describePercent(100, 1)).toBe('100 %');
    expect(describePercent(0, 0.003)).toBe('<1 %');
    expect(describePercent(0, 0)).toBe('0 %');
  });
});

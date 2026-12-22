import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { darkThemeData, lightThemeData, silverThemeData } from '../../../../themePalettes';
import { fitsColumns, lineSegments, niceScale, placeLabels } from './chartScale';

const bars = (...values: (number | null)[]) => niceScale(values, { fromZero: true }).ticks;
const line = (...values: (number | null)[]) => niceScale(values, { fromZero: false }).ticks;

describe('niceScale', () => {
  it('has round ticks around the values', () => {
    expect(bars(42, 55, 61)).toEqual([0, 20, 40, 60, 80]);
    expect(bars(-30, 45)).toEqual([-40, -20, 0, 20, 40, 60]);
    expect(bars(-5, -9)[0]).toBeLessThanOrEqual(-9);
    expect(bars(-5, -9).at(-1)).toBe(0);
    expect(bars(0.1, 0.3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it('counts whole things in whole steps', () => {
    expect(bars(1, 2)).toEqual([0, 1, 2]);
    expect(bars(0.5, 2)).toEqual([0, 0.5, 1, 1.5, 2]);
  });

  it('has an axis for zeros, missing, single and equal values', () => {
    expect(bars(0, 0)).toEqual([0, 1]);
    expect(bars(null, null)).toEqual([0, 1]);
    expect(line(null)).toEqual([0, 1]);
    expect(line(7)[0]).toBe(0);
    expect(line(7, 7).at(-1)).toBeGreaterThanOrEqual(7);
    expect(line(-7, -7).at(-1)).toBe(0);
  });

  it('starts a line off zero only when zero would flatten it', () => {
    expect(line(10, 100)[0]).toBe(0);
    expect(line(1000, 1010)).toEqual([1000, 1005, 1010]);
  });

  it('holds up at the ends of the range', () => {
    [
      [1e15, -1e15],
      [1e15 - 2, 1e15],
      [1e-12, 3e-12],
    ].forEach((values) => {
      const { ticks, min, max } = niceScale(values, { fromZero: false });
      expect(ticks.length).toBeLessThan(10);
      expect(new Set(ticks).size).toBe(ticks.length);
      expect(min).toBeLessThanOrEqual(Math.min(...values));
      expect(max).toBeGreaterThanOrEqual(Math.max(...values));
    });
  });
});

describe('labels', () => {
  const at = (step: number) => (index: number) => step / 2 + index * step;

  it('never touch each other nor leave the plot', () => {
    const widths = Array.from({ length: 60 }, () => 30);
    const placed = placeLabels(widths, at(5), 300);
    expect(placed.length).toBeGreaterThan(4);
    placed.forEach(({ center }, index) => {
      expect(center).toBeGreaterThanOrEqual(15);
      expect(center).toBeLessThanOrEqual(285);
      if (index) expect(center - placed[index - 1].center).toBeGreaterThanOrEqual(38);
    });
    expect(placeLabels([500, 500], at(150), 300)).toHaveLength(1);
    expect(placed.at(-1)?.index).toBe(59);
    expect(placeLabels([20], at(300), 300)).toEqual([{ index: 0, center: 150 }]);
  });

  it('decide between columns and rows', () => {
    expect(fitsColumns([20, 20, 20], 1, 300)).toBe(true);
    expect(fitsColumns([20, 120, 20], 1, 300)).toBe(false);
    expect(fitsColumns([20, 20, 20], 6, 300)).toBe(true);
    expect(fitsColumns([20, 20, 20, 20, 20, 20], 6, 300)).toBe(false);
  });
});

describe('lineSegments', () => {
  it('breaks a line where a value is missing', () => {
    expect(lineSegments([null, 1, 2, null, 0, null])).toEqual([[1, 2], [4]]);
    expect(lineSegments([null, null])).toEqual([]);
  });
});

describe('series colors', () => {
  const styles = readFileSync(resolve(__dirname, '../../../../index.css'), 'utf8');
  const colors = Array.from(styles.matchAll(/--chart-\d: (#[0-9a-f]{6})/g), ([, hex]) => hex);
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((from) => {
      const part = parseInt(hex.slice(from, from + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };

  it.each([
    ['light', [lightThemeData.Surface, lightThemeData.SurfaceVariant], 0],
    ['silver', [silverThemeData.Surface, silverThemeData.SurfaceVariant], 0],
    ['dark', [darkThemeData.Surface, darkThemeData.SurfaceVariant], 6],
    ['butter', [{ Container: '#262621' }, { Container: '#33322C' }], 6],
  ])('stand out by 3:1 on the %s theme', (_theme, surfaces, from) => {
    expect(colors).toHaveLength(12);
    colors.slice(from, from + 6).forEach((hex) => {
      surfaces.forEach(({ Container }) => {
        expect(contrast(hex, Container)).toBeGreaterThanOrEqual(3);
      });
    });
  });
});

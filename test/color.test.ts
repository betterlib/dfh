import { describe, expect, it } from 'vitest';
import { packRgba, parseColor, unpackRgba } from '../src/core/color.js';
import { Palette } from '../src/core/Palette.js';

describe('packRgba / unpackRgba', () => {
  it('round-trips RGBA bytes', () => {
    const packed = packRgba(255, 128, 0, 200);
    expect(unpackRgba(packed)).toEqual([255, 128, 0, 200]);
  });

  it('packs transparent black as 0', () => {
    expect(packRgba(0, 0, 0, 0)).toBe(0);
  });
});

describe('parseColor', () => {
  it('parses short hex', () => {
    expect(unpackRgba(parseColor('#f00'))).toEqual([255, 0, 0, 255]);
  });

  it('parses full hex', () => {
    expect(unpackRgba(parseColor('#ff0088'))).toEqual([255, 0, 136, 255]);
  });

  it('parses hex with alpha', () => {
    expect(unpackRgba(parseColor('#ff008880'))).toEqual([255, 0, 136, 128]);
  });

  it('parses hex number literals', () => {
    expect(unpackRgba(parseColor(0xff0088))).toEqual([255, 0, 136, 255]);
    expect(unpackRgba(parseColor(0xff008880))).toEqual([255, 0, 136, 128]);
  });

  it('parses rgb / rgba arrays', () => {
    expect(unpackRgba(parseColor([255, 0, 136]))).toEqual([255, 0, 136, 255]);
    expect(unpackRgba(parseColor([255, 0, 136, 128]))).toEqual([255, 0, 136, 128]);
  });

  it('parses transparent keywords', () => {
    for (const input of ['transparent', 'none', null, undefined] as const) {
      expect(parseColor(input)).toBe(0);
    }
  });

  it('rejects invalid colors', () => {
    expect(() => parseColor('#ff00')).toThrow(/Invalid color/);
    expect(() => parseColor('red')).toThrow(/Invalid color/);
    expect(() => parseColor([256, 0, 0])).toThrow(/Invalid color/);
  });

  describe('with palette', () => {
    const palette = Palette.from(['#000000', '#ffffff', '#e74c3c']);

    it('treats small integers as palette indices', () => {
      expect(unpackRgba(parseColor(2, palette))).toEqual([0xe7, 0x4c, 0x3c, 255]);
    });

    it('treats out-of-range numbers as hex colors', () => {
      expect(unpackRgba(parseColor(0x3498db, palette))).toEqual([0x34, 0x98, 0xdb, 255]);
    });

    it('resolves explicit tagged palette indices', () => {
      expect(unpackRgba(parseColor(palette.index(1), palette))).toEqual([255, 255, 255, 255]);
    });

    it('throws for tagged index without a palette', () => {
      expect(() => parseColor({ __paletteIndex: 0 })).toThrow(/no palette/);
    });
  });
});

describe('Palette', () => {
  it('creates from colors and reads back hex', () => {
    const p = Palette.from(['#000', '#fff', '#e74c3c']);
    expect(p.length).toBe(3);
    expect(p.at(0)).toBe('#000000');
    expect(p.at(2)).toBe('#e74c3c');
  });

  it('adds colors and returns the new index', () => {
    const p = Palette.from(['#000']);
    expect(p.add('#ffffff')).toBe(1);
    expect(p.length).toBe(2);
  });

  it('rejects out-of-range indices', () => {
    const p = Palette.from(['#000']);
    expect(() => p.index(5)).toThrow(/out of range/);
    expect(() => p.getPacked(5)).toThrow(/out of range/);
  });

  it('serializes deterministically', () => {
    const p = Palette.from(['#000', '#fff']);
    expect(p.toJSON()).toEqual(['#000000', '#ffffff']);
  });
});

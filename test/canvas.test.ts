import { describe, expect, it } from 'vitest';
import { Canvas } from '../src/core/Canvas.js';
import { Palette } from '../src/core/Palette.js';

describe('Canvas', () => {
  it('initializes fully transparent', () => {
    const c = new Canvas(4, 4);
    expect(c.get(0, 0)).toEqual([0, 0, 0, 0]);
    expect(c.get(3, 3)).toEqual([0, 0, 0, 0]);
  });

  it('rejects invalid sizes', () => {
    expect(() => new Canvas(0, 4)).toThrow(/Invalid canvas size/);
    expect(() => new Canvas(4, -1)).toThrow(/Invalid canvas size/);
  });

  it('draws and reads a dot', () => {
    const c = new Canvas(4, 4).dot(1, 2, '#ff0000');
    expect(c.get(1, 2)).toEqual([255, 0, 0, 255]);
  });

  it('ignores out-of-range drawing by default', () => {
    const c = new Canvas(4, 4);
    expect(() => c.dot(-1, 0, '#fff').dot(99, 99, '#fff')).not.toThrow();
  });

  it('throws on out-of-range drawing in strict mode', () => {
    const c = new Canvas(4, 4, { strict: true });
    expect(() => c.dot(-1, 0, '#fff')).toThrow(RangeError);
  });

  it('fills the background', () => {
    const c = new Canvas(2, 2).bg('#0000ff');
    expect(c.get(0, 0)).toEqual([0, 0, 255, 255]);
    expect(c.get(1, 1)).toEqual([0, 0, 255, 255]);
  });

  it('draws a line (Bresenham)', () => {
    const c = new Canvas(4, 4).line(0, 0, 3, 3, '#fff');
    for (let i = 0; i < 4; i++) {
      expect(c.get(i, i)).toEqual([255, 255, 255, 255]);
    }
    expect(c.get(1, 0)).toEqual([0, 0, 0, 0]);
  });

  it('draws rectangle outlines and fills', () => {
    const outline = new Canvas(5, 5).rect(1, 1, 3, 3, '#fff');
    expect(outline.get(1, 1)).toEqual([255, 255, 255, 255]);
    expect(outline.get(2, 2)).toEqual([0, 0, 0, 0]);

    const filled = new Canvas(5, 5).rect(1, 1, 3, 3, '#fff', { fill: true });
    expect(filled.get(2, 2)).toEqual([255, 255, 255, 255]);
  });

  it('draws circles', () => {
    const outline = new Canvas(7, 7).circle(3, 3, 2, '#fff');
    expect(outline.get(5, 3)).toEqual([255, 255, 255, 255]); // right edge
    expect(outline.get(3, 3)).toEqual([0, 0, 0, 0]); // hollow center

    const filled = new Canvas(7, 7).circle(3, 3, 2, '#fff', { fill: true });
    expect(filled.get(3, 3)).toEqual([255, 255, 255, 255]);
  });

  it('flood fills a bounded region', () => {
    const c = new Canvas(5, 5).rect(0, 0, 5, 5, '#ffffff').fill(2, 2, '#ff0000');
    expect(c.get(2, 2)).toEqual([255, 0, 0, 255]);
    expect(c.get(0, 0)).toEqual([255, 255, 255, 255]); // border untouched
  });

  it('erases and clears', () => {
    const c = new Canvas(2, 2).bg('#fff').erase(0, 0);
    expect(c.get(0, 0)).toEqual([0, 0, 0, 0]);
    c.clear();
    expect(c.get(1, 1)).toEqual([0, 0, 0, 0]);
  });

  it('uses a palette for small-integer colors', () => {
    const pal = Palette.from(['#000000', '#e74c3c']);
    const c = new Canvas(2, 2).use(pal).dot(0, 0, 1);
    expect(c.get(0, 0)).toEqual([0xe7, 0x4c, 0x3c, 255]);
  });

  it('pastes with alpha compositing', () => {
    const dst = new Canvas(2, 1).bg('#000000');
    const src = new Canvas(1, 1).dot(0, 0, [255, 255, 255, 255]);
    dst.paste(src, 1, 0);
    expect(dst.get(0, 0)).toEqual([0, 0, 0, 255]);
    expect(dst.get(1, 0)).toEqual([255, 255, 255, 255]);
  });

  it('crops a region', () => {
    const c = new Canvas(4, 4).rect(1, 1, 2, 2, '#fff', { fill: true });
    const cropped = c.crop(1, 1, 2, 2);
    expect(cropped.width).toBe(2);
    expect(cropped.get(0, 0)).toEqual([255, 255, 255, 255]);
  });

  it('serializes to JSON deterministically and round-trips', () => {
    const pal = Palette.from(['#000', '#fff']);
    const c = new Canvas(2, 2).use(pal).dot(0, 0, 1).dot(1, 1, '#ff0000');
    const json = c.toJSON();
    expect(json).toBe(c.toJSON()); // deterministic
    const restored = Canvas.fromJSON(json);
    expect(restored.get(0, 0)).toEqual([255, 255, 255, 255]);
    expect(restored.get(1, 1)).toEqual([255, 0, 0, 255]);
    expect(restored.palette?.toJSON()).toEqual(['#000000', '#ffffff']);
  });

  it('rejects malformed JSON', () => {
    expect(() => Canvas.fromJSON('{"w":2,"h":2,"palette":null,"pixels":[0]}')).toThrow(
      /does not match/,
    );
  });
});

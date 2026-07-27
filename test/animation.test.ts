import { describe, expect, it } from 'vitest';
import { Animation } from '../src/core/Animation.js';
import { Canvas } from '../src/core/Canvas.js';

describe('Animation', () => {
  it('adds frames via callback and canvas', () => {
    const a = new Animation(4, 4, { fps: 8 });
    a.add((f) => f.dot(0, 0, '#fff'));
    const c = a.frame(0);
    expect(c.get(0, 0)).toEqual([255, 255, 255, 255]);
    expect(a.length).toBe(1);

    const canvas = a.frame(0).crop(0, 0, 4, 4);
    a.add(canvas);
    expect(a.length).toBe(2);
  });

  it('rejects mismatched frame sizes', () => {
    const a = new Animation(4, 4);
    const other = new Canvas(2, 2);
    expect(() => a.add(other)).toThrow(/size mismatch/i);
  });

  it('exports a valid GIF', async () => {
    const a = new Animation(2, 2, { fps: 4 });
    a.add((f) => f.dot(0, 0, '#ff0000')).add((f) => f.dot(1, 1, '#00ff00'));
    const buf = (await a.toGIF()) as Buffer;
    expect(buf).toBeInstanceOf(Buffer);
    // GIF89a magic
    expect(buf.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  });

  it('round-trips JSON', () => {
    const a = new Animation(2, 2, { fps: 6 });
    a.add((f) => f.dot(0, 0, '#fff')).add((f) => f.dot(1, 0, '#000'));
    const json = a.toJSON();
    const restored = Animation.fromJSON(json);
    expect(restored.fps).toBe(6);
    expect(restored.length).toBe(2);
    expect(restored.frame(0).get(0, 0)).toEqual([255, 255, 255, 255]);
    expect(restored.frame(1).get(1, 0)).toEqual([0, 0, 0, 255]);
  });
});

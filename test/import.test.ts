import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encode } from 'fast-png';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Canvas } from '../src/core/Canvas.js';
import { Palette } from '../src/core/Palette.js';
import { importImage } from '../src/importers/image.js';

/** Encode a flat RGBA8 buffer to a PNG Buffer. */
function makePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const encoded: Uint8Array = encode({ width: w, height: h, data: rgba, channels: 4, depth: 8 });
  return Buffer.from(encoded.buffer, encoded.byteOffset, encoded.byteLength);
}

let tmpDir: string;

beforeAll(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'dfh-import-'));
});

afterAll(async () => {
  await rm(tmpDir, { recursive: true, force: true });
});

async function writePng(name: string, w: number, h: number, rgba: Uint8Array): Promise<string> {
  const path = join(tmpDir, name);
  await writeFile(path, makePng(w, h, rgba));
  return path;
}

describe('importImage', () => {
  it('imports a PNG at scale 1 with full color (identity round-trip)', async () => {
    // 2x2 image: red, green, blue, transparent
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]);
    const path = await writePng('identity.png', 2, 2, rgba);
    const { canvas } = await importImage(path);
    expect(canvas.width).toBe(2);
    expect(canvas.height).toBe(2);
    expect(canvas.get(0, 0)).toEqual([255, 0, 0, 255]);
    expect(canvas.get(1, 0)).toEqual([0, 255, 0, 255]);
    expect(canvas.get(0, 1)).toEqual([0, 0, 255, 255]);
    expect(canvas.get(1, 1)).toEqual([0, 0, 0, 0]);
  });

  it('downscales with block averaging', async () => {
    // 4x4 image: left 3 columns = red(255,0,0), right 1 column = blue(0,0,255)
    // With scale=2, block (1,0) covers source x=[2,3] -> 1 red + 1 blue = mix.
    const rgba = new Uint8Array(4 * 4 * 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4;
        if (x < 3) {
          rgba[i] = 255;
          rgba[i + 1] = 0;
          rgba[i + 2] = 0;
          rgba[i + 3] = 255;
        } else {
          rgba[i] = 0;
          rgba[i + 1] = 0;
          rgba[i + 2] = 255;
          rgba[i + 3] = 255;
        }
      }
    }
    const path = await writePng('blocks.png', 4, 4, rgba);
    const { canvas } = await importImage(path, { scale: 2 });
    expect(canvas.width).toBe(2);
    expect(canvas.height).toBe(2);
    // (0,0) = average of 4 reds = red
    expect(canvas.get(0, 0)).toEqual([255, 0, 0, 255]);
    // (1,0) = average of 2 red + 2 blue = (128, 0, 128)
    const px = canvas.get(1, 0);
    expect(px[0]).toBeGreaterThan(120);
    expect(px[0]).toBeLessThan(140);
    expect(px[2]).toBeGreaterThan(120);
    expect(px[2]).toBeLessThan(140);
  });

  it('quantizes to N colors via median cut and attaches a palette', async () => {
    // 4x1 image with 4 distinct colors
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255]);
    const path = await writePng('four.png', 4, 1, rgba);
    const { canvas, palette } = await importImage(path, { colors: 2 });
    expect(canvas.width).toBe(4);
    expect(palette).toBeDefined();
    expect(palette!.length).toBeLessThanOrEqual(2);
    // Each pixel should match one of the palette colors
    for (let x = 0; x < 4; x++) {
      const [r, g, b] = canvas.get(x, 0);
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      expect(palette!.toJSON()).toContain(hex);
    }
  });

  it('reduces to rgb222 (16 colors) and attaches a palette', async () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 128, 128, 128, 255, 0, 0, 0, 255]);
    const path = await writePng('rgb222.png', 3, 1, rgba);
    const { canvas, palette } = await importImage(path, { colors: 'rgb222' });
    expect(palette).toBeDefined();
    // rgb222 masks: 2 bits per channel -> values 0, 85, 170, 255
    const [r] = canvas.get(0, 0);
    expect([0, 85, 170, 255]).toContain(r);
  });

  it('reduces to rgb565 without a palette', async () => {
    const rgba = new Uint8Array([200, 100, 50, 255]);
    const path = await writePng('rgb565.png', 1, 1, rgba);
    const { canvas, palette } = await importImage(path, { colors: 'rgb565' });
    expect(palette).toBeUndefined();
    // 200 & 0xf8 = 200 -> expand: round((200>>3) * 255/31) = 206
    // 100 & 0xfc = 100 -> expand: round((100>>2) * 255/63) = 101
    // 50  & 0xf8 = 48  -> expand: round((48>>3)  * 255/31) = 49
    const [r, g, b] = canvas.get(0, 0);
    expect(r).toBe(206);
    expect(g).toBe(101);
    expect(b).toBe(49);
  });

  it('flattens transparency onto a background color', async () => {
    const rgba = new Uint8Array([255, 0, 0, 128]); // semi-transparent red
    const path = await writePng('alpha.png', 1, 1, rgba);
    const { canvas } = await importImage(path, { background: '#ffffff' });
    const [r, g, _b, a] = canvas.get(0, 0);
    expect(a).toBe(255);
    // red*0.5 + white*0.5 ≈ (255, 128, 128)
    expect(r).toBeGreaterThan(190);
    expect(g).toBeGreaterThan(110);
    expect(g).toBeLessThan(145);
  });

  it('snaps to a provided palette', async () => {
    const rgba = new Uint8Array([
      250,
      5,
      5,
      255, // near red
      5,
      250,
      5,
      255, // near green
    ]);
    const path = await writePng('snap.png', 2, 1, rgba);
    const pal = Palette.from(['#ff0000', '#00ff00', '#0000ff']);
    const { canvas, palette } = await importImage(path, { palette: pal });
    expect(palette).toBe(pal);
    expect(canvas.get(0, 0)).toEqual([255, 0, 0, 255]);
    expect(canvas.get(1, 0)).toEqual([0, 255, 0, 255]);
  });

  it('Canvas.fromImage static works', async () => {
    const rgba = new Uint8Array([10, 20, 30, 255]);
    const path = await writePng('static.png', 1, 1, rgba);
    const canvas = await Canvas.fromImage(path);
    expect(canvas.width).toBe(1);
    expect(canvas.get(0, 0)).toEqual([10, 20, 30, 255]);
  });

  it('handles dithering without crashing', async () => {
    const rgba = new Uint8Array(8 * 8 * 4);
    for (let i = 0; i < 8 * 8; i++) {
      const o = i * 4;
      rgba[o] = (i * 17) % 256;
      rgba[o + 1] = (i * 31) % 256;
      rgba[o + 2] = (i * 53) % 256;
      rgba[o + 3] = 255;
    }
    const path = await writePng('dither.png', 8, 8, rgba);
    const { canvas } = await importImage(path, { colors: 4, dither: true });
    expect(canvas.width).toBe(8);
    expect(canvas.height).toBe(8);
  });
});

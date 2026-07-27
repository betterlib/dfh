import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { scaleRgba, toRgbaBytes } from './rgba.js';

// gifenc has no "exports" map; under Node ESM it resolves to the CJS build
// without named-export support, so load it through createRequire.
const require = createRequire(import.meta.url);
const { GIFEncoder, applyPalette, quantize } = require('gifenc') as {
  GIFEncoder: () => GifEncoder;
  applyPalette: (rgba: Uint8Array, palette: number[][], format?: string) => Uint8Array;
  quantize: (rgba: Uint8Array, maxColors: number, options?: { format?: string }) => number[][];
};

interface GifEncoder {
  writeFrame(
    index: Uint8Array,
    width: number,
    height: number,
    opts?: Record<string, unknown>,
  ): void;
  finish(): void;
  bytes(): Uint8Array;
}

export interface GifOptions {
  /** Output pixel scale (nearest neighbor). Default 1. */
  scale?: number;
  /** Repeat count: 0 = forever, -1 = once, n = repeat n times. Default 0. */
  repeat?: number;
  /** Quantization max colors (1..256). Default 256. */
  maxColors?: number;
}

/**
 * Encode frames as an animated GIF.
 *
 * Each frame is a `Uint32Array` of packed RGBA pixels of size `width * height`.
 * `fps` is converted to per-frame delay in milliseconds. Transparency is
 * handled via 1-bit alpha (`rgba4444` quantization).
 */
export async function encodeGif(
  width: number,
  height: number,
  frames: readonly Uint32Array[],
  fps: number,
  opts?: GifOptions & { path?: string },
): Promise<Buffer | void> {
  if (frames.length === 0) {
    throw new Error('Cannot encode GIF: no frames');
  }
  const scale = Math.max(1, Math.trunc(opts?.scale ?? 1));
  const delay = Math.round(1000 / fps);
  const gif = GIFEncoder();

  // Build a single global palette from the first frame; subsequent frames reuse it.
  const first = scaleRgba(toRgbaBytes(frames[0]!), width, height, scale);
  const palette = quantize(first.data, opts?.maxColors ?? 256, { format: 'rgba4444' });
  const firstIndex = applyPalette(first.data, palette, 'rgba4444');
  const transparentIndex = findTransparentIndex(first.data, firstIndex);
  gif.writeFrame(firstIndex, first.width, first.height, {
    palette,
    delay,
    repeat: opts?.repeat ?? 0,
    ...(transparentIndex !== undefined ? { transparent: true, transparentIndex } : {}),
  });

  for (let i = 1; i < frames.length; i++) {
    const scaled = scaleRgba(toRgbaBytes(frames[i]!), width, height, scale);
    const index = applyPalette(scaled.data, palette, 'rgba4444');
    const tIndex = findTransparentIndex(scaled.data, index);
    gif.writeFrame(index, scaled.width, scaled.height, {
      delay,
      ...(tIndex !== undefined ? { transparent: true, transparentIndex: tIndex } : {}),
    });
  }

  gif.finish();
  const bytes = gif.bytes();
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (opts?.path) {
    await writeFile(opts.path, buffer);
    return;
  }
  return buffer;
}

/** Find the palette index used for fully transparent pixels, if any exist. */
function findTransparentIndex(data: Uint8Array, index: Uint8Array): number | undefined {
  for (let i = 0; i < index.length; i++) {
    if (data[i * 4 + 3] === 0) return index[i];
  }
  return undefined;
}

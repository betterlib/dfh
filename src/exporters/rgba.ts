/**
 * Shared helpers for raster exporters (PNG / GIF).
 */

import { compositeOver, type PackedColor, unpackRgba } from '../core/color.js';

/** Unpack a `Uint32Array` pixel buffer into a flat RGBA `Uint8Array`. */
export function toRgbaBytes(pixels: Uint32Array): Uint8Array {
  const out = new Uint8Array(pixels.length * 4);
  for (let i = 0; i < pixels.length; i++) {
    const [r, g, b, a] = unpackRgba(pixels[i]!);
    const o = i * 4;
    out[o] = r;
    out[o + 1] = g;
    out[o + 2] = b;
    out[o + 3] = a;
  }
  return out;
}

/** Nearest-neighbor upscale of a flat RGBA buffer by an integer factor. */
export function scaleRgba(
  data: Uint8Array,
  width: number,
  height: number,
  scale: number,
): { data: Uint8Array; width: number; height: number } {
  if (scale <= 1) return { data, width, height };
  const w = width * scale;
  const h = height * scale;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const srcRow = Math.floor(y / scale) * width * 4;
    const dstRow = y * w * 4;
    for (let x = 0; x < w; x++) {
      const src = srcRow + Math.floor(x / scale) * 4;
      const dst = dstRow + x * 4;
      out[dst] = data[src]!;
      out[dst + 1] = data[src + 1]!;
      out[dst + 2] = data[src + 2]!;
      out[dst + 3] = data[src + 3]!;
    }
  }
  return { data: out, width: w, height: h };
}

/** Alpha-composite all pixels over an opaque background color. */
export function flattenOver(pixels: Uint32Array, background: PackedColor): Uint32Array {
  const out = new Uint32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) {
    out[i] = compositeOver(pixels[i]!, background);
  }
  return out;
}

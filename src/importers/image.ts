/**
 * Image import: decode a PNG, downscale by block-averaging, and optionally
 * quantize colors (bit-depth reduction or median-cut to N colors) with
 * optional Floyd–Steinberg dithering.
 *
 * Only PNG decoding is supported (via the existing `fast-png` dependency).
 * Convert JPEG/WebP/etc. to PNG first.
 */

import { readFile } from 'node:fs/promises';
import { decode } from 'fast-png';
import { Canvas } from '../core/Canvas.js';
import { type ColorInput, packRgba, parseColor, unpackRgba } from '../core/color.js';
import { Palette } from '../core/Palette.js';

/** Color reduction mode. */
export type ColorMode =
  | 'full' // no reduction
  | 'rgb565' // 16-bit: 65536 colors (5-6-5)
  | 'rgb332' // 8-bit: 256 colors (3-3-2)
  | 'rgb222' // 4-bit-ish: 16 colors (2-2-2)
  | number; // median-cut quantization to exactly N colors

export interface ImportOptions {
  /** Source pixels per output dot (block size). Default `1` (no downscale). */
  scale?: number | undefined;
  /** Color reduction. Default `'full'`. */
  colors?: ColorMode | undefined;
  /** Enable Floyd–Steinberg dithering when quantizing. Default `false`. */
  dither?: boolean | undefined;
  /** Flatten transparency onto this color before quantizing. */
  background?: ColorInput | undefined;
  /** Snap colors to this palette (overrides `colors` when set). */
  palette?: Palette | undefined;
}

export interface ImportResult {
  canvas: Canvas;
  /** The palette attached to the canvas, if any. */
  palette?: Palette | undefined;
}

/** Decode a PNG file and return a `Canvas`. */
export async function importImage(path: string, opts?: ImportOptions): Promise<ImportResult> {
  const buf = await readFile(path);
  const img = decode(buf);
  if (img.depth !== 8 && img.depth !== 16) {
    throw new Error(`Unsupported PNG bit depth: ${img.depth}`);
  }
  const channels = img.channels ?? 4;
  const src = img.data;
  const sw = img.width;
  const sh = img.height;

  // 1. Normalize source to a flat RGBA8 Uint8Array.
  const rgba = new Uint8Array(sw * sh * 4);
  for (let i = 0; i < sw * sh; i++) {
    const o = i * 4;
    const s = i * channels;
    if (img.depth === 16) {
      // Use the high byte of each 16-bit sample.
      rgba[o] = src[s * 2]!;
      rgba[o + 1] = src[s * 2 + 2]!;
      rgba[o + 2] = src[s * 2 + 4]!;
      rgba[o + 3] = channels >= 4 ? src[s * 2 + 6]! : 255;
    } else {
      rgba[o] = src[s]!;
      rgba[o + 1] = src[s + 1]!;
      rgba[o + 2] = src[s + 2]!;
      rgba[o + 3] = channels >= 4 ? src[s + 3]! : 255;
    }
  }

  // 2. Downscale by block-averaging (premultiplied alpha for correct edges).
  const scale = Math.max(1, Math.trunc(opts?.scale ?? 1));
  const dw = Math.max(1, Math.floor(sw / scale));
  const dh = Math.max(1, Math.floor(sh / scale));
  const downscaled = blockAverage(rgba, sw, sh, scale, dw, dh);

  // 3. Flatten transparency onto an optional background color.
  if (opts?.background !== undefined) {
    const bg = parseColor(opts.background);
    const [br, bg_, bb] = unpackRgba(bg);
    for (let i = 0; i < downscaled.length; i += 4) {
      const a = downscaled[i + 3]! / 255;
      downscaled[i] = Math.round(downscaled[i]! * a + br * (1 - a));
      downscaled[i + 1] = Math.round(downscaled[i + 1]! * a + bg_ * (1 - a));
      downscaled[i + 2] = Math.round(downscaled[i + 2]! * a + bb * (1 - a));
      downscaled[i + 3] = 255;
    }
  }

  // 4. Quantize / snap to palette.
  let palette: Palette | undefined;
  let outPixels: Uint32Array;

  if (opts?.palette) {
    palette = opts.palette;
    outPixels = snapToPalette(downscaled, palette, opts?.dither ?? false, dw, dh);
  } else {
    const mode = opts?.colors ?? 'full';
    const result = quantize(downscaled, dw, dh, mode, opts?.dither ?? false);
    outPixels = result.pixels;
    palette = result.palette;
  }

  // 5. Build the canvas.
  const canvas = new Canvas(dw, dh);
  if (palette) canvas.use(palette);
  canvas.pixels.set(outPixels);
  return { canvas, palette };
}

// ---------------------------------------------------------------- internals

/** Block-average downscale using premultiplied alpha. */
function blockAverage(
  rgba: Uint8Array,
  sw: number,
  sh: number,
  scale: number,
  dw: number,
  dh: number,
): Uint8Array {
  const out = new Uint8Array(dw * dh * 4);
  for (let oy = 0; oy < dh; oy++) {
    for (let ox = 0; ox < dw; ox++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        count = 0;
      const y0 = oy * scale;
      const x0 = ox * scale;
      for (let yy = 0; yy < scale && y0 + yy < sh; yy++) {
        for (let xx = 0; xx < scale && x0 + xx < sw; xx++) {
          const s = ((y0 + yy) * sw + (x0 + xx)) * 4;
          const sa = rgba[s + 3]!;
          // premultiply
          r += rgba[s]! * sa;
          g += rgba[s + 1]! * sa;
          b += rgba[s + 2]! * sa;
          a += sa;
          count++;
        }
      }
      const o = (oy * dw + ox) * 4;
      if (a === 0) {
        out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
      } else {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
        out[o + 3] = Math.round(a / count);
      }
    }
  }
  return out;
}

interface QuantizeResult {
  pixels: Uint32Array;
  palette?: Palette | undefined;
}

/** Quantize a flat RGBA8 buffer according to `mode`. */
function quantize(
  rgba: Uint8Array,
  dw: number,
  dh: number,
  mode: ColorMode,
  dither: boolean,
): QuantizeResult {
  if (mode === 'full') {
    const pixels = new Uint32Array(dw * dh);
    for (let i = 0; i < dw * dh; i++) {
      const o = i * 4;
      pixels[i] = packRgba(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!, rgba[o + 3]!);
    }
    return { pixels };
  }

  if (mode === 'rgb565' || mode === 'rgb332' || mode === 'rgb222') {
    return bitDepthQuantize(rgba, dw, dh, mode, dither);
  }

  // Numeric: median cut to N colors.
  const n = Math.trunc(mode as number);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`Invalid --colors value: ${mode} (expected 'full', a preset, or N >= 1)`);
  }
  return medianCutQuantize(rgba, dw, dh, n, dither);
}

/** Bit-depth reduction by masking each channel. */
function bitDepthQuantize(
  rgba: Uint8Array,
  dw: number,
  dh: number,
  mode: 'rgb565' | 'rgb332' | 'rgb222',
  dither: boolean,
): QuantizeResult {
  const bits: [number, number, number] =
    mode === 'rgb565' ? [5, 6, 5] : mode === 'rgb332' ? [3, 3, 2] : [2, 2, 2];
  const mask = bits.map((b) => (0xff << (8 - b)) & 0xff);
  const expand = bits.map((b) => {
    const max = (1 << b) - 1;
    return (v: number) => Math.round(((v >> (8 - b)) * 255) / max);
  });

  const pixels = new Uint32Array(dw * dh);
  // Work on a copy so dithering error diffusion doesn't mutate the input.
  const work = dither ? new Uint8Array(rgba) : rgba;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      let r = work[i]!,
        g = work[i + 1]!,
        b = work[i + 2]!;
      const a = work[i + 3]!;

      if (dither && a > 0) {
        const qr = applyMask(r, mask[0]!);
        const qg = applyMask(g, mask[1]!);
        const qb = applyMask(b, mask[2]!);
        const er = r - expand[0]!(qr);
        const eg = g - expand[1]!(qg);
        const eb = b - expand[2]!(qb);
        diffuseError(work, x, y, dw, dh, er, eg, eb);
        r = expand[0]!(qr);
        g = expand[1]!(qg);
        b = expand[2]!(qb);
      } else {
        r = expand[0]!(applyMask(r, mask[0]!));
        g = expand[1]!(applyMask(g, mask[1]!));
        b = expand[2]!(applyMask(b, mask[2]!));
      }

      pixels[y * dw + x] = packRgba(r, g, b, a);
    }
  }

  // Build a palette only for small fixed sizes (rgb222 = 16, rgb332 = 256).
  let palette: Palette | undefined;
  if (mode === 'rgb222' || mode === 'rgb332') {
    const colors: string[] = [];
    const seen = new Set<number>();
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i]!;
      if (p === 0) continue; // skip transparent
      const key = p & 0x00ffffff;
      if (seen.has(key)) continue;
      seen.add(key);
      const [pr, pg, pb] = unpackRgba(p);
      colors.push(
        `#${pr.toString(16).padStart(2, '0')}${pg.toString(16).padStart(2, '0')}${pb.toString(16).padStart(2, '0')}`,
      );
    }
    if (colors.length > 0) palette = Palette.from(colors);
  }

  return { pixels, palette };
}

function applyMask(v: number, m: number): number {
  return v & m;
}

/** Median-cut quantization to exactly `n` colors. */
function medianCutQuantize(
  rgba: Uint8Array,
  dw: number,
  dh: number,
  n: number,
  dither: boolean,
): QuantizeResult {
  // Collect opaque pixels.
  const pixels: number[][] = []; // [r, g, b, index]
  for (let i = 0; i < dw * dh; i++) {
    const o = i * 4;
    if (rgba[o + 3]! === 0) continue;
    pixels.push([rgba[o]!, rgba[o + 1]!, rgba[o + 2]!, i]);
  }

  if (pixels.length === 0) {
    return { pixels: new Uint32Array(dw * dh) };
  }

  // Cap n to unique colors.
  const unique = new Set<number>();
  for (const p of pixels) unique.add((p[0]! << 16) | (p[1]! << 8) | p[2]!);
  const target = Math.min(n, unique.size);

  // Recursively split boxes along the widest channel.
  const boxes: number[][][] = [pixels];
  while (boxes.length < target) {
    // Find the box with the greatest range to split.
    let worstIdx = -1;
    let worstRange = -1;
    let worstChannel = 0;
    for (let bi = 0; bi < boxes.length; bi++) {
      const box = boxes[bi]!;
      if (box.length < 2) continue;
      const ranges = [0, 0, 0];
      for (let ch = 0; ch < 3; ch++) {
        let min = 255,
          max = 0;
        for (const p of box) {
          if (p[ch]! < min) min = p[ch]!;
          if (p[ch]! > max) max = p[ch]!;
        }
        ranges[ch] = max - min;
      }
      const maxRange = Math.max(ranges[0]!, ranges[1]!, ranges[2]!);
      if (maxRange > worstRange) {
        worstRange = maxRange;
        worstIdx = bi;
        worstChannel = ranges.indexOf(maxRange);
      }
    }
    if (worstIdx < 0) break;
    const box = boxes[worstIdx]!;
    const ch = worstChannel;
    box.sort((a, b) => a[ch]! - b[ch]!);
    const mid = box.length >> 1;
    const left = box.slice(0, mid);
    const right = box.slice(mid);
    boxes.splice(worstIdx, 1, left, right);
  }

  // Compute the average color of each box -> palette.
  const palColors: [number, number, number][] = [];
  for (const box of boxes) {
    if (box.length === 0) continue;
    let r = 0,
      g = 0,
      b = 0;
    for (const p of box) {
      r += p[0]!;
      g += p[1]!;
      b += p[2]!;
    }
    palColors.push([
      Math.round(r / box.length),
      Math.round(g / box.length),
      Math.round(b / box.length),
    ]);
  }

  const palette = Palette.from(
    palColors.map(
      ([r, g, b]) =>
        `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`,
    ),
  );

  // Map each pixel to the nearest palette color (with optional dithering).
  const outPixels = new Uint32Array(dw * dh);
  const work = dither ? new Uint8Array(rgba) : rgba;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      const a = work[i + 3]!;
      if (a === 0) continue;
      const r = work[i]!,
        g = work[i + 1]!,
        b = work[i + 2]!;

      let best = 0;
      let bestDist = Infinity;
      for (let pi = 0; pi < palColors.length; pi++) {
        const [pr, pg, pb] = palColors[pi]!;
        const dr = r - pr,
          dg = g - pg,
          db = b - pb;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          best = pi;
        }
      }
      const [pr, pg, pb] = palColors[best]!;
      outPixels[y * dw + x] = packRgba(pr, pg, pb, a);

      if (dither) {
        const er = r - pr,
          eg = g - pg,
          eb = b - pb;
        diffuseError(work, x, y, dw, dh, er, eg, eb);
      }
    }
  }

  return { pixels: outPixels, palette };
}

/** Snap each pixel to the nearest palette color. */
function snapToPalette(
  rgba: Uint8Array,
  palette: Palette,
  dither: boolean,
  dw: number,
  dh: number,
): Uint32Array {
  const palPacked: number[] = [];
  for (let i = 0; i < palette.length; i++) {
    palPacked.push(palette.getPacked(i));
  }
  const outPixels = new Uint32Array(dw * dh);
  const work = dither ? new Uint8Array(rgba) : rgba;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4;
      const a = work[i + 3]!;
      if (a === 0) continue;
      const r = work[i]!,
        g = work[i + 1]!,
        b = work[i + 2]!;

      let best = 0;
      let bestDist = Infinity;
      for (let pi = 0; pi < palPacked.length; pi++) {
        const p = palPacked[pi]!;
        const pr = p & 0xff,
          pg = (p >>> 8) & 0xff,
          pb = (p >>> 16) & 0xff;
        const dr = r - pr,
          dg = g - pg,
          db = b - pb;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          best = pi;
        }
      }
      const p = palPacked[best]!;
      const pr = p & 0xff,
        pg = (p >>> 8) & 0xff,
        pb = (p >>> 16) & 0xff;
      outPixels[y * dw + x] = packRgba(pr, pg, pb, a);

      if (dither) {
        const er = r - pr,
          eg = g - pg,
          eb = b - pb;
        diffuseError(work, x, y, dw, dh, er, eg, eb);
      }
    }
  }
  return outPixels;
}

/** Floyd–Steinberg error diffusion to the right, below-left, below, below-right. */
function diffuseError(
  work: Uint8Array,
  x: number,
  y: number,
  dw: number,
  dh: number,
  er: number,
  eg: number,
  eb: number,
): void {
  const apply = (nx: number, ny: number, factor: number) => {
    if (nx < 0 || nx >= dw || ny < 0 || ny >= dh) return;
    const ni = (ny * dw + nx) * 4;
    if (work[ni + 3]! === 0) return;
    work[ni] = clampByte(work[ni]! + er * factor);
    work[ni + 1] = clampByte(work[ni + 1]! + eg * factor);
    work[ni + 2] = clampByte(work[ni + 2]! + eb * factor);
  };
  apply(x + 1, y, 7 / 16);
  apply(x - 1, y + 1, 3 / 16);
  apply(x, y + 1, 5 / 16);
  apply(x + 1, y + 1, 1 / 16);
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

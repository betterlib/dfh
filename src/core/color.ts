/**
 * Color parsing, packing and unpacking.
 *
 * Internal representation: a single 32-bit RGBA value packed into a `number`
 * in `0xAABBGGRR` order (little-endian friendly for Buffer writes).
 */

import type { Palette } from './Palette.js';

/** A 32-bit RGBA pixel packed as `0xAABBGGRR`. */
export type PackedColor = number;

export type RgbaTuple = [r: number, g: number, b: number, a: number];

/** Tagged palette index produced by `Palette.index(n)`. */
export interface PaletteIndex {
  readonly __paletteIndex: number;
}

/**
 * All accepted color input forms.
 *
 * - `'#rgb' | '#rrggbb' | '#rrggbbaa'` — hex strings
 * - `0xrrggbb | 0xrrggbbaa` — hex number literals (also palette indices when a palette is attached)
 * - `[r, g, b] | [r, g, b, a]` — byte arrays
 * - `'transparent' | 'none' | null | undefined` — fully transparent
 * - `PaletteIndex` — explicit palette reference via `Palette.index(n)`
 */
export type ColorInput =
  | string
  | number
  | readonly [r: number, g: number, b: number]
  | readonly [r: number, g: number, b: number, a: number]
  | PaletteIndex
  | null
  | undefined;

export const TRANSPARENT: PackedColor = 0;

export function isPaletteIndex(value: unknown): value is PaletteIndex {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__paletteIndex' in value &&
    typeof (value as PaletteIndex).__paletteIndex === 'number'
  );
}

/** Pack RGBA bytes into a single `0xAABBGGRR` number. */
export function packRgba(r: number, g: number, b: number, a: number): PackedColor {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/** Unpack a `0xAABBGGRR` number into `[r, g, b, a]` bytes. */
export function unpackRgba(packed: PackedColor): RgbaTuple {
  return [packed & 0xff, (packed >>> 8) & 0xff, (packed >>> 16) & 0xff, (packed >>> 24) & 0xff];
}

function assertByte(n: number, what: string): void {
  if (!Number.isInteger(n) || n < 0 || n > 255) {
    throw new Error(`Invalid color: ${what} must be an integer in 0..255, got ${n}`);
  }
}

function parseHexString(input: string): PackedColor {
  const hex = input.slice(1);
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error(`Invalid color: malformed hex string "${input}"`);
  }
  switch (hex.length) {
    case 3: {
      // #rgb -> #rrggbb
      const r = Number.parseInt(hex[0]! + hex[0]!, 16);
      const g = Number.parseInt(hex[1]! + hex[1]!, 16);
      const b = Number.parseInt(hex[2]! + hex[2]!, 16);
      return packRgba(r, g, b, 255);
    }
    case 6: {
      const n = Number.parseInt(hex, 16);
      return packRgba((n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff, 255);
    }
    case 8: {
      const n = Number.parseInt(hex, 16);
      return packRgba((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
    }
    default:
      throw new Error(
        `Invalid color: hex string must have 3, 6 or 8 digits, got ${hex.length} ("${input}")`,
      );
  }
}

function parseNumber(input: number, palette?: Palette): PackedColor {
  if (!Number.isInteger(input) || input < 0) {
    throw new Error(`Invalid color: number must be a non-negative integer, got ${input}`);
  }
  // Palette attached: small integers are palette indices.
  if (palette && input < palette.length) {
    return palette.getPacked(input);
  }
  // Hex literal: lower 24 or 32 bits.
  if (input <= 0xffffff) {
    return packRgba((input >>> 16) & 0xff, (input >>> 8) & 0xff, input & 0xff, 255);
  }
  if (input <= 0xffffffff) {
    return packRgba(
      (input >>> 24) & 0xff,
      (input >>> 16) & 0xff,
      (input >>> 8) & 0xff,
      input & 0xff,
    );
  }
  throw new Error(`Invalid color: number out of range, got ${input}`);
}

/**
 * Resolve any `ColorInput` into a packed RGBA pixel.
 *
 * @param input  The user-provided color.
 * @param palette Optional attached palette (enables small-integer indices).
 */
export function parseColor(input: ColorInput, palette?: Palette): PackedColor {
  if (input === null || input === undefined) return TRANSPARENT;

  if (typeof input === 'string') {
    const lower = input.toLowerCase();
    if (lower === 'transparent' || lower === 'none') return TRANSPARENT;
    if (input.startsWith('#')) return parseHexString(input);
    throw new Error(`Invalid color: unsupported string "${input}"`);
  }

  if (typeof input === 'number') {
    return parseNumber(input, palette);
  }

  if (Array.isArray(input)) {
    const [r, g, b, a = 255] = input;
    assertByte(r, 'r');
    assertByte(g, 'g');
    assertByte(b, 'b');
    assertByte(a, 'a');
    return packRgba(r, g, b, a);
  }

  if (isPaletteIndex(input)) {
    if (!palette) {
      throw new Error(
        `Invalid color: palette index ${input.__paletteIndex} used but no palette is attached`,
      );
    }
    return palette.getPacked(input.__paletteIndex);
  }

  throw new Error(`Invalid color: ${String(input)}`);
}

/** Convert a packed pixel to a `#rrggbb` hex string (alpha dropped). */
export function toHexRgb(packed: PackedColor): string {
  const [r, g, b] = unpackRgba(packed);
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Composite a (possibly transparent) pixel over an opaque background. */
export function compositeOver(packed: PackedColor, background: PackedColor): PackedColor {
  const a = (packed >>> 24) & 0xff;
  if (a === 255) return packed;
  if (a === 0) return background;
  const [r, g, b] = unpackRgba(packed);
  const [br, bg, bb] = unpackRgba(background);
  const blend = (fg: number, bgc: number) => Math.round((fg * a + bgc * (255 - a)) / 255);
  return packRgba(blend(r, br), blend(g, bg), blend(b, bb), 255);
}

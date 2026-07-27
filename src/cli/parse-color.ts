import type { ColorInput, PaletteIndex } from '../core/color.js';

/**
 * Parse a CLI color token into a `ColorInput`.
 *
 * - `'#rgb' / '#rrggbb' / '#rrggbbaa'` — hex strings (passed through)
 * - `0xff0088` — hex number literal
 * - `'[52,152,219]'` / `'[52,152,219,128]'` — JSON array
 * - `transparent` / `none` — transparent
 * - `@2` — explicit palette index
 */
export function parseCliColor(token: string): ColorInput {
  const t = token.trim();
  if (t.startsWith('@')) {
    const n = Number.parseInt(t.slice(1), 10);
    if (!Number.isInteger(n) || n < 0 || n > 255) {
      throw new Error(`Invalid palette index: "${token}" (expected @0..@255)`);
    }
    const idx: PaletteIndex = { __paletteIndex: n };
    return idx;
  }
  if (t.startsWith('[')) {
    const arr = JSON.parse(t) as unknown;
    if (
      !Array.isArray(arr) ||
      arr.length < 3 ||
      arr.length > 4 ||
      arr.some((n) => typeof n !== 'number')
    ) {
      throw new Error(`Invalid color array: "${token}" (expected [r,g,b] or [r,g,b,a])`);
    }
    return arr as [number, number, number] | [number, number, number, number];
  }
  if (/^0x[0-9a-fA-F]+$/.test(t)) {
    return Number.parseInt(t, 16);
  }
  // Hex strings, 'transparent', 'none' pass through to the core parser.
  return t;
}

/** Parse an `x,y` coordinate pair, e.g. `"3,4"` -> `[3, 4]`. */
export function parsePoint(token: string): [number, number] {
  const parts = token.split(',').map((p) => Number.parseInt(p.trim(), 10));
  if (parts.length !== 2 || parts.some((n) => !Number.isInteger(n))) {
    throw new Error(`Invalid point: "${token}" (expected "x,y")`);
  }
  return [parts[0]!, parts[1]!];
}

/** Parse a `WxH` size string, e.g. `"16x16"` -> `[16, 16]`. */
export function parseSize(token: string): [number, number] {
  const m = /^(\d+)x(\d+)$/i.exec(token.trim());
  if (!m) {
    throw new Error(`Invalid size: "${token}" (expected "WxH", e.g. "16x16")`);
  }
  return [Number.parseInt(m[1]!, 10), Number.parseInt(m[2]!, 10)];
}

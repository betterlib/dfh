import { unpackRgba } from '../core/color.js';

/** Ramp from darkest to brightest for ASCII rendering. */
const RAMP = ' .:-=+*#%@';

export interface AsciiOptions {
  /** Wrap each cell in a 24-bit ANSI color escape (foreground). */
  color?: boolean;
}

/**
 * Render a pixel buffer to an ASCII string.
 *
 * - fully transparent pixels render as a space
 * - opaque/semi-transparent pixels map to a luminance ramp character
 */
export function toAscii(
  width: number,
  height: number,
  pixels: Uint32Array,
  opts?: AsciiOptions,
): string {
  const lines: string[] = [];
  for (let y = 0; y < height; y++) {
    let line = '';
    for (let x = 0; x < width; x++) {
      const packed = pixels[y * width + x]!;
      const [r, g, b, a] = unpackRgba(packed);
      if (a === 0) {
        line += ' ';
        continue;
      }
      // Perceived luminance (Rec. 601), weighted by alpha.
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) * (a / 255);
      const idx = Math.max(1, Math.round((lum / 255) * (RAMP.length - 1)));
      const ch = RAMP[idx]!;
      if (opts?.color) {
        line += `[38;2;${r};${g};${b}m${ch}[0m`;
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}

import { writeFile } from 'node:fs/promises';
import { encode } from 'fast-png';
import { scaleRgba, toRgbaBytes } from './rgba.js';

/**
 * Encode an RGBA pixel buffer as PNG. Optionally writes to disk.
 * Returns the encoded buffer when no path is given.
 */
export async function encodePng(
  width: number,
  height: number,
  pixels: Uint32Array,
  opts?: { scale?: number; path?: string },
): Promise<Buffer | void> {
  const scale = Math.max(1, Math.trunc(opts?.scale ?? 1));
  const scaled = scaleRgba(toRgbaBytes(pixels), width, height, scale);
  const encoded: Uint8Array = encode({
    width: scaled.width,
    height: scaled.height,
    data: scaled.data,
    channels: 4,
    depth: 8,
  });
  const buffer = Buffer.from(encoded.buffer, encoded.byteOffset, encoded.byteLength);
  if (opts?.path) {
    await writeFile(opts.path, buffer);
    return;
  }
  return buffer;
}

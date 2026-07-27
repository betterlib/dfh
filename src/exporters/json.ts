import type { Palette } from '../core/Palette.js';

/**
 * Deterministic JSON (de)serialization for canvases and animations.
 *
 * Canvas format:
 * ```json
 * { "w": 16, "h": 16, "palette": ["#000", ...] | null, "pixels": [packed, ...] }
 * ```
 * Keys are emitted in a fixed order; no timestamps or random data.
 */

export interface CanvasJson {
  w: number;
  h: number;
  palette: string[] | null;
  pixels: number[];
}

export function serializeCanvas(
  width: number,
  height: number,
  pixels: Uint32Array,
  palette: Palette | undefined,
): string {
  const json: CanvasJson = {
    w: width,
    h: height,
    palette: palette ? palette.toJSON() : null,
    pixels: Array.from(pixels),
  };
  return JSON.stringify(json);
}

export function parseCanvasJson(json: string): CanvasJson {
  const data = JSON.parse(json) as CanvasJson;
  if (
    typeof data !== 'object' ||
    data === null ||
    !Number.isInteger(data.w) ||
    !Number.isInteger(data.h) ||
    !Array.isArray(data.pixels)
  ) {
    throw new Error('Invalid canvas JSON: expected { w, h, palette, pixels }');
  }
  if (data.pixels.length !== data.w * data.h) {
    throw new Error(
      `Invalid canvas JSON: pixels length ${data.pixels.length} does not match ${data.w}x${data.h}`,
    );
  }
  return data;
}

export interface AnimationJson {
  w: number;
  h: number;
  fps: number;
  palette: string[] | null;
  frames: number[][];
}

export function serializeAnimation(
  width: number,
  height: number,
  fps: number,
  frames: readonly Uint32Array[],
  palette: Palette | undefined,
): string {
  const json: AnimationJson = {
    w: width,
    h: height,
    fps,
    palette: palette ? palette.toJSON() : null,
    frames: frames.map((f) => Array.from(f)),
  };
  return JSON.stringify(json);
}

export function parseAnimationJson(json: string): AnimationJson {
  const data = JSON.parse(json) as AnimationJson;
  if (
    typeof data !== 'object' ||
    data === null ||
    !Number.isInteger(data.w) ||
    !Number.isInteger(data.h) ||
    typeof data.fps !== 'number' ||
    !Array.isArray(data.frames)
  ) {
    throw new Error('Invalid animation JSON: expected { w, h, fps, palette, frames }');
  }
  for (const frame of data.frames) {
    if (frame.length !== data.w * data.h) {
      throw new Error(`Invalid animation JSON: frame size does not match ${data.w}x${data.h}`);
    }
  }
  return data;
}

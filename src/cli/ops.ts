import type { Canvas } from '../core/Canvas.js';
import type { ColorInput } from '../core/color.js';
import { parseCliColor, parsePoint } from './parse-color.js';

/**
 * Drawing operation flags shared by `draw` and `anim add`.
 * Every flag may be repeated; operations apply in CLI order is NOT guaranteed
 * across different verbs (commander groups by option), so within one verb the
 * order is preserved.
 */
export interface DrawFlags {
  bg?: string[];
  dot?: string[];
  line?: string[];
  rect?: string[];
  circle?: string[];
  fill?: string[];
  erase?: string[];
}

/** Collect a variadic option as raw string groups. */
export function collect(value: string, previous: string[]): string[] {
  return previous.concat([value]);
}

/** Apply all drawing flags to a canvas, in a fixed verb order. */
export function applyDrawFlags(canvas: Canvas, flags: DrawFlags): void {
  for (const raw of flags.bg ?? []) {
    canvas.bg(parseCliColor(raw));
  }
  for (const raw of flags.dot ?? []) {
    const [point, color] = splitArgs(raw, 2) as [string, string];
    const [x, y] = parsePoint(point);
    canvas.dot(x, y, c(color));
  }
  for (const raw of flags.line ?? []) {
    const [from, to, color] = splitArgs(raw, 3) as [string, string, string];
    const [x0, y0] = parsePoint(from);
    const [x1, y1] = parsePoint(to);
    canvas.line(x0, y0, x1, y1, c(color));
  }
  for (const raw of flags.rect ?? []) {
    const [point, size, color, mode] = splitArgs(raw, 3, 4) as [string, string, string, string?];
    const [x, y] = parsePoint(point);
    const [w, h] = parsePoint(size);
    canvas.rect(x, y, w, h, c(color), { fill: mode === 'fill' });
  }
  for (const raw of flags.circle ?? []) {
    const [point, radius, color, mode] = splitArgs(raw, 3, 4) as [string, string, string, string?];
    const [cx, cy] = parsePoint(point);
    canvas.circle(cx, cy, Number.parseInt(radius, 10), c(color), { fill: mode === 'fill' });
  }
  for (const raw of flags.fill ?? []) {
    const [point, color] = splitArgs(raw, 2) as [string, string];
    const [x, y] = parsePoint(point);
    canvas.fill(x, y, c(color));
  }
  for (const raw of flags.erase ?? []) {
    const [x, y] = parsePoint(raw);
    canvas.erase(x, y);
  }
}

function c(token: string): ColorInput {
  return parseCliColor(token);
}

/**
 * Split a single option value into arguments. Points/sizes/arrays stay
 * together via shell quoting; here we split on whitespace.
 * The returned tuple has exactly `min`..`max` non-empty strings.
 */
function splitArgs(raw: string, min: number, max = min): string[] {
  const parts = raw.trim().split(/\s+/);
  if (parts.length < min || parts.length > max || parts.some((p) => p === undefined)) {
    throw new Error(
      `Invalid arguments: "${raw}" (expected ${min}${max > min ? `-${max}` : ''} values)`,
    );
  }
  return parts;
}

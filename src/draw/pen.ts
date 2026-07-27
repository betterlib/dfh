/**
 * Drawing primitives operating on a raw `Uint32Array` pixel buffer.
 *
 * All functions clip silently to the canvas bounds (out-of-range coordinates
 * are ignored). Colors must already be packed (`parseColor` handles that at
 * the `Canvas` API boundary).
 */

import type { PackedColor } from '../core/color.js';

export interface PixelStore {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
}

export function setPixel(store: PixelStore, x: number, y: number, color: PackedColor): void {
  if (x < 0 || y < 0 || x >= store.width || y >= store.height) return;
  store.pixels[y * store.width + x] = color;
}

export function drawLine(
  store: PixelStore,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: PackedColor,
): void {
  // Bresenham's line algorithm.
  let cx = Math.trunc(x0);
  let cy = Math.trunc(y0);
  const ex = Math.trunc(x1);
  const ey = Math.trunc(y1);
  const dx = Math.abs(ex - cx);
  const dy = -Math.abs(ey - cy);
  const sx = cx < ex ? 1 : -1;
  const sy = cy < ey ? 1 : -1;
  let err = dx + dy;

  for (;;) {
    setPixel(store, cx, cy, color);
    if (cx === ex && cy === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      cx += sx;
    }
    if (e2 <= dx) {
      err += dx;
      cy += sy;
    }
  }
}

export function drawRect(
  store: PixelStore,
  x: number,
  y: number,
  w: number,
  h: number,
  color: PackedColor,
  opts?: { fill?: boolean },
): void {
  if (w <= 0 || h <= 0) return;
  if (opts?.fill) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        setPixel(store, xx, yy, color);
      }
    }
    return;
  }
  // Outline.
  for (let xx = x; xx < x + w; xx++) {
    setPixel(store, xx, y, color);
    setPixel(store, xx, y + h - 1, color);
  }
  for (let yy = y; yy < y + h; yy++) {
    setPixel(store, x, yy, color);
    setPixel(store, x + w - 1, yy, color);
  }
}

export function drawCircle(
  store: PixelStore,
  cx: number,
  cy: number,
  r: number,
  color: PackedColor,
  opts?: { fill?: boolean },
): void {
  if (r < 0) return;
  if (r === 0) {
    setPixel(store, cx, cy, color);
    return;
  }
  // Midpoint circle algorithm.
  let x = r;
  let y = 0;
  let err = 1 - r;

  const hline = (yy: number, fromX: number, toX: number) => {
    for (let xx = fromX; xx <= toX; xx++) setPixel(store, xx, yy, color);
  };

  while (x >= y) {
    if (opts?.fill) {
      hline(cy + y, cx - x, cx + x);
      hline(cy - y, cx - x, cx + x);
      hline(cy + x, cx - y, cx + y);
      hline(cy - x, cx - y, cx + y);
    } else {
      setPixel(store, cx + x, cy + y, color);
      setPixel(store, cx - x, cy + y, color);
      setPixel(store, cx + x, cy - y, color);
      setPixel(store, cx - x, cy - y, color);
      setPixel(store, cx + y, cy + x, color);
      setPixel(store, cx - y, cy + x, color);
      setPixel(store, cx + y, cy - x, color);
      setPixel(store, cx - y, cy - x, color);
    }
    y++;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x--;
      err += 2 * (y - x) + 1;
    }
  }
}

/** 4-way iterative flood fill. Replaces the region matching the seed pixel. */
export function floodFill(store: PixelStore, x: number, y: number, color: PackedColor): void {
  if (x < 0 || y < 0 || x >= store.width || y >= store.height) return;
  const target = store.pixels[y * store.width + x]!;
  if (target === color) return;

  const stack: Array<[number, number]> = [[x, y]];
  while (stack.length > 0) {
    const [px, py] = stack.pop()!;
    if (px < 0 || py < 0 || px >= store.width || py >= store.height) continue;
    const i = py * store.width + px;
    if (store.pixels[i] !== target) continue;
    store.pixels[i] = color;
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
}

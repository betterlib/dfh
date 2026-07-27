import { readFile, writeFile } from 'node:fs/promises';
import { Animation } from '../core/Animation.js';
import { Canvas } from '../core/Canvas.js';
import { parseColor } from '../core/color.js';
import { Palette } from '../core/Palette.js';

/** Shared CLI helpers for loading/saving canvases, animations and palettes. */

export async function loadCanvas(file: string): Promise<Canvas> {
  const text = await readFile(file, 'utf8');
  return Canvas.fromJSON(text);
}

export async function saveCanvas(canvas: Canvas, file: string): Promise<void> {
  await writeFile(file, canvas.toJSON(), 'utf8');
}

export async function loadAnimation(file: string): Promise<Animation> {
  const text = await readFile(file, 'utf8');
  return Animation.fromJSON(text);
}

export async function saveAnimation(anim: Animation, file: string): Promise<void> {
  await writeFile(file, anim.toJSON(), 'utf8');
}

/** Load a shared palette file: `{ "colors": [...] }` or a bare array. */
export async function loadPalette(file: string | undefined): Promise<Palette | undefined> {
  if (!file) return undefined;
  const data = JSON.parse(await readFile(file, 'utf8')) as { colors?: string[] } | string[];
  const colors = Array.isArray(data) ? data : data.colors;
  if (!Array.isArray(colors)) {
    throw new Error(`Invalid palette file "${file}": expected { "colors": [...] } or an array`);
  }
  // Validate entries up front; Palette.from accepts them directly.
  for (const c of colors) parseColor(c);
  return Palette.from(colors);
}

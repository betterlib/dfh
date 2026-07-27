// Generates the DFH logo and icon using dfh itself (dogfooding).
// Requires a build first: `pnpm build && node scripts/gen-logo.mjs`
//
// Layout (75x9 canvas):
//   - a 7x7 "dotted frame" icon with a filled center dot (the "dot frame")
//   - the wordmark "DOT FRAME HELPER" in a 3x5 pixel font
// Colors follow the GitHub dark palette so the logo reads well on both
// light and dark themes.

import { mkdir } from 'node:fs/promises';
import { Canvas, Palette } from 'dfh';

const pal = Palette.from([
  '#0d1117', // 0: background
  '#58a6ff', // 1: frame dots
  '#f78166', // 2: center dot
  '#e6edf3', // 3: text
]);
const [BG, FRAME, DOT, TEXT] = [pal.index(0), pal.index(1), pal.index(2), pal.index(3)];

// 3x5 pixel font (only the glyphs needed for "DOT FRAME HELPER").
const FONT = {
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  F: ['###', '#..', '##.', '#..', '#..'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  E: ['###', '#..', '##.', '#..', '###'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  ' ': ['...', '...', '...', '...', '...'],
};

/** A 7x7 frame made of dots, with a single filled pixel in the center. */
function drawDotFrame(c, ox, oy) {
  for (let i = 0; i < 7; i += 2) {
    c.dot(ox + i, oy, FRAME);
    c.dot(ox + i, oy + 6, FRAME);
    c.dot(ox, oy + i, FRAME);
    c.dot(ox + 6, oy + i, FRAME);
  }
  c.dot(ox + 3, oy + 3, DOT);
}

function drawText(c, text, ox, oy) {
  let x = ox;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`missing glyph: ${ch}`);
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        if (glyph[gy][gx] === '#') c.dot(x + gx, oy + gy, TEXT);
      }
    }
    x += 4;
  }
}

await mkdir('assets', { recursive: true });

// Logo: icon + wordmark, 75x9 -> 600x72 at scale 8.
const logo = new Canvas(75, 9).use(pal).bg(BG);
drawDotFrame(logo, 1, 1);
drawText(logo, 'DOT FRAME HELPER', 11, 2);
await logo.toPNG('assets/logo.png', { scale: 8 });
await logo.toSVG('assets/logo.svg', { scale: 8, title: 'DFH — Dot Frame Helper' });

// Icon only: 9x9 (1px padding) -> 288x288 at scale 32.
const icon = new Canvas(9, 9).use(pal).bg(BG);
drawDotFrame(icon, 1, 1);
await icon.toPNG('assets/icon.png', { scale: 32 });
await icon.toSVG('assets/icon.svg', { scale: 32, title: 'DFH icon' });

console.log('wrote assets/logo.{png,svg} and assets/icon.{png,svg}');

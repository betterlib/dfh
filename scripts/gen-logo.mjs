// Generates the DFH logo and icon using dfh itself (dogfooding).
// Requires a build first: `pnpm build && node scripts/gen-logo.mjs`
//
// The icon is a 9x9 "dot frame": a solid 1px blue border (the "frame")
// with a 3x3 orange filled center (the "dot").
// The wordmark "DOT FRAME HELPER" uses a 5x5 pixel font.

import { mkdir } from 'node:fs/promises';
import { Canvas, Palette } from 'dfh';

const pal = Palette.from([
  '#0d1117', // 0: background
  '#58a6ff', // 1: frame (blue)
  '#f78166', // 2: center dot (orange)
  '#e6edf3', // 3: text (light)
]);
const [BG, FRAME, DOT, TEXT] = [pal.index(0), pal.index(1), pal.index(2), pal.index(3)];

// 5x5 pixel font — only the glyphs needed for "DOT FRAME HELPER".
// Each glyph is 5 columns wide. Space is 3 columns for tighter word gaps.
const FONT = {
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  F: ['#####', '#....', '###..', '#....', '#....'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  ' ': ['...', '...', '...', '...', '...'],
};

const GLYPH_WIDTH = { ' ': 3 };

/** Draw a 9x9 "dot frame" icon: solid 1px blue border + 3x3 orange center. */
function drawDotFrame(c, ox, oy) {
  // Solid 1px border frame.
  for (let i = 0; i < 9; i++) {
    c.dot(ox + i, oy, FRAME);
    c.dot(ox + i, oy + 8, FRAME);
    c.dot(ox, oy + i, FRAME);
    c.dot(ox + 8, oy + i, FRAME);
  }
  // 3x3 filled orange center at (3,3)–(5,5).
  c.rect(ox + 3, oy + 3, 3, 3, DOT, { fill: true });
}

function drawText(c, text, ox, oy) {
  let x = ox;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`missing glyph: ${ch}`);
    const w = GLYPH_WIDTH[ch] ?? 5;
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < w; gx++) {
        if (glyph[gy][gx] === '#') c.dot(x + gx, oy + gy, TEXT);
      }
    }
    x += w + 1; // 1px gap between glyphs
  }
}

/** Measure the pixel width of a text string (no trailing gap). */
function measureText(text) {
  let w = 0;
  for (const ch of text) {
    if (!(ch in FONT)) throw new Error(`missing glyph: ${ch}`);
    w += (GLYPH_WIDTH[ch] ?? 5) + 1;
  }
  return w - 1; // remove trailing gap
}

await mkdir('assets', { recursive: true });

const WORDMARK = 'DOT FRAME HELPER';
const textW = measureText(WORDMARK);

// Logo: 9x9 icon + 2px gap + wordmark + 1px right padding, vertically centered in 9px.
const logoW = 9 + 2 + textW + 1;
const logo = new Canvas(logoW, 9).use(pal).bg(BG);
drawDotFrame(logo, 0, 0);
drawText(logo, WORDMARK, 11, 2);
await logo.toPNG('assets/logo.png', { scale: 8 });
await logo.toSVG('assets/logo.svg', { scale: 8, title: 'DFH — Dot Frame Helper' });

// Icon only: 9x9 -> 288x288 at scale 32.
const icon = new Canvas(9, 9).use(pal).bg(BG);
drawDotFrame(icon, 0, 0);
console.log(await icon.toASCII({ color: true }));
await icon.toPNG('assets/icon.png', { scale: 32 });
await icon.toSVG('assets/icon.svg', { scale: 32, title: 'DFH icon' });

console.log(`wrote assets/logo.${logoW}x9.png/svg and assets/icon.9x9.png/svg`);

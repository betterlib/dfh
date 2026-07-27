---
name: dfh
description: Generate pixel art (dot art) images and animations with the dfh package. Use when asked to create sprites, icons, pixel-art PNGs/SVGs/GIFs, or when the user wants code that draws pixel art programmatically via the dfh API or the dfh CLI.
---

# dfh — Pixel Art Generation

`dfh` (Dot Frame Helper) creates pixel art from code. Same verbs (`dot`, `line`, `rect`, `fill`, ...) work from the API and the CLI.

## Choose your path

- **One-off image, shell available** → use the CLI (no code to write).
- **Reusable generator, tests, npm script** → use the API (`import { Canvas } from 'dfh'`).

## API quick start

```ts
import { Canvas, Palette, Animation } from 'dfh';

// Still image
const c = new Canvas(16, 16);            // starts fully transparent
c.bg('transparent')
 .dot(0, 0, '#000')
 .line(0, 0, 15, 15, 0xe74c3c)
 .rect(2, 2, 6, 6, [52, 152, 219], { fill: true })
 .circle(11, 5, 2, '#ff0')
 .fill(8, 8, '#3498db')
 .erase(0, 0);

await c.toPNG('out.png', { scale: 8 });  // Buffer if no path
await c.toSVG('out.svg', { scale: 8 });  // string if no path
console.log(c.toASCII());

// Animation -> GIF
const anim = new Animation(16, 16, { fps: 8 });
anim.add(f => f.dot(0, 0, '#000'))
    .add(f => f.dot(1, 0, '#000'));
await anim.toGIF('walk.gif', { scale: 4 });
```

## CLI quick start

```bash
dfh new 16x16 -o sprite.json --bg transparent
dfh draw sprite.json \
  --dot "0,0 #000" \
  --line "0,0 15,15 0xe74c3c" \
  --rect "2,2 6,6 [52,152,219] fill" \
  --circle "11,5 2 #ff0" \
  --fill "8,8 #3498db" \
  --erase "0,0"
dfh export sprite.json out.png --scale 8
dfh export sprite.json out.svg --scale 8
dfh ascii sprite.json --color

dfh anim new 16x16 --fps 8 -o walk.json
dfh anim add walk.json --dot "0,0 #000"
dfh anim add walk.json --dot "1,0 #000"
dfh anim export walk.json walk.gif --scale 4
```

Rules of thumb:
- Quote every color/argument pair that contains `#`, `[`, or spaces: `"0,0 #ff0088"`.
- CLI drawing options repeat; they apply grouped by verb (bg → dot → line → rect → circle → fill → erase), not in raw CLI order.
- `--scale` only affects export size (nearest neighbor); drawing is always 1px units.

## Color formats (API and CLI)

| Format | API | CLI |
|--------|-----|-----|
| Short hex | `'#f00'` | `"#f00"` |
| Hex | `'#ff0000'` | `"#ff0000"` |
| Hex + alpha | `'#ff000080'` | `"#ff000080"` |
| Hex number | `0xff0000` | `0xff0000` |
| RGB array | `[255, 0, 0]` | `"[255,0,0]"` |
| RGBA array | `[255, 0, 0, 128]` | `"[255,0,0,128]"` |
| Transparent | `'transparent'` / `null` | `transparent` / `none` |
| Palette index | `pal.index(2)` (or small int with palette attached) | `@2` |

Palette file for CLI: `{ "colors": ["#000", "#fff"] }`, passed with `--palette palette.json`.

## Practical recipes

### Crisp pixel scaling
Always export with `--scale`/`{ scale }` (e.g. 8–16 for a 16×16 sprite). SVG keeps a 1-unit viewBox and uses `shape-rendering="crispEdges"`.

### Transparent overlay over a background
Keep the canvas transparent while drawing; only flatten at export: `dfh export sprite.json out.png --bg "#ffffff"` or `c.toPNG('out.png', { background: '#fff' })`.

### Deterministic output for tests/CI
`toJSON()`/`toPNG()`/`toSVG()` are deterministic — snapshot them directly.

### Restricted palette (authentic retro feel)
```ts
const pal = Palette.from(['#000000', '#ffffff', '#e74c3c', '#3498db']);
c.use(pal).dot(3, 3, pal.index(2));
```
On the CLI, attach `--palette palette.json` and use `@2`.

## Gotchas

- `dfh draw` mutates the input file unless `-o other.json` is given.
- Out-of-range coordinates are silently clipped (API: `{ strict: true }` to throw).
- Small integers are palette indices **only** when a palette is attached; otherwise `0`–`0xffffff` are hex colors.
- GIF uses a single global palette quantized from the first frame — keep the first frame representative.

## Verifying output

- `dfh ascii sprite.json` for a quick terminal preview.
- PNG: decode round-trip (`fast-png`) or open the file.
- SVG: inspect the `<rect>` count — runs of same-color pixels merge per row.

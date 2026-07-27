# DFH — Agent Guide

**DFH (Dot Frame Helper)** is a small, intuitive npm package for creating **pixel art** (dot art), usable from both a TypeScript/JavaScript **API** and a **CLI**.

- Dual package: **ESM** (`dist/index.js`) + **CJS** (`dist/index.cjs`)
- Core has a minimal dependency footprint; PNG/GIF encoders are the only heavy deps
- Deterministic output: identical inputs produce identical files (safe for tests/CI)

## Repository layout

```
src/
  index.ts            # public API exports
  core/               # Canvas, Palette, Animation, color packing
  draw/pen.ts         # dot/line/rect/circle/fill/erase primitives
  exporters/          # png, svg, gif, ascii, json
  cli/                # commander-based CLI (dfh)
bin/dfh               # git-tracked bin wrapper -> dist/cli/index.cjs
test/                 # vitest suites
skills/dfh/           # agent skill for generating pixel art with dfh
scripts/gen-logo.mjs  # regenerates assets/logo.* and assets/icon.* via dfh itself (needs `pnpm build` first)
assets/               # generated logo/icon (committed; not published to npm)
```

## Commands

| Task | Command |
|------|---------|
| Install | `pnpm install` |
| Build | `pnpm build` |
| Test | `pnpm test` |
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Format + fix | `pnpm format` |

CI sequence: `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

## Conventions

- Language: TypeScript, strict mode, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`.
- Public API docs are written in **English** (README, this file, skills).
- The detailed design doc lives in `.private/DESIGN.md` (Japanese, git-ignored).
- Lint/format is **Biome** (`biome.json`); do not add Prettier/ESLint.
- Tests are **Vitest** in `test/**/*.test.ts`, importing from `src` directly.
- The CLI entry is bundled as CJS only (`dist/cli/index.cjs`); `bin/dfh` uses `createRequire`.

## Key API surface

```ts
import { Canvas, Palette, Animation } from 'dfh';

const c = new Canvas(16, 16);
c.use(Palette.from(['#000', '#fff']))
 .bg('transparent')
 .dot(0, 0, '#000')
 .line(0, 0, 15, 15, 0xe74c3c)
 .rect(2, 2, 6, 6, [52, 152, 219], { fill: true })
 .fill(8, 8, 1)
 .erase(0, 0);

await c.toPNG('out.png', { scale: 8 });
await c.toSVG('out.svg', { scale: 8 });
console.log(c.toASCII());

const anim = new Animation(16, 16, { fps: 8 });
anim.add(f => f.dot(0, 0, '#000')).add(f => f.dot(1, 0, '#000'));
await anim.toGIF('walk.gif');
```

Color inputs accepted everywhere: `'#rgb'`, `'#rrggbb'`, `'#rrggbbaa'`, `0xrrggbb(aa)`, `[r,g,b]`, `[r,g,b,a]`, `'transparent'`/`'none'`/`null`, and palette indices (small integers when a palette is attached, or explicit `palette.index(n)`).

## When generating pixel art with dfh

Use the bundled skill in `skills/dfh/SKILL.md` — it contains color-format tables, CLI recipes, and export examples.

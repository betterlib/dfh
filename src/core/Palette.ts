import {
  type ColorInput,
  type PackedColor,
  type PaletteIndex,
  parseColor,
  toHexRgb,
} from './color.js';

/**
 * An ordered set of colors addressable by index.
 *
 * When attached to a `Canvas` via `canvas.use(palette)`, small integers in
 * color arguments are interpreted as palette indices.
 */
export class Palette {
  readonly #colors: PackedColor[];

  private constructor(colors: PackedColor[]) {
    this.#colors = colors;
  }

  /** Create a palette from color inputs (hex strings recommended). */
  static from(colors: readonly ColorInput[]): Palette {
    return new Palette(colors.map((c) => parseColor(c)));
  }

  /** Reconstruct from a serialized JSON palette (`"#rrggbb"` strings). */
  static fromJSON(json: readonly string[] | null | undefined): Palette | undefined {
    if (!json) return undefined;
    return Palette.from(json);
  }

  get length(): number {
    return this.#colors.length;
  }

  /** Get the `#rrggbb` hex string at index `n` (supports negative indices). */
  at(n: number): string {
    return toHexRgb(this.getPacked(n));
  }

  /** Alias of `at(n)` for ergonomic access. */
  color(n: number): string {
    return this.at(n);
  }

  /** Get the packed RGBA value at index `n`. Throws when out of range. */
  getPacked(n: number): PackedColor {
    const idx = n < 0 ? this.#colors.length + n : n;
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.#colors.length) {
      throw new Error(`Palette index out of range: ${n} (palette length ${this.#colors.length})`);
    }
    return this.#colors[idx]!;
  }

  /** Append a color and return its new index. */
  add(color: ColorInput): number {
    this.#colors.push(parseColor(color));
    return this.#colors.length - 1;
  }

  /** Find the index of an exact color match, or -1. */
  indexOf(color: ColorInput): number {
    const packed = parseColor(color, this);
    return this.#colors.indexOf(packed);
  }

  /** Create an explicit, unambiguous palette index reference. */
  index(n: number): PaletteIndex {
    if (!Number.isInteger(n) || n < 0 || n >= this.#colors.length) {
      throw new Error(`Palette index out of range: ${n} (palette length ${this.#colors.length})`);
    }
    return { __paletteIndex: n };
  }

  /** Serialize to a deterministic JSON array of `#rrggbb` strings. */
  toJSON(): string[] {
    return this.#colors.map((c) => toHexRgb(c));
  }
}

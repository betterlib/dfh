import { drawCircle, drawLine, drawRect, floodFill, setPixel } from '../draw/pen.js';
import { toAscii } from '../exporters/ascii.js';
import { parseCanvasJson, serializeCanvas } from '../exporters/json.js';
import { encodePng } from '../exporters/png.js';
import { flattenOver } from '../exporters/rgba.js';
import { writeSvg } from '../exporters/svg.js';
import { type ImportOptions, importImage } from '../importers/image.js';
import {
  type ColorInput,
  type PackedColor,
  parseColor,
  type RgbaTuple,
  unpackRgba,
} from './color.js';
import { Palette } from './Palette.js';

export interface CanvasOptions {
  /** Initial background fill. Defaults to fully transparent. */
  bg?: ColorInput;
}

export interface ExportOptions {
  /** Output scale (integer, default 1). */
  scale?: number;
  /** Fill transparent pixels with this color before exporting. */
  background?: ColorInput;
}

export interface DrawOptions {
  /** When true, throw on out-of-range coordinates instead of silently ignoring them. */
  strict?: boolean;
}

/**
 * A single pixel-art frame: a `width` x `height` grid of packed RGBA pixels.
 *
 * All drawing methods are chainable and silently clip to the canvas bounds.
 */
export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
  #palette?: Palette;
  #strict: boolean;

  constructor(width: number, height: number, opts?: CanvasOptions & DrawOptions) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new Error(`Invalid canvas size: ${width}x${height}`);
    }
    this.width = width;
    this.height = height;
    this.pixels = new Uint32Array(width * height); // zero-initialized = transparent
    this.#strict = opts?.strict ?? false;
    if (opts?.bg !== undefined) {
      this.bg(opts.bg);
    }
  }

  // ------------------------------------------------------------- palette

  /** Attach a palette (enables small-integer palette indices in color args). */
  use(palette: Palette): this {
    this.#palette = palette;
    return this;
  }

  /** The attached palette, if any. */
  get palette(): Palette | undefined {
    return this.#palette;
  }

  // ------------------------------------------------------------- drawing

  /** Fill the entire canvas with one color (may be transparent). */
  bg(color: ColorInput): this {
    this.pixels.fill(this.#resolve(color));
    return this;
  }

  /** Set a single pixel. */
  dot(x: number, y: number, color: ColorInput): this {
    this.#check(x, y);
    setPixel(this, x, y, this.#resolve(color));
    return this;
  }

  /** Draw a straight line (Bresenham). */
  line(x0: number, y0: number, x1: number, y1: number, color: ColorInput): this {
    drawLine(this, x0, y0, x1, y1, this.#resolve(color));
    return this;
  }

  /** Draw a rectangle. Pass `{ fill: true }` for a filled rect. */
  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: ColorInput,
    opts?: { fill?: boolean },
  ): this {
    drawRect(this, x, y, w, h, this.#resolve(color), opts);
    return this;
  }

  /** Draw a circle. Pass `{ fill: true }` for a filled circle. */
  circle(cx: number, cy: number, r: number, color: ColorInput, opts?: { fill?: boolean }): this {
    drawCircle(this, cx, cy, r, this.#resolve(color), opts);
    return this;
  }

  /** Flood fill (bucket) starting at `(x, y)`. */
  fill(x: number, y: number, color: ColorInput): this {
    this.#check(x, y);
    floodFill(this, x, y, this.#resolve(color));
    return this;
  }

  /** Erase a single pixel (make transparent). */
  erase(x: number, y: number): this {
    this.#check(x, y);
    setPixel(this, x, y, 0);
    return this;
  }

  /** Clear the whole canvas to transparent. */
  clear(): this {
    this.pixels.fill(0);
    return this;
  }

  // ------------------------------------------------------------- reading

  /** Read a pixel as `[r, g, b, a]`. Out-of-range returns `[0, 0, 0, 0]`. */
  get(x: number, y: number): RgbaTuple {
    if (!this.has(x, y)) return [0, 0, 0, 0];
    return unpackRgba(this.pixels[y * this.width + x] as PackedColor);
  }

  /** Whether `(x, y)` lies inside the canvas. */
  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  // ------------------------------------------------------------- copy/composite

  /** Composite another canvas on top at `(x, y)` (source over, respecting alpha). */
  paste(src: Canvas, x: number, y: number): this {
    for (let sy = 0; sy < src.height; sy++) {
      for (let sx = 0; sx < src.width; sx++) {
        const dx = x + sx;
        const dy = y + sy;
        if (!this.has(dx, dy)) continue;
        const sp = src.pixels[sy * src.width + sx]!;
        const sa = (sp >>> 24) & 0xff;
        if (sa === 0) continue;
        const i = dy * this.width + dx;
        if (sa === 255) {
          this.pixels[i] = sp;
          continue;
        }
        // Alpha blend over destination.
        const dp = this.pixels[i]!;
        const [sr, sg, sb] = unpackRgba(sp);
        const [dr, dg, db, da] = unpackRgba(dp);
        const outA = sa + (da * (255 - sa)) / 255;
        const blend = (s: number, d: number) =>
          Math.round((s * sa + d * da * (1 - sa / 255)) / (outA || 1));
        this.pixels[i] =
          ((Math.round(outA) << 24) |
            (blend(sb, db) << 16) |
            (blend(sg, dg) << 8) |
            blend(sr, dr)) >>>
          0;
      }
    }
    return this;
  }

  /** Return a new canvas with the given region copied out. */
  crop(x: number, y: number, w: number, h: number): Canvas {
    const out = new Canvas(w, h);
    if (this.#palette) out.use(this.#palette);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        if (this.has(x + xx, y + yy)) {
          out.pixels[yy * w + xx] = this.pixels[(y + yy) * this.width + (x + xx)]!;
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------- export

  /** Export as PNG. Returns a `Buffer` when no path is given. */
  async toPNG(path?: string, opts?: ExportOptions): Promise<Buffer | void> {
    const pixels = this.#exportPixels(opts);
    const pngOpts: { scale?: number; path?: string } = {};
    if (opts?.scale !== undefined) pngOpts.scale = opts.scale;
    if (path !== undefined) pngOpts.path = path;
    return encodePng(this.width, this.height, pixels, pngOpts);
  }

  /** Export as SVG. Returns a string when no path is given. */
  async toSVG(path?: string, opts?: ExportOptions & { title?: string }): Promise<string | void> {
    const svgOpts: { scale?: number; background?: number; title?: string; path?: string } = {};
    if (opts?.scale !== undefined) svgOpts.scale = opts.scale;
    if (opts?.background !== undefined) svgOpts.background = this.#resolve(opts.background);
    if (opts?.title !== undefined) svgOpts.title = opts.title;
    if (path !== undefined) svgOpts.path = path;
    return writeSvg(this.width, this.height, this.pixels, svgOpts);
  }

  /** Render to an ASCII string. */
  toASCII(opts?: { color?: boolean }): string {
    return toAscii(this.width, this.height, this.pixels, opts);
  }

  /** Deterministic JSON serialization. */
  toJSON(): string {
    return serializeCanvas(this.width, this.height, this.pixels, this.#palette);
  }

  /** Reconstruct a canvas from `toJSON()` output. */
  static fromJSON(json: string): Canvas {
    const data = parseCanvasJson(json);
    const canvas = new Canvas(data.w, data.h);
    const palette = Palette.fromJSON(data.palette);
    if (palette) canvas.use(palette);
    canvas.pixels.set(data.pixels);
    return canvas;
  }

  /**
   * Import a PNG image as a canvas, downscaling by block-averaging and
   * optionally quantizing colors. See `importImage()` for option details.
   */
  static async fromImage(path: string, opts?: ImportOptions): Promise<Canvas> {
    const { canvas } = await importImage(path, opts);
    return canvas;
  }

  // ------------------------------------------------------------- internals

  #resolve(color: ColorInput): PackedColor {
    return parseColor(color, this.#palette);
  }

  #check(x: number, y: number): void {
    if (this.#strict && !this.has(x, y)) {
      throw new RangeError(`Coordinate out of range: (${x}, ${y}) on ${this.width}x${this.height}`);
    }
  }

  #exportPixels(opts?: ExportOptions): Uint32Array {
    if (opts?.background !== undefined) {
      return flattenOver(this.pixels, this.#resolve(opts.background));
    }
    return this.pixels;
  }
}

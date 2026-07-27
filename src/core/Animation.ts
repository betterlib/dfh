import { encodeGif } from '../exporters/gif.js';
import { parseAnimationJson, serializeAnimation } from '../exporters/json.js';
import { flattenOver } from '../exporters/rgba.js';
import { Canvas, type ExportOptions } from './Canvas.js';
import { type ColorInput, parseColor } from './color.js';
import { Palette } from './Palette.js';

export interface AnimationOptions {
  /** Frames per second (default 12). */
  fps?: number;
  /** Background fill applied to every new frame. */
  bg?: ColorInput;
}

/**
 * A sequence of `Canvas` frames with an `fps`, exportable to GIF.
 */
export class Animation {
  readonly width: number;
  readonly height: number;
  fps: number;
  readonly #frames: Canvas[] = [];
  #palette?: Palette;
  #bg?: ColorInput;

  constructor(width: number, height: number, opts?: AnimationOptions) {
    this.width = width;
    this.height = height;
    this.fps = opts?.fps ?? 12;
    this.#bg = opts?.bg;
  }

  /** Attach a palette; applied to all frames (existing and future). */
  use(palette: Palette): this {
    this.#palette = palette;
    for (const f of this.#frames) f.use(palette);
    return this;
  }

  get palette(): Palette | undefined {
    return this.#palette;
  }

  /**
   * Append a frame.
   *
   * - no argument: a fresh frame (with the animation background, if set)
   * - a `Canvas`: added as-is (must match dimensions)
   * - a callback: invoked with a fresh frame for drawing
   */
  add(frame?: Canvas | ((f: Canvas) => void)): this {
    if (frame instanceof Canvas) {
      if (frame.width !== this.width || frame.height !== this.height) {
        throw new Error(
          `Frame size mismatch: got ${frame.width}x${frame.height}, expected ${this.width}x${this.height}`,
        );
      }
      this.#frames.push(frame);
      return this;
    }
    if (frame !== undefined && typeof frame !== 'function') {
      throw new TypeError('add() expects a Canvas instance or a callback');
    }
    const f = new Canvas(this.width, this.height);
    if (this.#palette) f.use(this.#palette);
    if (this.#bg !== undefined) f.bg(this.#bg);
    if (frame) frame(f);
    this.#frames.push(f);
    return this;
  }

  /** Get frame `i`. */
  frame(i: number): Canvas {
    const f = this.#frames[i];
    if (!f) throw new RangeError(`Frame index out of range: ${i} (length ${this.#frames.length})`);
    return f;
  }

  get length(): number {
    return this.#frames.length;
  }

  /** Export as an animated GIF. Returns a `Buffer` when no path is given. */
  async toGIF(path?: string, opts?: ExportOptions & { repeat?: number }): Promise<Buffer | void> {
    let frames: readonly Uint32Array[] = this.#frames.map((f) => f.pixels);
    if (opts?.background !== undefined) {
      const bg = parseColor(opts.background, this.#palette);
      frames = frames.map((f) => flattenOver(f, bg));
    }
    const gifOpts: { scale?: number; repeat?: number; path?: string } = {};
    if (opts?.scale !== undefined) gifOpts.scale = opts.scale;
    if (opts?.repeat !== undefined) gifOpts.repeat = opts.repeat;
    if (path !== undefined) gifOpts.path = path;
    return encodeGif(this.width, this.height, frames, this.fps, gifOpts);
  }

  /** Deterministic JSON serialization. */
  toJSON(): string {
    return serializeAnimation(
      this.width,
      this.height,
      this.fps,
      this.#frames.map((f) => f.pixels),
      this.#palette,
    );
  }

  /** Reconstruct from `toJSON()` output. */
  static fromJSON(json: string): Animation {
    const data = parseAnimationJson(json);
    const anim = new Animation(data.w, data.h, { fps: data.fps });
    const palette = Palette.fromJSON(data.palette);
    if (palette) anim.use(palette);
    for (const frame of data.frames) {
      const c = new Canvas(data.w, data.h);
      c.pixels.set(frame);
      anim.add(c);
    }
    return anim;
  }
}

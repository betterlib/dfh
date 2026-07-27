import { writeFile } from 'node:fs/promises';
import { toHexRgb, unpackRgba } from '../core/color.js';

export interface SvgOptions {
  /** Output pixel scale (default 1). Applied to width/height; viewBox stays at source resolution. */
  scale?: number;
  /** When set, prepend a full-canvas background rect with this packed color. */
  background?: number;
  /** Accessible name for the graphic; emitted as the SVG `<title>` element. */
  title?: string;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Render a pixel buffer to an SVG string.
 *
 * Only non-transparent pixels are emitted. Runs of the same color on the same
 * row are merged into a single `<rect>`. `shape-rendering="crispEdges"` keeps
 * pixels sharp when scaled.
 */
export function toSvg(
  width: number,
  height: number,
  pixels: Uint32Array,
  opts?: SvgOptions,
): string {
  const scale = opts?.scale ?? 1;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`,
  );

  if (opts?.title !== undefined) {
    // Per the SVG spec, <title> should be the first child of <svg>.
    parts.push(`<title>${escapeXml(opts.title)}</title>`);
  }

  if (opts?.background !== undefined) {
    parts.push(`<rect width="${width}" height="${height}" fill="${toHexRgb(opts.background)}"/>`);
  }

  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const packed = pixels[y * width + x]!;
      const [, , , a] = unpackRgba(packed);
      if (a === 0) {
        x++;
        continue;
      }
      // Extend the run while pixels match exactly.
      let runEnd = x + 1;
      while (runEnd < width && pixels[y * width + runEnd] === packed) {
        runEnd++;
      }
      const runWidth = runEnd - x;
      const fill = toHexRgb(packed);
      const opacity =
        a === 255
          ? ''
          : ` fill-opacity="${(a / 255).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}"`;
      parts.push(
        `<rect x="${x}" y="${y}" width="${runWidth}" height="1" fill="${fill}"${opacity}/>`,
      );
      x = runEnd;
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

/** Serialize to SVG and optionally write to disk. Returns the string when no path is given. */
export async function writeSvg(
  width: number,
  height: number,
  pixels: Uint32Array,
  opts?: SvgOptions & { path?: string },
): Promise<string | void> {
  const svg = toSvg(width, height, pixels, opts);
  if (opts?.path) {
    await writeFile(opts.path, svg, 'utf8');
    return;
  }
  return svg;
}

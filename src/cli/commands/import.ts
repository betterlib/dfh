import { writeFile } from 'node:fs/promises';
import type { Command } from 'commander';
import consola from 'consola';
import { type ColorMode, importImage } from '../../importers/image.js';
import { loadPalette } from '../context.js';
import { parseCliColor } from '../parse-color.js';

interface ImportCliOptions {
  output: string;
  scale?: string;
  colors?: string;
  dither?: boolean;
  bg?: string;
  palette?: string;
  exportScale?: string;
}

/** Parse the `--colors` token into a `ColorMode`. */
function parseColorMode(token: string | undefined): ColorMode | undefined {
  if (token === undefined) return undefined;
  const t = token.trim().toLowerCase();
  if (t === 'full' || t === 'rgb565' || t === 'rgb332' || t === 'rgb222') return t;
  const n = Number.parseInt(t, 10);
  if (Number.isInteger(n) && n >= 1) return n;
  throw new Error(
    `Invalid --colors value: "${token}" (expected 'full', 'rgb565', 'rgb332', 'rgb222', or a number >= 1)`,
  );
}

export function registerImport(program: Command): void {
  program
    .command('import')
    .description(
      'Import a PNG image as a canvas JSON or directly as PNG/SVG (dot-ify by downscale + color quantization)',
    )
    .argument('<image>', 'input PNG file path')
    .requiredOption('-o, --output <file>', 'output file (.json canvas | .png | .svg)')
    .option('--scale <N>', 'downscale factor (source pixels per dot, default 1)', '1')
    .option(
      '--colors <mode>',
      "color reduction: 'full' | 'rgb565' | 'rgb332' | 'rgb222' | <N> (default full)",
    )
    .option('--dither', 'enable Floyd–Steinberg dithering when quantizing')
    .option('--bg <color>', 'flatten transparency onto this color')
    .option('--palette <file>', 'snap colors to the given palette JSON file')
    .option('--export-scale <N>', 'output image scale (PNG/SVG only, default 8)', '8')
    .action(async (image: string, opts: ImportCliOptions) => {
      const scale = Number.parseInt(opts.scale ?? '1', 10);
      if (!Number.isInteger(scale) || scale < 1) {
        throw new Error(`Invalid --scale value: "${opts.scale}" (expected integer >= 1)`);
      }
      const colors = parseColorMode(opts.colors);
      const palette = await loadPalette(opts.palette);

      const { canvas } = await importImage(image, {
        scale,
        colors,
        dither: opts.dither,
        background: opts.bg !== undefined ? parseCliColor(opts.bg) : undefined,
        palette,
      });

      const out = opts.output.toLowerCase();
      const colorInfo =
        colors === undefined || colors === 'full'
          ? 'full color'
          : typeof colors === 'number'
            ? `${colors} colors`
            : colors;

      if (out.endsWith('.png')) {
        const exportScale = Number.parseInt(opts.exportScale ?? '8', 10);
        await canvas.toPNG(opts.output, { scale: exportScale });
      } else if (out.endsWith('.svg')) {
        const exportScale = Number.parseInt(opts.exportScale ?? '8', 10);
        await canvas.toSVG(opts.output, { scale: exportScale });
      } else {
        await writeFile(opts.output, canvas.toJSON(), 'utf8');
      }
      consola.success(
        `Imported ${image} -> ${canvas.width}x${canvas.height} canvas (${colorInfo}) -> ${opts.output}`,
      );
    });
}

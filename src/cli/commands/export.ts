import { extname } from 'node:path';
import type { Command } from 'commander';
import consola from 'consola';
import { loadCanvas, loadPalette } from '../context.js';
import { parseCliColor } from '../parse-color.js';

interface ExportOptions {
  scale?: string;
  bg?: string;
  palette?: string;
}

export function registerExport(program: Command): void {
  program
    .command('export')
    .description('Export a canvas JSON file to PNG or SVG (chosen by extension)')
    .argument('<file>', 'canvas JSON file')
    .argument('<out>', 'output file (.png or .svg)')
    .option('--scale <n>', 'output scale (default 1)')
    .option('--bg <color>', 'fill transparent pixels with this color')
    .option('--palette <file>', 'shared palette JSON file')
    .action(async (file: string, out: string, opts: ExportOptions) => {
      const canvas = await loadCanvas(file);
      const palette = await loadPalette(opts.palette);
      if (palette) canvas.use(palette);
      const exportOpts: { scale?: number; background?: ReturnType<typeof parseCliColor> } = {};
      if (opts.scale) exportOpts.scale = Number.parseInt(opts.scale, 10);
      if (opts.bg !== undefined) exportOpts.background = parseCliColor(opts.bg);
      const ext = extname(out).toLowerCase();
      if (ext === '.png') {
        await canvas.toPNG(out, exportOpts);
      } else if (ext === '.svg') {
        await canvas.toSVG(out, exportOpts);
      } else {
        throw new Error(`Unsupported export extension "${ext}" (use .png or .svg)`);
      }
      consola.success(`Exported ${out}`);
    });
}

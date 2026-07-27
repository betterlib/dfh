import { writeFile } from 'node:fs/promises';
import type { Command } from 'commander';
import consola from 'consola';
import { Canvas } from '../../core/Canvas.js';
import { loadPalette } from '../context.js';
import { parseCliColor, parseSize } from '../parse-color.js';

interface NewOptions {
  output: string;
  bg?: string;
  palette?: string;
}

export function registerNew(program: Command): void {
  program
    .command('new')
    .description('Create a new canvas JSON file')
    .argument('<size>', 'canvas size, e.g. 16x16')
    .requiredOption('-o, --output <file>', 'output JSON file')
    .option('--bg <color>', 'background color (default: transparent)')
    .option('--palette <file>', 'shared palette JSON file')
    .action(async (size: string, opts: NewOptions) => {
      const [w, h] = parseSize(size);
      const canvas = new Canvas(w, h);
      const palette = await loadPalette(opts.palette);
      if (palette) canvas.use(palette);
      if (opts.bg !== undefined) canvas.bg(parseCliColor(opts.bg));
      await writeFile(opts.output, canvas.toJSON(), 'utf8');
      consola.success(`Created ${w}x${h} canvas -> ${opts.output}`);
    });
}

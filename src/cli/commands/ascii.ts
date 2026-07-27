import type { Command } from 'commander';
import { loadCanvas } from '../context.js';

interface AsciiOptions {
  color?: boolean;
}

export function registerAscii(program: Command): void {
  program
    .command('ascii')
    .description('Print a canvas JSON file to the terminal as ASCII art')
    .argument('<file>', 'canvas JSON file')
    .option('--color', 'use 24-bit ANSI colors')
    .action(async (file: string, opts: AsciiOptions) => {
      const canvas = await loadCanvas(file);
      process.stdout.write(`${canvas.toASCII({ color: opts.color ?? false })}\n`);
    });
}

import type { Command } from 'commander';
import consola from 'consola';
import { loadCanvas, loadPalette, saveCanvas } from '../context.js';
import { applyDrawFlags, collect, type DrawFlags } from '../ops.js';

interface DrawOptions extends DrawFlags {
  output?: string;
  palette?: string;
}

export function registerDraw(program: Command): void {
  program
    .command('draw')
    .description('Apply drawing operations to a canvas JSON file')
    .argument('<file>', 'canvas JSON file')
    .option('-o, --output <file>', 'output file (default: overwrite input)')
    .option('--palette <file>', 'shared palette JSON file (overrides stored palette)')
    .option('--bg <color>', 'fill background', collect, [])
    .option('--dot <point color>', 'set a pixel: "x,y COLOR"', collect, [])
    .option('--line <from to color>', 'draw a line: "x0,y0 x1,y1 COLOR"', collect, [])
    .option('--rect <point size color [fill]>', 'draw a rect: "x,y w,h COLOR [fill]"', collect, [])
    .option(
      '--circle <center r color [fill]>',
      'draw a circle: "cx,cy r COLOR [fill]"',
      collect,
      [],
    )
    .option('--fill <point color>', 'flood fill: "x,y COLOR"', collect, [])
    .option('--erase <point>', 'erase a pixel: "x,y"', collect, [])
    .action(async (file: string, opts: DrawOptions) => {
      const canvas = await loadCanvas(file);
      const palette = await loadPalette(opts.palette);
      if (palette) canvas.use(palette);
      applyDrawFlags(canvas, opts);
      const out = opts.output ?? file;
      await saveCanvas(canvas, out);
      consola.success(`Saved ${canvas.width}x${canvas.height} canvas -> ${out}`);
    });
}

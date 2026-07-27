import { writeFile } from 'node:fs/promises';
import type { Command } from 'commander';
import consola from 'consola';
import { Animation } from '../../core/Animation.js';
import { loadAnimation, loadPalette, saveAnimation } from '../context.js';
import { applyDrawFlags, collect, type DrawFlags } from '../ops.js';
import { parseCliColor, parseSize } from '../parse-color.js';

interface AnimNewOptions {
  output: string;
  fps?: string;
  bg?: string;
  palette?: string;
}

interface AnimAddOptions extends DrawFlags {
  palette?: string;
}

interface AnimExportOptions {
  scale?: string;
  bg?: string;
  repeat?: string;
  palette?: string;
}

export function registerAnim(program: Command): void {
  const anim = program.command('anim').description('Create and export animations');

  anim
    .command('new')
    .description('Create a new animation JSON file')
    .argument('<size>', 'frame size, e.g. 16x16')
    .requiredOption('-o, --output <file>', 'output JSON file')
    .option('--fps <n>', 'frames per second (default 12)')
    .option('--bg <color>', 'background color for every frame')
    .option('--palette <file>', 'shared palette JSON file')
    .action(async (size: string, opts: AnimNewOptions) => {
      const [w, h] = parseSize(size);
      const animOpts: { fps?: number; bg?: ReturnType<typeof parseCliColor> } = {};
      if (opts.fps) animOpts.fps = Number.parseInt(opts.fps, 10);
      if (opts.bg !== undefined) animOpts.bg = parseCliColor(opts.bg);
      const a = new Animation(w, h, animOpts);
      const palette = await loadPalette(opts.palette);
      if (palette) a.use(palette);
      await writeFile(opts.output, a.toJSON(), 'utf8');
      consola.success(`Created ${w}x${h} animation -> ${opts.output}`);
    });

  anim
    .command('add')
    .description('Append a frame and apply drawing operations to it')
    .argument('<file>', 'animation JSON file')
    .option('--palette <file>', 'shared palette JSON file')
    .option('--bg <color>', 'fill frame background', collect, [])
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
    .action(async (file: string, opts: AnimAddOptions) => {
      const a = await loadAnimation(file);
      const palette = await loadPalette(opts.palette);
      if (palette) a.use(palette);
      a.add((f) => applyDrawFlags(f, opts));
      await saveAnimation(a, file);
      consola.success(`Appended frame (${a.length} total) -> ${file}`);
    });

  anim
    .command('export')
    .description('Export an animation JSON file to GIF')
    .argument('<file>', 'animation JSON file')
    .argument('<out>', 'output .gif file')
    .option('--scale <n>', 'output scale (default 1)')
    .option('--bg <color>', 'fill transparent pixels with this color')
    .option('--repeat <n>', 'repeat count: 0=forever, -1=once (default 0)')
    .option('--palette <file>', 'shared palette JSON file')
    .action(async (file: string, out: string, opts: AnimExportOptions) => {
      const a = await loadAnimation(file);
      const palette = await loadPalette(opts.palette);
      if (palette) a.use(palette);
      const gifOpts: {
        scale?: number;
        background?: ReturnType<typeof parseCliColor>;
        repeat?: number;
      } = {};
      if (opts.scale) gifOpts.scale = Number.parseInt(opts.scale, 10);
      if (opts.bg !== undefined) gifOpts.background = parseCliColor(opts.bg);
      if (opts.repeat) gifOpts.repeat = Number.parseInt(opts.repeat, 10);
      await a.toGIF(out, gifOpts);
      consola.success(`Exported ${out}`);
    });
}

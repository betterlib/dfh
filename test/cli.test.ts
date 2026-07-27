import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProgram } from '../src/cli/index.js';
import { parseCliColor, parsePoint, parseSize } from '../src/cli/parse-color.js';
import { Canvas } from '../src/core/Canvas.js';

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dfh-cli-'));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function runCli(args: string[]): Promise<void> {
  const program = createProgram();
  program.exitOverride();
  program.configureOutput({ writeErr: () => {} });
  await program.parseAsync(['node', 'dfh', ...args]);
}

describe('CLI parse helpers', () => {
  it('parses sizes', () => {
    expect(parseSize('16x16')).toEqual([16, 16]);
    expect(() => parseSize('16-16')).toThrow(/Invalid size/);
  });

  it('parses points', () => {
    expect(parsePoint('3,4')).toEqual([3, 4]);
    expect(() => parsePoint('3')).toThrow(/Invalid point/);
  });

  it('parses cli colors', () => {
    expect(parseCliColor('#ff0000')).toBe('#ff0000');
    expect(parseCliColor('0xff0000')).toBe(0xff0000);
    expect(parseCliColor('[1,2,3]')).toEqual([1, 2, 3]);
    expect(parseCliColor('transparent')).toBe('transparent');
    expect(parseCliColor('@2')).toEqual({ __paletteIndex: 2 });
  });
});

describe('CLI commands', () => {
  it('new -> draw -> ascii round trip', async () => {
    const file = join(dir, 'sprite.json');
    await runCli(['new', '4x4', '-o', file, '--bg', 'transparent', '--quiet']);

    await runCli(['draw', file, '--dot', '0,0 #ff0000', '--line', '0,1 3,1 #00ff00', '--quiet']);

    const saved = Canvas.fromJSON(await readFile(file, 'utf8'));
    expect(saved.get(0, 0)).toEqual([255, 0, 0, 255]);
    expect(saved.get(2, 1)).toEqual([0, 255, 0, 255]);
  });

  it('export writes a PNG file', async () => {
    const file = join(dir, 'sprite2.json');
    const out = join(dir, 'out.png');
    await runCli(['new', '2x2', '-o', file, '--quiet']);
    await runCli(['draw', file, '--dot', '0,0 #fff', '--quiet']);
    await runCli(['export', file, out, '--scale', '2', '--quiet']);
    const png = await readFile(out);
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
  });

  it('anim new -> add -> export gif', async () => {
    const file = join(dir, 'walk.json');
    const out = join(dir, 'walk.gif');
    await runCli(['anim', 'new', '2x2', '-o', file, '--fps', '4', '--quiet']);
    await runCli(['anim', 'add', file, '--dot', '0,0 #f00', '--quiet']);
    await runCli(['anim', 'add', file, '--dot', '1,1 #0f0', '--quiet']);
    await runCli(['anim', 'export', file, out, '--quiet']);
    const gif = await readFile(out);
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  });

  it('shared palette file enables @index colors', async () => {
    const palFile = join(dir, 'palette.json');
    const { writeFile } = await import('node:fs/promises');
    await writeFile(palFile, JSON.stringify({ colors: ['#000000', '#e74c3c'] }), 'utf8');

    const file = join(dir, 'indexed.json');
    await runCli(['new', '2x2', '-o', file, '--palette', palFile, '--quiet']);
    await runCli(['draw', file, '--palette', palFile, '--dot', '0,0 @1', '--quiet']);

    const saved = Canvas.fromJSON(await readFile(file, 'utf8'));
    expect(saved.get(0, 0)).toEqual([0xe7, 0x4c, 0x3c, 255]);
  });
});

import { decode } from 'fast-png';
import { describe, expect, it } from 'vitest';
import { Canvas } from '../src/core/Canvas.js';

describe('exporters', () => {
  describe('PNG', () => {
    it('encodes a decodable PNG with correct pixels', async () => {
      const c = new Canvas(2, 2).dot(0, 0, '#ff0000').dot(1, 0, '#00ff00').dot(0, 1, '#0000ff');
      const buf = (await c.toPNG()) as Buffer;
      expect(buf).toBeInstanceOf(Buffer);
      const png = decode(buf);
      expect(png.width).toBe(2);
      expect(png.height).toBe(2);
      // top-left pixel = red
      expect([png.data[0], png.data[1], png.data[2], png.data[3]]).toEqual([255, 0, 0, 255]);
      // (1,0) = green
      expect([png.data[4], png.data[5], png.data[6], png.data[7]]).toEqual([0, 255, 0, 255]);
    });

    it('scales with nearest neighbor', async () => {
      const c = new Canvas(1, 1).dot(0, 0, '#ffffff');
      const buf = (await c.toPNG(undefined, { scale: 4 })) as Buffer;
      const png = decode(buf);
      expect(png.width).toBe(4);
      expect(png.height).toBe(4);
    });

    it('flattens transparency over a background', async () => {
      const c = new Canvas(1, 1); // transparent
      const buf = (await c.toPNG(undefined, { background: '#ff0000' })) as Buffer;
      const png = decode(buf);
      expect([png.data[0], png.data[1], png.data[2], png.data[3]]).toEqual([255, 0, 0, 255]);
    });

    it('is deterministic', async () => {
      const c = new Canvas(4, 4).rect(0, 0, 4, 4, '#123456', { fill: true });
      const a = await c.toPNG();
      const b = await c.toPNG();
      expect(Buffer.compare(a as Buffer, b as Buffer)).toBe(0);
    });
  });

  describe('SVG', () => {
    it('emits rects for opaque pixels only', async () => {
      const c = new Canvas(2, 1).dot(0, 0, '#ff0000');
      const svg = (await c.toSVG()) as string;
      expect(svg).toContain('viewBox="0 0 2 1"');
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg).toContain('<rect x="0" y="0" width="1" height="1" fill="#ff0000"/>');
      expect(svg).not.toContain('x="1"');
    });

    it('merges same-color runs on a row', async () => {
      const c = new Canvas(3, 1).bg('#000000');
      const svg = (await c.toSVG()) as string;
      expect(svg).toContain('<rect x="0" y="0" width="3" height="1" fill="#000000"/>');
      expect(svg.match(/<rect/g)?.length).toBe(1);
    });

    it('emits fill-opacity for translucent pixels', async () => {
      const c = new Canvas(1, 1).dot(0, 0, [255, 0, 0, 128]);
      const svg = (await c.toSVG()) as string;
      expect(svg).toContain('fill-opacity="0.502"');
    });

    it('adds a background rect when requested', async () => {
      const c = new Canvas(1, 1);
      const svg = (await c.toSVG(undefined, { background: '#ffffff' })) as string;
      expect(svg).toContain('<rect width="1" height="1" fill="#ffffff"/>');
    });

    it('applies scale to output dimensions', async () => {
      const c = new Canvas(2, 2);
      const svg = (await c.toSVG(undefined, { scale: 8 })) as string;
      expect(svg).toContain('width="16" height="16"');
      expect(svg).toContain('viewBox="0 0 2 2"');
    });

    it('emits an accessible title as the first child', async () => {
      const c = new Canvas(1, 1).dot(0, 0, '#fff');
      const svg = (await c.toSVG(undefined, { title: 'My <pixel> & art' })) as string;
      const titlePos = svg.indexOf('<title>My &lt;pixel&gt; &amp; art</title>');
      expect(titlePos).toBeGreaterThan(-1);
      expect(titlePos).toBeLessThan(svg.indexOf('<rect'));
    });
  });

  describe('ASCII', () => {
    it('renders transparent as space and opaque as a ramp char', () => {
      const c = new Canvas(2, 1).dot(0, 0, '#ffffff');
      const ascii = c.toASCII();
      expect(ascii.length).toBe(2);
      expect(ascii[1]).toBe(' ');
      expect(ascii[0]).not.toBe(' ');
    });
  });
});

export { Animation, type AnimationOptions } from './core/Animation.js';
export { Canvas, type CanvasOptions, type DrawOptions, type ExportOptions } from './core/Canvas.js';
export {
  type ColorInput,
  type PackedColor,
  type PaletteIndex,
  packRgba,
  parseColor,
  type RgbaTuple,
  unpackRgba,
} from './core/color.js';
export { Palette } from './core/Palette.js';
export {
  type ColorMode,
  type ImportOptions,
  type ImportResult,
  importImage,
} from './importers/image.js';

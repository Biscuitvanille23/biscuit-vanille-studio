import { describe, expect, it } from 'vitest';
import { classifyImagePixels } from '../classifyImagePixels';

function solid(width: number, height: number, rgba: readonly [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(rgba, i * 4);
  return data;
}

describe('classifyImagePixels', () => {
  it('classifies a black line drawing on white background as a drawing', () => {
    const width = 64, height = 64;
    const data = solid(width, height, [255, 255, 255, 255]);
    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) data.set([0, 0, 0, 255], (y * width + x) * 4);
    expect(classifyImagePixels(width, height, data)).toBe('drawing');
  });

  it('classifies a rich colorful full-frame image as a photo', () => {
    const width = 64, height = 64;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let pixel = 0; pixel < width * height; pixel++) {
      const value = (pixel * 37) % 256;
      data.set([value, (value * 3) % 256, (value * 7) % 256, 255], pixel * 4);
    }
    expect(classifyImagePixels(width, height, data)).toBe('photo');
  });

  it('falls back to drawing for empty or malformed pixel buffers', () => {
    expect(classifyImagePixels(0, 0, new Uint8ClampedArray(0))).toBe('drawing');
    expect(classifyImagePixels(4, 4, new Uint8ClampedArray(10))).toBe('drawing');
  });
});

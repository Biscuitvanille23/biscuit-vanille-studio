/** Distinct colored bins (>= 0.5% of pixels) beyond which the image is photo-like. */
const PHOTO_COLOR_BIN_LIMIT = 24;
/** Share of pixels far from the dominant luminance beyond which the image is photo-like. */
const PHOTO_INK_FRACTION_LIMIT = 0.6;
/** Quantized channel spread marking a bin as colored rather than gray. */
const COLOR_SPREAD_QUANTA = 2;
export type ImageKind = 'drawing' | 'photo';

/**
 * Pure classifier over RGBA pixels. Flat artwork (few colored inks, mostly
 * background) is a drawing; rich color or full-frame tonal spread is a photo.
 */
export function classifyImagePixels(width: number, height: number, data: Uint8ClampedArray): ImageKind {
  const total = width * height;
  if (total <= 0 || data.length < total * 4) return 'drawing';
  const colorBins = new Uint32Array(4096); // 4 quantized bits per channel
  const luminance = new Uint32Array(256);
  for (let pixel = 0; pixel < total; pixel++) {
    const offset = pixel * 4;
    const alpha = data[offset + 3];
    // Composite on white like the rest of the pipeline, then quantize to 16 levels.
    const r = Math.floor((data[offset] * alpha + 255 * (255 - alpha) + 127) / 255);
    const g = Math.floor((data[offset + 1] * alpha + 255 * (255 - alpha) + 127) / 255);
    const b = Math.floor((data[offset + 2] * alpha + 255 * (255 - alpha) + 127) / 255);
    colorBins[(r >> 4) * 256 + (g >> 4) * 16 + (b >> 4)]++;
    luminance[(77 * r + 150 * g + 29 * b + 128) >> 8]++;
  }
  const binThreshold = Math.max(1, Math.floor(total * 0.005));
  let coloredBins = 0;
  for (let bin = 0; bin < colorBins.length; bin++) {
    if (colorBins[bin] < binThreshold) continue;
    const r = (bin >> 8) * 16 + 8, g = ((bin >> 4) & 15) * 16 + 8, b = (bin & 15) * 16 + 8;
    if (Math.max(r, g, b) - Math.min(r, g, b) >= COLOR_SPREAD_QUANTA * 16) coloredBins++;
  }
  if (coloredBins > PHOTO_COLOR_BIN_LIMIT) return 'photo';
  let modalLuminance = 0, modalCount = 0;
  for (let level = 0; level < 256; level++) {
    if (luminance[level] > modalCount) { modalCount = luminance[level]; modalLuminance = level; }
  }
  let nearBackground = 0;
  for (let level = Math.max(0, modalLuminance - 24); level <= Math.min(255, modalLuminance + 24); level++) {
    nearBackground += luminance[level];
  }
  return 1 - nearBackground / total > PHOTO_INK_FRACTION_LIMIT ? 'photo' : 'drawing';
}

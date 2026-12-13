/**
 * Automatic drawing-vs-photo detection for the simplified import flow.
 * A contrasted drawing is vectorized immediately; a photo is routed to the
 * guided review. Never throws: an undecodable image falls back to 'drawing'
 * so the caller keeps the historical contrast pipeline and its clear errors.
 */
import type { ImageKind } from './classifyImagePixels';
export type { ImageKind };

/** Small working copy: classification does not need source resolution. */
const CLASSIFY_MAX_DIMENSION = 128;

async function decodeToImageData(file: File): Promise<ImageData> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, CLASSIFY_MAX_DIMENSION / bitmap.width, CLASSIFY_MAX_DIMENSION / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D context unavailable.');
    context.drawImage(bitmap, 0, 0, width, height);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

/** Best-effort classification; 'drawing' keeps the safe default on any decode failure. */
export async function classifyRasterImage(file: File): Promise<ImageKind> {
  try {
    if (typeof createImageBitmap !== 'function') return 'drawing';
    const imageData = await decodeToImageData(file);
    // Loaded dynamically so the initial bundle only pays for it on raster import.
    const module = await import('./classifyImagePixels');
    return module.classifyImagePixels(imageData.width, imageData.height, imageData.data);
  } catch {
    return 'drawing';
  }
}

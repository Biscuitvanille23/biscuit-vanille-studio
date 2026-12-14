/**
 * Alpha flattening before vectorization: an image with a transparent
 * background loses its silhouette when the tracer merges "transparent black"
 * and "opaque black" into a single color region (the full-canvas rectangle
 * defect). The alpha channel is the only reliable subject/background
 * separator for such images, so it is resolved before tracing. Fully opaque
 * images (white, black, light or dark backgrounds) pass through untouched.
 */

export type AlphaFlattenMode = 'unchanged' | 'composite' | 'alpha-mask';

export type AlphaFlattened = Readonly<{
  data: Uint8ClampedArray;
  mode: AlphaFlattenMode;
}>;

const FULLY_OPAQUE = 255;
/** Alpha at or above this value belongs to the subject; below, to the background. */
const SUBJECT_ALPHA_THRESHOLD = 128;
/** Above this mean luminance a composited subject is invisible on white. */
const INVISIBLE_ON_WHITE_LUMINANCE = 240;

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Resolve transparency before tracing:
 * - no transparency (or no subject at all): pixels returned untouched;
 * - visible subject: pixels composited over white, keeping interior color
 *   details while giving the tracer two clearly separated regions;
 * - subject invisible on white (light/white silhouette): the alpha channel
 *   alone defines the silhouette (subject black, background white).
 */
export function flattenAlphaChannel(image: Readonly<{
  width: number;
  height: number;
  data: Uint8ClampedArray;
}>): AlphaFlattened {
  const { data, width, height } = image;
  const pixels = width * height;
  let translucent = 0;
  let subjectPixels = 0;
  let subjectLuminanceSum = 0;

  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4;
    const alpha = data[offset + 3];
    if (alpha < FULLY_OPAQUE) translucent += 1;
    if (alpha >= SUBJECT_ALPHA_THRESHOLD) {
      subjectPixels += 1;
      subjectLuminanceSum += luminance(data[offset], data[offset + 1], data[offset + 2]);
    }
  }

  if (translucent === 0 || subjectPixels === 0) {
    return { data, mode: 'unchanged' };
  }

  const flattened = new Uint8ClampedArray(data);

  if (subjectLuminanceSum / subjectPixels >= INVISIBLE_ON_WHITE_LUMINANCE) {
    for (let index = 0; index < pixels; index += 1) {
      const offset = index * 4;
      const value = data[offset + 3] >= SUBJECT_ALPHA_THRESHOLD ? 0 : 255;
      flattened[offset] = value;
      flattened[offset + 1] = value;
      flattened[offset + 2] = value;
      flattened[offset + 3] = FULLY_OPAQUE;
    }
    return { data: flattened, mode: 'alpha-mask' };
  }

  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4;
    const alpha = data[offset + 3] / FULLY_OPAQUE;
    flattened[offset] = data[offset] * alpha + 255 * (1 - alpha);
    flattened[offset + 1] = data[offset + 1] * alpha + 255 * (1 - alpha);
    flattened[offset + 2] = data[offset + 2] * alpha + 255 * (1 - alpha);
    flattened[offset + 3] = FULLY_OPAQUE;
  }
  return { data: flattened, mode: 'composite' };
}

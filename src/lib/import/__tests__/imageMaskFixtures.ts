import { extractClosedContours } from '../../utils/contourExtraction';
/** Minimal ImageData-shaped view for ImageTracer in Node tests. */
export type ImageDataLike = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

type Rect = Readonly<{ x0: number; y0: number; x1: number; y1: number }>;

const DOG: Rect = { x0: 20, y0: 15, x1: 60, y1: 40 };
const EYE: Rect = { x0: 28, y0: 22, x1: 32, y1: 26 };

function inside(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1;
}

export type Options = Readonly<{
  subjectLuminance: number;
  backgroundLuminance?: number;
  interior?: boolean;
  secondShape?: boolean;
}>;

/** A dog-shaped opaque silhouette over fully transparent or opaque pixels. */
export function transparentImage({ subjectLuminance, backgroundLuminance = 0, interior = false, secondShape = false }: Options): ImageDataLike {
  const { width, height } = { width: 80, height: 60 };
  const data = new Uint8ClampedArray(width * height * 4);
  const isSubject = (x: number, y: number): boolean =>
    inside(DOG, x, y)
    || (secondShape && inside({ x0: 66, y0: 46, x1: 74, y1: 54 }, x, y));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const value = isSubject(x, y) ? subjectLuminance : backgroundLuminance;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = isSubject(x, y) ? 255 : 0;
    }
  }
  if (interior) {
    for (let y = EYE.y0; y <= EYE.y1; y++) {
      for (let x = EYE.x0; x <= EYE.x1; x++) {
        const offset = (y * width + x) * 4;
        data[offset] = 255; data[offset + 1] = 255; data[offset + 2] = 255;
      }
    }
  }
  return { width, height, data };
}

/** Same image, but every pixel is opaque (white or black background). */
export function opaqueImage(options: Options): ImageDataLike {
  const image = transparentImage(options);
  for (let index = 3; index < image.data.length; index += 4) image.data[index] = 255;
  return image;
}

export function contoursOf(svg: string): ReturnType<typeof extractClosedContours> {
  return extractClosedContours(svg);
}

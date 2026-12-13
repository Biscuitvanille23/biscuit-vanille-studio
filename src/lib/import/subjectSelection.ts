import { extractClosedContours, signedArea, type NormalizedContour } from '../utils/contourExtraction';

/**
 * Subject selection after vectorization: raster tracers output every color
 * region, including the background sheet that surrounds the artwork. That
 * sheet would be generated as a rectangular cutter wall hiding the real
 * silhouette. Only an unambiguous background sheet is removed, so multi-shape
 * compositions and large filled subjects are preserved.
 */

/** A sheet must dominate the traced canvas by area. */
const BACKGROUND_COVERAGE_RATIO = 0.6;
/** A sheet is nearly rectangular (a border ring), unlike an organic subject. */
const SHEET_RECTANGULARITY_RATIO = 0.85;

type Box = Readonly<{ minX: number; minY: number; maxX: number; maxY: number }>;

function contourBounds(contour: NormalizedContour): Box {
  let minX = Number.POSITIVE_INFINITY, minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY, maxY = Number.NEGATIVE_INFINITY;
  for (const point of contour) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

function boxArea(box: Box): number {
  return (box.maxX - box.minX) * (box.maxY - box.minY);
}

export type SubjectSelection = Readonly<{
  contours: ReadonlyArray<NormalizedContour>;
  removedBackground: boolean;
}>;

/**
 * Remove the background sheet when exactly one dominant, nearly rectangular
 * contour encloses all the others (the traced canvas background). Interior
 * details stay attached to the same build plate as inner walls, so they never
 * become independent cutters, and deliberate holes (a ring, a letter) are
 * preserved. Ambiguous cases — several distinct shapes, a large filled
 * subject with cutouts — are returned untouched.
 */
export function selectSubjectContours(
  contours: ReadonlyArray<NormalizedContour>
): SubjectSelection {
  if (contours.length <= 1) return { contours, removedBackground: false };

  const bounds = contours.map(contourBounds);
  const areas = contours.map(contour => Math.abs(signedArea(contour)));
  const canvasArea = boxArea(bounds.reduce((largest, box) => ({
    minX: Math.min(largest.minX, box.minX), minY: Math.min(largest.minY, box.minY),
    maxX: Math.max(largest.maxX, box.maxX), maxY: Math.max(largest.maxY, box.maxY)
  })));

  for (let index = 0; index < contours.length; index++) {
    const area = areas[index];
    if (area < canvasArea * BACKGROUND_COVERAGE_RATIO) continue;
    // Every other shape must lie inside this candidate sheet.
    const enclosesAll = contours.every((_, other) => other === index
      || (areas[other] <= area
        && bounds[other].minX >= bounds[index].minX
        && bounds[other].minY >= bounds[index].minY
        && bounds[other].maxX <= bounds[index].maxX
        && bounds[other].maxY <= bounds[index].maxY));
    if (!enclosesAll) continue;
    // A background sheet is a thin border ring: nearly rectangular. A filled
    // subject (heart, silhouette) spans its bounds loosely and is kept.
    if (area / boxArea(bounds[index]) < SHEET_RECTANGULARITY_RATIO) continue;
    return {
      contours: contours.filter((_, other) => other !== index),
      removedBackground: true
    };
  }
  return { contours, removedBackground: false };
}

function contourToPathD(contour: NormalizedContour): string {
  const [first, ...rest] = contour;
  return `M${first.x} ${first.y}${rest.map(point => `L${point.x} ${point.y}`).join('')}Z`;
}

export type BackgroundRemoval = Readonly<{
  svg: string;
  removed: boolean;
}>;

/**
 * Generation-time subject selection for raster imports: strip the traced
 * background sheet from a copy of the sketch SVG. The stored import is never
 * modified; vector sources are passed through untouched.
 */
export function removeBackgroundSheet(svgString: string): BackgroundRemoval {
  const selection = selectSubjectContours(extractClosedContours(svgString));
  if (!selection.removedBackground) return { svg: svgString, removed: false };
  const paths = selection.contours
    .map(contour => `<path d="${contourToPathD(contour)}" fill="black"/>`)
    .join('');
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg">${paths}</svg>`,
    removed: true
  };
}

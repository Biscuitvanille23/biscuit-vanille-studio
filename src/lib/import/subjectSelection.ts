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
const DUPLICATE_AREA_RATIO = 1e-3;
const DUPLICATE_DISTANCE_RATIO = 1e-3;
/** Tracing duplicates of small shapes are still offset by about one pixel. */
const DUPLICATE_MIN_DISTANCE = 1;

type Box = Readonly<{ minX: number; minY: number; maxX: number; maxY: number }>;

export type SvgCanvas = Readonly<{ width: number; height: number }>;

function parseSvgCanvas(svgString: string): SvgCanvas | null {
  if (typeof svgString !== 'string' || svgString.length === 0) return null;
  const root = /<svg[^>]*>/i.exec(svgString);
  if (root === null) return null;
  const viewBox = /\bviewBox\s*=\s*"\s*([0-9.eE+-]+)[\s,]+([0-9.eE+-]+)[\s,]+([0-9.eE+-]+)[\s,]+([0-9.eE+-]+)\s*"/.exec(root[0]);
  if (viewBox !== null) {
    const width = Number.parseFloat(viewBox[3]);
    const height = Number.parseFloat(viewBox[4]);
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      return { width, height };
    }
  }
  const width = /\bwidth\s*=\s*"([0-9.]+)"/.exec(root[0]);
  const height = /\bheight\s*=\s*"([0-9.]+)"/.exec(root[0]);
  if (width === null || height === null) return null;
  const parsedWidth = Number.parseFloat(width[1]);
  const parsedHeight = Number.parseFloat(height[1]);
  if (!Number.isFinite(parsedWidth) || !Number.isFinite(parsedHeight)
    || parsedWidth <= 0 || parsedHeight <= 0) return null;
  return { width: parsedWidth, height: parsedHeight };
}

/** A traced sheet always spans the declared canvas; a subject never does. */
function contourSpansCanvas(box: Box, canvas: SvgCanvas): boolean {
  const tolerance = Math.max(canvas.width, canvas.height) * 0.01;
  return box.minX <= tolerance
    && box.minY <= tolerance
    && canvas.width - box.maxX <= tolerance
    && canvas.height - box.maxY <= tolerance;
}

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

function pointDistanceSquared(
  first: Readonly<{ x: number; y: number }>,
  second: Readonly<{ x: number; y: number }>
): number {
  const dx = first.x - second.x;
  const dy = first.y - second.y;
  return dx * dx + dy * dy;
}

function directedContourDistance(
  source: NormalizedContour,
  target: NormalizedContour
): number {
  let maximum = 0;
  for (const sourcePoint of source) {
    let nearest = Number.POSITIVE_INFINITY;
    for (const targetPoint of target) {
      nearest = Math.min(nearest, pointDistanceSquared(sourcePoint, targetPoint));
    }
    maximum = Math.max(maximum, Math.sqrt(nearest));
  }
  return maximum;
}

function contoursCoincide(
  first: NormalizedContour,
  second: NormalizedContour
): boolean {
  const firstBounds = contourBounds(first);
  const secondBounds = contourBounds(second);
  const scale = Math.max(
    Math.hypot(firstBounds.maxX - firstBounds.minX, firstBounds.maxY - firstBounds.minY),
    Math.hypot(secondBounds.maxX - secondBounds.minX, secondBounds.maxY - secondBounds.minY),
    1
  );
  const tolerance = Math.max(
    scale * DUPLICATE_DISTANCE_RATIO,
    DUPLICATE_MIN_DISTANCE
  );
  const firstArea = Math.abs(signedArea(first));
  const secondArea = Math.abs(signedArea(second));
  const areaTolerance = Math.max(firstArea, secondArea, 1) * DUPLICATE_AREA_RATIO;

  if (Math.abs(firstArea - secondArea) > areaTolerance) return false;
  if (
    Math.abs(firstBounds.minX - secondBounds.minX) > tolerance
    || Math.abs(firstBounds.minY - secondBounds.minY) > tolerance
    || Math.abs(firstBounds.maxX - secondBounds.maxX) > tolerance
    || Math.abs(firstBounds.maxY - secondBounds.maxY) > tolerance
  ) return false;

  return Math.max(
    directedContourDistance(first, second),
    directedContourDistance(second, first)
  ) <= tolerance;
}

function deduplicateCoincidentContours(
  contours: ReadonlyArray<NormalizedContour>
): ReadonlyArray<NormalizedContour> {
  const unique: NormalizedContour[] = [];
  for (const contour of contours) {
    if (unique.some(existing => contoursCoincide(existing, contour))) continue;
    unique.push(contour);
  }
  return unique.length === contours.length ? contours : Object.freeze(unique);
}

function pointInPolygon(
  point: Readonly<{ x: number; y: number }>,
  contour: NormalizedContour
): boolean {
  let inside = false;
  for (let index = 0, previous = contour.length - 1; index < contour.length; previous = index++) {
    const current = contour[index];
    const prior = contour[previous];
    if ((current.y > point.y) !== (prior.y > point.y)
      && point.x < (prior.x - current.x) * (point.y - current.y) / (prior.y - current.y) + current.x) {
      inside = !inside;
    }
  }
  return inside;
}

function contourIsContained(
  inner: NormalizedContour,
  outer: NormalizedContour,
  innerBounds: Box,
  outerBounds: Box
): boolean {
  if (
    innerBounds.minX < outerBounds.minX
    || innerBounds.minY < outerBounds.minY
    || innerBounds.maxX > outerBounds.maxX
    || innerBounds.maxY > outerBounds.maxY
  ) return false;
  return pointInPolygon(inner[Math.floor(inner.length / 2)], outer);
}

/**
 * Cutter preparation keeps the large exterior contours and leaves smaller
 * enclosed drawing details for the stamp path. A large enclosed island, such
 * as the base of the snow globe, remains a useful cutter contour.
 */
export function selectCutterContours(
  contours: ReadonlyArray<NormalizedContour>
): ReadonlyArray<NormalizedContour> {
  const bounds = contours.map(contourBounds);
  const areas = contours.map(contour => Math.abs(signedArea(contour)));
  const kept = contours.filter((_, index) => {
    const area = areas[index];
    return !contours.some((_, other) => {
      if (other === index || areas[other] <= area * 3) return false;
      return contourIsContained(contours[index], contours[other], bounds[index], bounds[other]);
    });
  });
  return kept.length === contours.length ? contours : Object.freeze(kept);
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
  contours: ReadonlyArray<NormalizedContour>,
  canvas?: SvgCanvas | null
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
    // When the canvas is known, a sheet must reach every edge of it. A subject
    // that merely fills its own bounds (a rectangle drawing) never does.
    if (canvas !== undefined && canvas !== null && !contourSpansCanvas(bounds[index], canvas)) continue;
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
    const remaining = contours.filter((_, other) => other !== index);
    if (remaining.length === 0) continue;
    return {
      contours: deduplicateCoincidentContours(remaining),
      removedBackground: true
    };
  }
  return { contours: deduplicateCoincidentContours(contours), removedBackground: false };
}

function contourToPathD(contour: NormalizedContour): string {
  const [first, ...rest] = contour;
  return `M${first.x} ${first.y}${rest.map(point => `L${point.x} ${point.y}`).join('')}Z`;
}

export type BackgroundRemoval = Readonly<{
  svg: string;
  removed: boolean;
}>;

function svgFromContours(
  contours: ReadonlyArray<NormalizedContour>,
  canvas: SvgCanvas | null
): string {
  const paths = contours
    .map(contour => `<path d="${contourToPathD(contour)}" fill="black"/>`)
    .join('');
  const attributes = canvas
    ? ` width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}"`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${attributes}>${paths}</svg>`;
}

/**
 * Generation-time subject selection for raster imports: strip the traced
 * background sheet from a copy of the sketch SVG. The stored import is never
 * modified; vector sources are passed through untouched.
 */
export function removeBackgroundSheet(svgString: string): BackgroundRemoval {
  const canvas = parseSvgCanvas(svgString);
  const selection = selectSubjectContours(extractClosedContours(svgString), canvas);
  if (!selection.removedBackground) return { svg: svgString, removed: false };
  return {
    svg: svgFromContours(selection.contours, canvas),
    removed: true
  };
}

/**
 * Prepare raster artwork specifically for a cutter. The stored sketch is not
 * changed; interior contours remain available to the stamp recipe.
 */
export function removeCutterDetails(svgString: string): BackgroundRemoval {
  const canvas = parseSvgCanvas(svgString);
  const selection = selectSubjectContours(extractClosedContours(svgString), canvas);
  const contours = selectCutterContours(selection.contours);
  if (!selection.removedBackground && contours === selection.contours) {
    return { svg: svgString, removed: false };
  }
  return {
    svg: svgFromContours(contours, canvas),
    removed: selection.removedBackground || contours.length !== selection.contours.length
  };
}

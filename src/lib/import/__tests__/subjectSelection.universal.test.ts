import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extractClosedContours, signedArea, type NormalizedContour } from '../../utils/contourExtraction';
import { removeBackgroundSheet, selectSubjectContours } from '../subjectSelection';
import { ImageTracer } from 'imagetracer';
import { tracingOptions } from '../tracingPresets';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

type Rgb = Readonly<{ r: number; g: number; b: number }>;

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const BLACK: Rgb = { r: 17, g: 17, b: 17 };
const BEIGE: Rgb = { r: 240, g: 230, b: 210 };
const DARK: Rgb = { r: 30, g: 34, b: 40 };

type SubjectShape = Readonly<{ cx: number; cy: number; rx: number; ry: number }>;

function makeSubject(
  width: number, height: number, background: Rgb, subject: Rgb, transparentBackground: boolean,
  shapes: ReadonlyArray<SubjectShape>
): { width: number; height: number; data: Uint8ClampedArray } {
  const data = new Uint8ClampedArray(width * height * 4);
  const inside = (x: number, y: number): boolean => shapes.some(
    ({ cx, cy, rx, ry }) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
  );
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const inSubject = inside(x, y);
      const alpha = transparentBackground && !inSubject ? 0 : 255;
      const color = inSubject ? subject : background;
      data[offset] = color.r; data[offset + 1] = color.g; data[offset + 2] = color.b;
      data[offset + 3] = alpha;
    }
  }
  return { width, height, data };
}

function trace(image: { width: number; height: number; data: Uint8ClampedArray }): string {
  return new ImageTracer().imageDataToSVG(image as ImageData, tracingOptions('contrast'));
}

const CANVAS_AREA = 120 * 90;

function canvasAreaRatio(contour: NormalizedContour): number {
  return Math.abs(signedArea(contour)) / CANVAS_AREA;
}

describe('universal subject selection across backgrounds', () => {
  const shapes: ReadonlyArray<SubjectShape> = [
    { cx: 45, cy: 55, rx: 18, ry: 14 },   // body
    { cx: 68, cy: 42, rx: 11, ry: 9 },    // head
    { cx: 75, cy: 30, rx: 4, ry: 4 }      // ear
  ];

  it.each([
    ['white', WHITE, BLACK],
    ['black', BLACK, WHITE],
    ['beige', BEIGE, BLACK],
    ['dark', DARK, WHITE]
  ] as const)('keeps the subject and drops the traced %s background sheet', (_, background, subject) => {
    const svg = trace(makeSubject(120, 90, background, subject, false, shapes));
    const contours = extractClosedContours(svg);
    const selection = selectSubjectContours(contours);
    expect(selection.removedBackground).toBe(true);
    // The subject walls remain and none of them fills the canvas like a sheet.
    expect(selection.contours.length).toBeGreaterThanOrEqual(1);
    for (const contour of selection.contours) {
      expect(canvasAreaRatio(contour)).toBeLessThan(0.6);
    }
  });

  it('drops the transparent background around an opaque subject', () => {
    const svg = trace(makeSubject(120, 90, WHITE, BLACK, true, shapes));
    const selection = selectSubjectContours(extractClosedContours(svg));
    expect(selection.removedBackground).toBe(true);
    expect(selection.contours.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps interior details attached instead of independent cutters', () => {
    const svg = trace(makeSubject(120, 90, WHITE, BLACK, false, shapes));
    const result = removeBackgroundSheet(svg);
    expect(result.removed).toBe(true);
    const kept = extractClosedContours(result.svg);
    expect(kept.length).toBeGreaterThanOrEqual(1);
    for (const contour of kept) {
      expect(canvasAreaRatio(contour)).toBeLessThan(0.6);
    }
  });

  it('keeps every island of a multi-shape drawing and drops only the sheet', () => {
    const data = new Uint8ClampedArray(120 * 90 * 4);
    const inShape = (x: number, y: number): boolean =>
      (x >= 15 && x <= 45 && y >= 25 && y <= 65) || (x >= 70 && x <= 105 && y >= 25 && y <= 65);
    for (let y = 0; y < 90; y++) {
      for (let x = 0; x < 120; x++) {
        const offset = (y * 120 + x) * 4;
        const value = inShape(x, y) ? 17 : 240;
        data[offset] = value; data[offset + 1] = value; data[offset + 2] = value; data[offset + 3] = 255;
      }
    }
    const svg = trace({ width: 120, height: 90, data });
    const selection = selectSubjectContours(extractClosedContours(svg));
    expect(selection.removedBackground).toBe(true);
    // Both islands survive as separate cutter walls on the same plate.
    expect(selection.contours.length).toBeGreaterThanOrEqual(2);
    for (const contour of selection.contours) {
      expect(canvasAreaRatio(contour)).toBeLessThan(0.6);
    }
  });

  it('keeps a subject that touches the borders and still drops the canvas sheet', () => {
    const touching: ReadonlyArray<SubjectShape> = [
      { cx: 60, cy: -10, rx: 30, ry: 45 }
    ];
    const svg = trace(makeSubject(120, 90, WHITE, BLACK, false, touching));
    const selection = selectSubjectContours(extractClosedContours(svg));
    expect(selection.removedBackground).toBe(true);
    expect(selection.contours.length).toBeGreaterThanOrEqual(1);
    for (const contour of selection.contours) {
      expect(canvasAreaRatio(contour)).toBeLessThan(0.6);
    }
  });

  it('rebuilds the sketch without the background and without white sheet paths', () => {
    const svg = trace(makeSubject(120, 90, WHITE, BLACK, false, shapes));
    const result = removeBackgroundSheet(svg);
    expect(result.removed).toBe(true);
    expect(result.svg).not.toContain('rgb(255,255,255)');
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extractClosedContours, signedArea } from '../../utils/contourExtraction';
import { selectSubjectContours, removeBackgroundSheet } from '../subjectSelection';
import { ImageTracer } from 'imagetracer';
import { tracingOptions } from '../tracingPresets';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

/** The exact pixels ImageTracer receives after decode: dog silhouette on light background. */
function dogImageData(): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 120, height = 90;
  const data = new Uint8ClampedArray(width * height * 4);
  const insideDog = (x: number, y: number): boolean =>
    (x >= 25 && x <= 40 && y >= 40 && y <= 55)
    || (x >= 40 && x <= 60 && y >= 30 && y <= 58)
    || (x >= 60 && x <= 100 && y >= 42 && y <= 56)
    || (x >= 45 && x <= 52 && y >= 22 && y <= 30);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const value = insideDog(x, y) ? 0x11 : 0xf0;
      data[offset] = value; data[offset + 1] = value; data[offset + 2] = value; data[offset + 3] = 255;
    }
  }
  return { width, height, data };
}

function contourBounds(contour: ReadonlyArray<{ x: number; y: number }>) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of contour) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

describe('diagnostic: ImageTracer output vs subject selection', () => {
  it('inspects contours and subject selection on a real traced raster', () => {
    const image = dogImageData();
    const tracer = new ImageTracer();
    const svg = tracer.imageDataToSVG(image as ImageData, tracingOptions('contrast'));
    console.log('SVG length:', svg.length);
    console.log('SVG head:', svg.slice(0, 400).replace(/\n/g, ' '));
    const contours = extractClosedContours(svg);
    console.log('contour count:', contours.length);
    contours.forEach((contour, index) => {
      const b = contourBounds(contour);
      console.log(`contour ${index}: points=${contour.length} area=${Math.abs(signedArea(contour)).toFixed(0)} bounds=(${b.minX.toFixed(1)},${b.minY.toFixed(1)})-(${b.maxX.toFixed(1)},${b.maxY.toFixed(1)}) ${b.w.toFixed(1)}x${b.h.toFixed(1)}`);
    });
    const selection = selectSubjectContours(contours);
    console.log('removedBackground:', selection.removedBackground, 'kept:', selection.contours.length);
    const result = removeBackgroundSheet(svg);
    console.log('removeBackgroundSheet.removed:', result.removed);
    expect(contours.length).toBeGreaterThan(0);
  }, 60000);

  it('confirms removal on a synthetic full-canvas sheet', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L100 0 L100 100 L0 100 Z" fill="rgb(240,240,240)"/><path d="M30 25 L45 15 L50 30 L70 30 L72 42 L60 55 L62 75 L38 75 L36 55 Z" fill="rgb(17,17,17)"/></svg>`;
    expect(removeBackgroundSheet(svg).removed).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { removeBackgroundSheet, selectSubjectContours } from '../subjectSelection';
import type { NormalizedContour } from '../../utils/contourExtraction';

function rect(minX: number, minY: number, maxX: number, maxY: number): NormalizedContour {
  return [
    { x: minX, y: minY }, { x: maxX, y: minY },
    { x: maxX, y: maxY }, { x: minX, y: maxY }
  ];
}

function polygon(points: Array<Readonly<{ x: number; y: number }>>): NormalizedContour {
  return points;
}

describe('selectSubjectContours', () => {
  it('removes the background sheet of a black silhouette on a light background', () => {
    const dog = polygon([
      { x: 30, y: 30 }, { x: 70, y: 35 }, { x: 65, y: 70 }, { x: 35, y: 65 }
    ]);
    const selection = selectSubjectContours([rect(0, 0, 100, 100), dog]);
    expect(selection.removedBackground).toBe(true);
    expect(selection.contours).toHaveLength(1);
    expect(selection.contours[0]).toBe(dog);
  });

  it('keeps interior details as part of the subject, not independent cutters', () => {
    const dog = polygon([
      { x: 30, y: 30 }, { x: 70, y: 35 }, { x: 65, y: 70 }, { x: 35, y: 65 }
    ]);
    const eye = polygon([{ x: 40, y: 40 }, { x: 45, y: 40 }, { x: 42, y: 44 }]);
    const collar = polygon([{ x: 50, y: 55 }, { x: 58, y: 55 }, { x: 54, y: 60 }]);
    const selection = selectSubjectContours([rect(0, 0, 100, 100), dog, eye, collar]);
    expect(selection.removedBackground).toBe(true);
    expect(selection.contours).toEqual([dog, eye, collar]);
  });

  it('removes only strictly coincident contours while keeping distinct shapes', () => {
    const shape = polygon([{ x: 10, y: 10 }, { x: 40, y: 10 }, { x: 25, y: 35 }]);
    const duplicate = shape.map(point => ({ ...point }));
    const distinct = polygon([{ x: 60, y: 10 }, { x: 90, y: 10 }, { x: 75, y: 35 }]);
    expect(selectSubjectContours([shape, duplicate]).contours).toHaveLength(1);
    expect(selectSubjectContours([shape, distinct]).contours).toHaveLength(2);
  });

  it('preserves deliberate multi-shape compositions without a background sheet', () => {
    const left = polygon([{ x: 5, y: 10 }, { x: 45, y: 10 }, { x: 25, y: 40 }]);
    const right = polygon([{ x: 55, y: 10 }, { x: 95, y: 10 }, { x: 75, y: 40 }]);
    const selection = selectSubjectContours([left, right]);
    expect(selection.removedBackground).toBe(false);
    expect(selection.contours).toEqual([left, right]);
  });

  it('keeps a large filled subject that spans its bounds loosely', () => {
    const diamond = polygon([
      { x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }
    ]);
    const star = polygon([{ x: 45, y: 45 }, { x: 55, y: 45 }, { x: 50, y: 55 }]);
    const selection = selectSubjectContours([diamond, star]);
    expect(selection.removedBackground).toBe(false);
    expect(selection.contours).toEqual([diamond, star]);
  });

  it('leaves a single contour untouched', () => {
    const circle = polygon([{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 15, y: 20 }]);
    const selection = selectSubjectContours([circle]);
    expect(selection.removedBackground).toBe(false);
    expect(selection.contours).toEqual([circle]);
  });
});

describe('removeBackgroundSheet', () => {
  it('rebuilds the sketch without the traced background sheet', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="0" y="0" width="100" height="100" fill="white"/>
      <path d="M30 30 L70 30 L70 70 L30 70 Z" fill="black"/>
    </svg>`;
    const result = removeBackgroundSheet(svg);
    expect(result.removed).toBe(true);
    expect(result.svg).not.toContain('rect');
    expect(result.svg).toContain('M30 30');
  });

  it('returns the original svg unchanged when no background sheet exists', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="20" fill="black"/>
    </svg>`;
    const result = removeBackgroundSheet(svg);
    expect(result.removed).toBe(false);
    expect(result.svg).toBe(svg);
  });
});

import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImageTracer } from 'imagetracer';
import { flattenAlphaChannel } from '../alphaMask';
import { selectSubjectContours, removeBackgroundSheet } from '../subjectSelection';
import { extractClosedContours, signedArea } from '../../utils/contourExtraction';
import { tracingOptions } from '../tracingPresets';
import { createAutoAdaptedCutterRecipe } from '../../generation/recipes/autoAdaptedCutterRecipe';
import { cutterRecipe } from '../../generation/recipes/cutterRecipe';
import { createDefaultCutterParameters } from '../../domain/designParameters';
import { parseDesignDocument } from '../../domain/documentValidation';
import { generateCookieCutter } from '../../utils/cookieCutterGenerator';
import { serializeSTL } from '../../utils/stlExporter';
import { getTriangleWallThicknesses } from '../../utils/wallThicknessHeatmap';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';
import { decodeRealPngFixture } from './decodeJackFixture';
import type { GenerationContext } from '../../generation/generationRecipe';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

function context(): GenerationContext {
  return { signal: new AbortController().signal, revision: 1 };
}

function meshes(group: THREE.Object3D): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  group.traverse(child => { if (child instanceof THREE.Mesh) result.push(child); });
  return result;
}

function expectWatertight(mesh: THREE.Mesh): void {
  const indices = mesh.geometry.getIndex();
  expect(indices).not.toBeNull();
  const edgeCounts = new Map<string, number>();
  for (let item = 0; item < indices!.count; item += 3) {
    const triangle = [indices!.getX(item), indices!.getX(item + 1), indices!.getX(item + 2)];
    for (let edge = 0; edge < 3; edge += 1) {
      const first = triangle[edge], second = triangle[(edge + 1) % 3];
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
    }
  }
  expect(Array.from(edgeCounts.values()).every(count => count === 2)).toBe(true);
}

function rasterDocument(svg: string): Parameters<typeof cutterRecipe.generate>[0] {
  return parseDesignDocument({
    schemaVersion: 1,
    id: 'jack-real-doc', name: 'Jack réel', kind: 'cutter',
    source: { type: 'raster', fileName: 'jack.png', mimeType: 'image/png', vectorizedSvg: svg },
    sketch: { svg, revision: 1 },
    parameters: createDefaultCutterParameters(),
    viewport: { showGrid: true, showAxes: false, showWallThickness: false },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }) as Parameters<typeof cutterRecipe.generate>[0];
}

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function wallProfile(mesh: THREE.Mesh): Readonly<{ bottom: number[]; middle: number[]; top: number[] }> {
  const index = mesh.geometry.getIndex();
  const positions = mesh.geometry.getAttribute('position');
  const thicknesses = getTriangleWallThicknesses(mesh.geometry);
  if (!index || !thicknesses || thicknesses.length !== index.count / 3) throw new Error('Missing wall-thickness metadata');
  const profile = { bottom: [], middle: [], top: [] } as { bottom: number[]; middle: number[]; top: number[] };
  for (let item = 0; item < index.count; item += 3) {
    const y = (positions.getY(index.getX(item)) + positions.getY(index.getX(item + 1)) + positions.getY(index.getX(item + 2))) / 3;
    const bucket = y < 4 ? profile.bottom : y < 12 ? profile.middle : profile.top;
    bucket.push(thicknesses[item / 3]);
  }
  return profile;
}

describe('the real jack.png fixture follows the production import path', () => {
  const image = decodeRealPngFixture('jack.png');

  it('carries an opaque dark silhouette on a fully transparent background', () => {
    const { width, height, data } = image;
    expect([width, height]).toEqual([1414, 2000]);
    let transparent = 0, opaqueDark = 0;
    for (let index = 0; index < width * height; index += 1) {
      const offset = index * 4;
      if (data[offset + 3] === 0) transparent += 1;
      if (data[offset + 3] === 255 && data[offset] < 16) opaqueDark += 1;
    }
    expect(transparent).toBeGreaterThan(2_000_000);
    expect(opaqueDark).toBeGreaterThan(100_000);
  });

  it('traces the dog silhouette, never the full-canvas rectangle', () => {
    const { width, height, data } = image;
    const flattened = flattenAlphaChannel({ width, height, data });
    expect(flattened.mode).toBe('composite');
    const traced = new ImageTracer().imageDataToSVG(
      { width, height, data: flattened.data } as ImageData,
      tracingOptions('contrast')
    );
    expect(traced).not.toMatch(/opacity="0\.08/);
    const contours = extractClosedContours(traced);
    expect(contours.length).toBeGreaterThan(1);
    const selection = selectSubjectContours(contours);
    expect(selection.removedBackground).toBe(true);
    // The remaining subject covers only part of the canvas, like the dog.
    const subjectArea = selection.contours.reduce((total, contour) => total + Math.abs(signedArea(contour)), 0);
    expect(subjectArea).toBeLessThan(2_828_000 * 0.6);
  }, 120000);

  it('produces the dog-shaped STL through the auto-adapted recipe', async () => {
    const { width, height, data } = image;
    const flattened = flattenAlphaChannel({ width, height, data });
    const traced = new ImageTracer().imageDataToSVG(
      { width, height, data: flattened.data } as ImageData,
      tracingOptions('contrast')
    );
    const { svg } = removeBackgroundSheet(traced);
    expect(extractClosedContours(svg)).toHaveLength(1);
    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe);
    const artifacts = await recipe.generate(rasterDocument(svg), context());
    const built = meshes(artifacts[0].object);
    expect(built).toHaveLength(1);
    const profile = wallProfile(built[0]);
    expect(profile.bottom.length).toBeGreaterThan(0);
    expect(profile.middle.length).toBeGreaterThan(0);
    expect(profile.top.length).toBeGreaterThan(0);
    const bottom = average(profile.bottom), middle = average(profile.middle), top = average(profile.top);
    for (const value of [bottom, middle, top]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0.7);
      expect(value).toBeLessThan(2.1);
    }
    expect(Math.max(...profile.middle)).toBeGreaterThanOrEqual(Math.max(...profile.bottom));
    expect(Math.max(...profile.top)).toBeGreaterThanOrEqual(Math.max(...profile.middle));
    const box = new THREE.Box3().setFromObject(artifacts[0].object);
    const size = box.getSize(new THREE.Vector3());
    // The dog is taller than wide; the lost-silhouette rectangle was 54.94 × 75.00 (ratio 0.73).
    expect(size.z).toBeGreaterThan(size.x);
    expect(size.x / size.z).toBeGreaterThan(0.5);
    expect(size.x / size.z).toBeLessThan(0.7);
    for (const mesh of built) expectWatertight(mesh);
    const stl = serializeSTL(artifacts[0].object, true);
    expect(typeof stl === 'string' ? stl.length : stl.byteLength).toBeGreaterThan(0);
  }, 300000);
});

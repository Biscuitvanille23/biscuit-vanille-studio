import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImageTracer } from 'imagetracer';
import { tracingOptions } from '../tracingPresets';
import { removeBackgroundSheet, removeCutterDetails } from '../subjectSelection';
import { createAutoAdaptedCutterRecipe } from '../../generation/recipes/autoAdaptedCutterRecipe';
import { cutterRecipe } from '../../generation/recipes/cutterRecipe';
import { createDefaultCutterParameters } from '../../domain/designParameters';
import { parseDesignDocument } from '../../domain/documentValidation';
import { generateCookieCutter } from '../../utils/cookieCutterGenerator';
import { extractClosedContours } from '../../utils/contourExtraction';
import { serializeSTL } from '../../utils/stlExporter';
import { flattenAlphaChannel } from '../alphaMask';
import { decodeRealPngFixture } from './decodeJackFixture';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';
import type { GenerationContext } from '../../generation/generationRecipe';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

/** Bauble: light background, dark ball outline, hanger ring, interior snowflake. */
function baubleImageData(): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 140, height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  const set = (x: number, y: number, v: number) => {
    const offset = (y * width + x) * 4;
    data[offset] = v; data[offset + 1] = v; data[offset + 2] = v; data[offset + 3] = 255;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) set(x, y, 0xf5);
  for (let a = 0; a < 360; a += 1) {
    const rad = a * Math.PI / 180;
    for (const r of [16, 17, 18]) set(Math.round(70 + r * Math.cos(rad)), Math.round(30 + r * Math.sin(rad)), 0x22);
  }
  for (let a = 0; a < 360; a += 0.5) {
    const rad = a * Math.PI / 180;
    for (const r of [44, 45, 46]) set(Math.round(70 + r * Math.cos(rad)), Math.round(100 + r * Math.sin(rad)), 0x22);
  }
  for (let i = -20; i <= 20; i++) {
    set(70 + i, 100 + i, 0x33); set(70 + i, 100 - i, 0x33);
    set(70 + i, 100, 0x33); set(70, 100 + i, 0x33);
  }
  return { width, height, data };
}

/** Dog: black multi-lobe silhouette on a light background. */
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
  // The V1 payload is a cutter document; the parser returns the open union.
  return parseDesignDocument({
    schemaVersion: 1,
    id: 'raster-doc', name: 'Raster', kind: 'cutter',
    source: { type: 'raster', fileName: 'raster.png', mimeType: 'image/png', vectorizedSvg: svg },
    sketch: { svg, revision: 1 },
    parameters: createDefaultCutterParameters(),
    viewport: { showGrid: true, showAxes: false, showWallThickness: false },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }) as Parameters<typeof cutterRecipe.generate>[0];
}

describe('real bauble import through the full production path', () => {
  it('generates the real bauble after adapting its traced contours', async () => {
    const image = decodeRealPngFixture('boule_de_noel.png');
    const flattened = flattenAlphaChannel(image);
    const traced = new ImageTracer().imageDataToSVG(
      { width: image.width, height: image.height, data: flattened.data } as unknown as ImageData,
      tracingOptions('contrast')
    );
    const { svg } = removeCutterDetails(traced);
    const usefulContours = extractClosedContours(svg);
    expect(usefulContours.length).toBeGreaterThanOrEqual(2);
    const adaptations: Array<{ wallThickness: number; taperAngle: number; attempts: number }> = [];
    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe, adaptation => adaptations.push(adaptation));
    const artifacts = await recipe.generate(rasterDocument(svg), context());
    const built = meshes(artifacts[0].object);
    expect(built).toHaveLength(usefulContours.length);
    for (const mesh of built) expectWatertight(mesh);
    const size = new THREE.Box3().setFromObject(artifacts[0].object).getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.z)).toBeCloseTo(75, 0);
    expect(adaptations.length).toBeLessThanOrEqual(1);
    const stl = serializeSTL(artifacts[0].object, true);
    expect(typeof stl === 'string' ? stl.length : stl.byteLength).toBeGreaterThan(0);
  }, 300000);
});

describe('raster imports through the full production path', () => {
  it('generates the dog silhouette, never the traced background rectangle', async () => {
    const image = dogImageData();
    const traced = new ImageTracer().imageDataToSVG(image as ImageData, tracingOptions('contrast'));
    const { svg } = removeBackgroundSheet(traced);
    expect(svg).not.toBe(traced);

    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe);
    const artifacts = await recipe.generate(rasterDocument(svg), context());
    const box = new THREE.Box3().setFromObject(artifacts[0].object);
    const size = box.getSize(new THREE.Vector3());
    // The dog silhouette is a wide, low shape; the sheet would fill the frame.
    expect(size.x / size.z).toBeGreaterThan(1.3);
    expect(meshes(artifacts[0].object).length).toBeLessThan(5);
    for (const mesh of meshes(artifacts[0].object)) expectWatertight(mesh);
    const stl = serializeSTL(artifacts[0].object, true);
    expect(typeof stl === 'string' ? stl.length : stl.byteLength).toBeGreaterThan(0);
  }, 120000);

  it('either adapts the bauble automatically or fails with the clear French error', async () => {
    const image = baubleImageData();
    const traced = new ImageTracer().imageDataToSVG(image as ImageData, tracingOptions('contrast'));
    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe);
    try {
      const artifacts = await recipe.generate(rasterDocument(traced), context());
      for (const mesh of meshes(artifacts[0].object)) expectWatertight(mesh);
      const size = new THREE.Box3().setFromObject(artifacts[0].object).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeCloseTo(75, 0);
    } catch (error) {
      expect(error).toBeInstanceOf(Object);
      expect((error as Error).message).toMatch(/0,4 mm/);
      expect((error as Error).message).not.toMatch(/could not be measured|changes topology/);
    }
  }, 300000);
});

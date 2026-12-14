import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImageTracer } from 'imagetracer';
import { flattenAlphaChannel, type AlphaFlattenMode } from '../alphaMask';
import { removeBackgroundSheet } from '../subjectSelection';
import { tracingOptions } from '../tracingPresets';
import { createAutoAdaptedCutterRecipe } from '../../generation/recipes/autoAdaptedCutterRecipe';
import { cutterRecipe } from '../../generation/recipes/cutterRecipe';
import { createDefaultCutterParameters } from '../../domain/designParameters';
import { parseDesignDocument } from '../../domain/documentValidation';
import { serializeSTL } from '../../utils/stlExporter';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';
import type { GenerationContext } from '../../generation/generationRecipe';
import type { ImageDataLike } from './imageMaskFixtures';
import { opaqueImage, transparentImage } from './imageMaskFixtures';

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
    id: 'mask-doc', name: 'Masque', kind: 'cutter',
    source: { type: 'raster', fileName: 'mask.png', mimeType: 'image/png', vectorizedSvg: svg },
    sketch: { svg, revision: 1 },
    parameters: createDefaultCutterParameters(),
    viewport: { showGrid: true, showAxes: false, showWallThickness: false },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }) as Parameters<typeof cutterRecipe.generate>[0];
}

/** Opaque-subject bounding box read straight from the pixel data. */
function subjectBounds(image: ImageDataLike): { w: number; h: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3] >= 128) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { w: maxX - minX, h: maxY - minY };
}

const CASES: ReadonlyArray<Readonly<{
  name: string;
  image: ImageDataLike;
  expectedMode: AlphaFlattenMode;
  expectBackgroundRemoved: boolean;
  minMeshes?: number;
}>> = [
  { name: 'dark silhouette on transparency', image: transparentImage({ subjectLuminance: 0 }), expectedMode: 'composite', expectBackgroundRemoved: true },
  { name: 'light silhouette on transparency', image: transparentImage({ subjectLuminance: 255 }), expectedMode: 'alpha-mask', expectBackgroundRemoved: true },
  { name: 'dark silhouette on white background', image: opaqueImage({ subjectLuminance: 0, backgroundLuminance: 255 }), expectedMode: 'unchanged', expectBackgroundRemoved: true },
  { name: 'light silhouette on black background', image: opaqueImage({ subjectLuminance: 255, backgroundLuminance: 0 }), expectedMode: 'unchanged', expectBackgroundRemoved: true },
  { name: 'several distinct shapes on transparency', image: transparentImage({ subjectLuminance: 0, secondShape: true }), expectedMode: 'composite', expectBackgroundRemoved: true, minMeshes: 2 },
  { name: 'interior details inside the subject', image: transparentImage({ subjectLuminance: 0, interior: true }), expectedMode: 'composite', expectBackgroundRemoved: true }
];

describe('each required import case yields the subject silhouette in the STL', () => {
  for (const testCase of CASES) {
    it(`keeps the subject for: ${testCase.name}`, async () => {
      const flattened = flattenAlphaChannel(testCase.image);
      expect(flattened.mode).toBe(testCase.expectedMode);

      const traced = new ImageTracer().imageDataToSVG(
        { width: testCase.image.width, height: testCase.image.height, data: flattened.data } as ImageData,
        tracingOptions('contrast')
      );
      const { svg, removed } = removeBackgroundSheet(traced);
      expect(removed).toBe(testCase.expectBackgroundRemoved);

      const recipe = createAutoAdaptedCutterRecipe(cutterRecipe);
      const artifacts = await recipe.generate(rasterDocument(svg), context());
      const built = meshes(artifacts[0].object);
      if (testCase.minMeshes !== undefined) expect(built.length).toBeGreaterThanOrEqual(testCase.minMeshes);
      for (const mesh of built) expectWatertight(mesh);

      const size = new THREE.Box3().setFromObject(artifacts[0].object).getSize(new THREE.Vector3());
      const bounds = subjectBounds(testCase.image);
      const expectedRatio = bounds.w / bounds.h;
      const actualRatio = size.x / size.z;
      // The STL silhouette matches the subject proportions, not the canvas.
      expect(Math.abs(actualRatio - expectedRatio) / expectedRatio).toBeLessThan(0.15);

      const stl = serializeSTL(artifacts[0].object, true);
      expect(typeof stl === 'string' ? stl.length : stl.byteLength).toBeGreaterThan(0);
    }, 180000);
  }
});

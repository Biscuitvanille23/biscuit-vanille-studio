import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateCookieCutter } from '../../utils/cookieCutterGenerator';
import { serializeSTL } from '../../utils/stlExporter';
import { removeBackgroundSheet } from '../subjectSelection';
import { DEFAULT_PARAMS, type CookieCutterParams } from '../../types/CookieCutter';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';

/** Traced raster output: a rectangular light background sheet around a dog silhouette. */
const dogSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="0" y="0" width="100" height="100" fill="#f0f0f0"/>
  <path d="M30 25 L45 15 L50 30 L70 30 L72 42 L60 55 L62 75 L38 75 L36 55 Z" fill="#111111"/>
</svg>`;

const ringedBaubleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="35" fill="none" stroke="#111111" stroke-width="2"/>
  <circle cx="50" cy="30" r="6" fill="none" stroke="#111111" stroke-width="2"/>
</svg>`;

function params(overrides: Partial<CookieCutterParams> = {}): CookieCutterParams {
  return { ...DEFAULT_PARAMS, ...overrides };
}

function meshes(group: THREE.Group): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) result.push(child);
  });
  return result;
}

function expectWatertight(mesh: THREE.Mesh): void {
  const geometry = mesh.geometry;
  const indices = geometry.getIndex();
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
  expect(Array.from(edgeCounts.values()).every((count) => count === 2)).toBe(true);
}

let restoreDomParser: (() => void) | undefined;

beforeAll(() => {
  restoreDomParser = installSvgLoaderDomParserAdapter();
});

afterAll(() => {
  restoreDomParser?.();
});

describe('raster silhouette generation with background sheet removal', () => {
  it('generates the dog silhouette, not the traced background rectangle', async () => {
    const { svg } = removeBackgroundSheet(dogSvg);
    const group = await generateCookieCutter(svg, params({ enableHandle: false, handleStyle: 'none' }));
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());

    expect(group.userData.contourCount).toBe(1);
    expect(Math.max(size.x, size.z)).toBeLessThan(90);
    expectWatertight(meshes(group)[0]);

    const stl = serializeSTL(group, true);
    expect(typeof stl === 'string' ? stl.length : stl.byteLength).toBeGreaterThan(0);
  });

  it('keeps a bauble ring and hanging loop as walls on the same plate', async () => {
    const { svg, removed } = removeBackgroundSheet(ringedBaubleSvg);
    expect(removed).toBe(false);
    const group = await generateCookieCutter(svg, params({ enableHandle: false, handleStyle: 'none', taperAngle: 0 }));
    expect(group.userData.contourCount).toBe(2);
    for (const mesh of meshes(group)) expectWatertight(mesh);
  });
});

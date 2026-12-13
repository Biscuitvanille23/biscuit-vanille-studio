import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImageTracer } from 'imagetracer';
import { tracingOptions } from '../tracingPresets';
import { extractClosedContours, signedArea } from '../../utils/contourExtraction';
import { selectSubjectContours } from '../subjectSelection';
import { createAutoAdaptedCutterRecipe } from '../../generation/recipes/autoAdaptedCutterRecipe';
import { cutterRecipe } from '../../generation/recipes/cutterRecipe';
import { createDefaultCutterParameters } from '../../domain/designParameters';
import { parseDesignDocument } from '../../domain/documentValidation';
import { generateCookieCutter } from '../../utils/cookieCutterGenerator';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';
import type { GenerationContext } from '../../generation/generationRecipe';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

/** Bauble: light background, dark ball outline, hanger ring, snowflake detail. */
function baubleImageData(): { width: number; height: number; data: Uint8ClampedArray } {
  const width = 140, height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  const set = (x: number, y: number, v: number) => {
    const offset = (y * width + x) * 4;
    data[offset] = v; data[offset + 1] = v; data[offset + 2] = v; data[offset + 3] = 255;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) set(x, y, 0xf5);
  // Hanger ring (thin, 3px stroke)
  for (let a = 0; a < 360; a += 1) {
    const rad = a * Math.PI / 180;
    for (const r of [16, 17, 18]) {
      set(Math.round(70 + r * Math.cos(rad)), Math.round(30 + r * Math.sin(rad)), 0x22);
    }
  }
  // Ball outline (3px) centered lower
  for (let a = 0; a < 360; a += 0.5) {
    const rad = a * Math.PI / 180;
    for (const r of [44, 45, 46]) {
      set(Math.round(70 + r * Math.cos(rad)), Math.round(100 + r * Math.sin(rad)), 0x22);
    }
  }
  // Interior snowflake lines (2px) inside the ball
  for (let i = -20; i <= 20; i++) {
    set(70 + i, 100 + i, 0x33); set(70 + i, 100 - i, 0x33);
    set(70 + i, 100); set(70, 100 + i);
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

describe('diagnostic: real traced bauble through the full path', () => {
  it('reproduces the client scenario end to end', async () => {
    const image = baubleImageData();
    const tracer = new ImageTracer();
    const traced = tracer.imageDataToSVG(image as ImageData, tracingOptions('contrast'));
    const contours = extractClosedContours(traced);
    console.log('traced contour count:', contours.length);
    contours.forEach((contour, index) => {
      console.log(`contour ${index}: points=${contour.length} area=${Math.abs(signedArea(contour)).toFixed(0)}`);
    });
    const selection = selectSubjectContours(contours);
    console.log('removedBackground:', selection.removedBackground, 'kept:', selection.contours.length);

    const document = parseDesignDocument({
      schemaVersion: 1,
      id: 'bauble', name: 'Bauble', kind: 'cutter',
      source: { type: 'raster', fileName: 'bauble.png', mimeType: 'image/png', vectorizedSvg: traced },
      sketch: { svg: traced, revision: 1 },
      parameters: createDefaultCutterParameters(),
      viewport: { showGrid: true, showAxes: false, showWallThickness: false },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
    const notices: unknown[] = [];
    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe, a => notices.push(a));
    try {
      const artifacts = await recipe.generate(document, context());
      console.log('SUCCESS meshes=', meshes(artifacts[0].object).length, 'notices=', JSON.stringify(notices));
    } catch (error) {
      console.log('RECIPE FAILURE:', error instanceof Error ? error.message : error);
      console.log('details:', JSON.stringify((error as { details?: unknown }).details));
      // Probe each ladder step on the traced svg to find the failing configuration
      for (const taperAngle of [10, 7, 5, 3, 0]) {
        for (const wallThickness of [0.8, 0.4]) {
          try {
            const group = await generateCookieCutter(traced, {
              ...createDefaultCutterParameters(), taperAngle, wallThickness
            });
            console.log(`  raw angle=${taperAngle} thickness=${wallThickness}: OK meshes=${meshes(group).length}`);
          } catch (probeError) {
            console.log(`  raw angle=${taperAngle} thickness=${wallThickness}: FAIL ${probeError instanceof Error ? probeError.message.slice(0, 120) : probeError}`);
          }
        }
      }
    }
    expect(true).toBe(true);
  }, 300000);
});

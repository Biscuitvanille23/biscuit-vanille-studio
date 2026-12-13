import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAutoAdaptedCutterRecipe } from '../../generation/recipes/autoAdaptedCutterRecipe';
import { cutterRecipe } from '../../generation/recipes/cutterRecipe';
import { createDefaultCutterParameters } from '../../domain/designParameters';
import { createDesignDocument } from '../../projects/createDesignDocument';
import { parseDesignDocument } from '../../domain/documentValidation';
import { generateCookieCutter } from '../../utils/cookieCutterGenerator';
import { installSvgLoaderDomParserAdapter } from '../../utils/__tests__/svgDomTestSupport';
import type { GenerationContext } from '../../generation/generationRecipe';

let restoreDomParser: (() => void) | undefined;
beforeAll(() => { restoreDomParser = installSvgLoaderDomParserAdapter(); });
afterAll(() => { restoreDomParser?.(); });

const baubleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="35" fill="none" stroke="#111111" stroke-width="2"/>
  <circle cx="50" cy="30" r="6" fill="none" stroke="#111111" stroke-width="2"/>
</svg>`;

function context(): GenerationContext {
  return { signal: new AbortController().signal, revision: 1 };
}

function meshes(group: THREE.Object3D): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  group.traverse(child => { if (child instanceof THREE.Mesh) result.push(child); });
  return result;
}

describe('diagnostic: bauble through the auto-adapted recipe', () => {
  it('reproduces the real generation path with default parameters', async () => {
    const document = parseDesignDocument({
      schemaVersion: 1,
      id: 'bauble', name: 'Bauble', kind: 'cutter',
      source: { type: 'svg', fileName: 'bauble.svg', svg: baubleSvg },
      sketch: { svg: baubleSvg, revision: 1 },
      parameters: createDefaultCutterParameters(),
      viewport: { showGrid: true, showAxes: false, showWallThickness: false },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
    const notices: unknown[] = [];
    const recipe = createAutoAdaptedCutterRecipe(cutterRecipe, a => notices.push(a));
    try {
      const artifacts = await recipe.generate(document, context());
      console.log('SUCCESS attempts notice:', JSON.stringify(notices));
      console.log('meshes:', meshes(artifacts[0].object).length, 'dimensions:', JSON.stringify(artifacts[0].dimensionsMm));
    } catch (error) {
      console.log('FAILURE:', error instanceof Error ? error.message : error);
      const details = (error as { details?: unknown }).details;
      console.log('details:', JSON.stringify(details));
    }
    expect(true).toBe(true);
  }, 120000);

  it('probes raw engine at each ladder step to locate the measuring failure', async () => {
    for (const taperAngle of [10, 7, 5, 3, 0]) {
      for (const wallThickness of [0.8, 0.4]) {
        try {
          const group = await generateCookieCutter(baubleSvg, {
            ...createDefaultCutterParameters(), taperAngle, wallThickness
          });
          console.log(`angle=${taperAngle} thickness=${wallThickness}: OK meshes=${meshes(group).length}`);
        } catch (error) {
          console.log(`angle=${taperAngle} thickness=${wallThickness}: FAIL ${error instanceof Error ? error.message : error}`);
        }
      }
    }
    expect(true).toBe(true);
  }, 300000);
});

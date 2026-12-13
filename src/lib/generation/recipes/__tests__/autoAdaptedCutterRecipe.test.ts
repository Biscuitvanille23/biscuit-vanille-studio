import { describe, expect, it, vi } from 'vitest';
import { createAutoAdaptedCutterRecipe, nextSofterParameters } from '../autoAdaptedCutterRecipe';
import { cutterRecipe } from '../cutterRecipe';
import { createDefaultCutterParameters, type CutterDesignParameters } from '../../../domain/designParameters';
import { CutterGenerationError } from '../../../utils/generationValidation';
import type { GenerationContext } from '../../generationRecipe';

function thinDetailError(): CutterGenerationError {
  return new CutterGenerationError(
    'OFFSET_FAILED',
    'Un détail de la forme est trop fin pour être découpé.',
    { field: 'geometry', minFeatureWidthMm: 0.31 }
  );
}

function topologyError(): CutterGenerationError {
  return new CutterGenerationError(
    'OFFSET_FAILED',
    'The polygon offset changes topology between height layers.',
    { field: 'geometry' }
  );
}

function measurementError(): CutterGenerationError {
  return new CutterGenerationError(
    'INVALID_GEOMETRY',
    'The wall thickness could not be measured from the generated contours.',
    { field: 'wallThickness', value: 0 }
  );
}

type CutterDocument = Parameters<typeof cutterRecipe.generate>[0];

function documentWith(parameters: Partial<CutterDesignParameters>): CutterDocument {
  const base = createDefaultCutterParameters();
  return {
    id: 'doc-1', name: 'Doc', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    schemaVersion: 1, kind: 'cutter',
    sketch: { svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' },
    source: { type: 'svg', fileName: 'doc.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' },
    parameters: { ...base, ...parameters }
  } as unknown as CutterDocument;
}

function context(): GenerationContext {
  return { signal: new AbortController().signal, revision: 1 };
}

describe('nextSofterParameters', () => {
  it('steps the taper angle down the 7→5→3→0 ladder first', () => {
    expect(nextSofterParameters({ wallThickness: 1, taperAngle: 7 } as CutterDesignParameters)).toEqual({ wallThickness: 1, taperAngle: 5 });
    expect(nextSofterParameters({ wallThickness: 1, taperAngle: 5 } as CutterDesignParameters)).toEqual({ wallThickness: 1, taperAngle: 3 });
    expect(nextSofterParameters({ wallThickness: 1, taperAngle: 3 } as CutterDesignParameters)).toEqual({ wallThickness: 1, taperAngle: 0 });
  });

  it('then reduces wall thickness through the 0.8 then 0.4 floors', () => {
    expect(nextSofterParameters({ wallThickness: 1, taperAngle: 0 } as CutterDesignParameters)).toEqual({ wallThickness: 0.8, taperAngle: 0 });
    expect(nextSofterParameters({ wallThickness: 0.8, taperAngle: 0 } as CutterDesignParameters)).toEqual({ wallThickness: 0.4, taperAngle: 0 });
    expect(nextSofterParameters({ wallThickness: 0.4, taperAngle: 0 } as CutterDesignParameters)).toBeNull();
  });
});

describe('createAutoAdaptedCutterRecipe', () => {
  function baseRecipe(generate: (document: CutterDocument, context: GenerationContext) => Promise<readonly unknown[]>) {
    return { ...cutterRecipe, generate } as typeof cutterRecipe;
  }

  it('retries with softer parameters on thin-detail failures and reports the adaptation', async () => {
    const seen: CutterDesignParameters[] = [];
    const base = baseRecipe(async candidate => {
      seen.push({ ...candidate.parameters });
      if (seen.length === 1) throw thinDetailError();
      return [];
    });
    const onAdapted = vi.fn();
    const recipe = createAutoAdaptedCutterRecipe(base, onAdapted);
    await recipe.generate(documentWith({ taperAngle: 7, wallThickness: 1 }), context());
    expect(seen[0].taperAngle).toBe(7);
    expect(seen[1].taperAngle).toBe(5);
    expect(seen[1].wallThickness).toBe(1);
    expect(onAdapted).toHaveBeenCalledWith({ wallThickness: 1, taperAngle: 5, attempts: 2 });
  });

  it('reduces wall thickness only after the angle ladder is exhausted', async () => {
    const seen: CutterDesignParameters[] = [];
    const base = baseRecipe(async candidate => {
      seen.push({ ...candidate.parameters });
      if (seen.length <= 4) throw thinDetailError();
      return [];
    });
    const recipe = createAutoAdaptedCutterRecipe(base);
    await recipe.generate(documentWith({ taperAngle: 7, wallThickness: 1 }), context());
    expect(seen.map(parameters => parameters.taperAngle)).toEqual([7, 5, 3, 0, 0]);
    expect(seen[4].wallThickness).toBe(0.8);
  });

  it('gives up with the clear fine-detail error after the printable floors are reached', async () => {
    const base = baseRecipe(async () => { throw thinDetailError(); });
    const generate = vi.fn(base.generate);
    const recipe = createAutoAdaptedCutterRecipe({ ...base, generate });
    await expect(recipe.generate(documentWith({ taperAngle: 0, wallThickness: 0.4 }), context()))
      .rejects.toThrow(/0,4 mm/);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('retries topology failures by stepping the taper angle down first', async () => {
    const seen: CutterDesignParameters[] = [];
    const base = baseRecipe(async candidate => {
      seen.push({ ...candidate.parameters });
      if (seen.length === 1) throw topologyError();
      return [];
    });
    const onAdapted = vi.fn();
    const recipe = createAutoAdaptedCutterRecipe(base, onAdapted);
    await recipe.generate(documentWith({ taperAngle: 10, wallThickness: 0.8 }), context());
    expect(seen[0].taperAngle).toBe(10);
    expect(seen[1].taperAngle).toBe(7);
    expect(seen[1].wallThickness).toBe(0.8);
    expect(onAdapted).toHaveBeenCalledWith({ wallThickness: 0.8, taperAngle: 7, attempts: 2 });
  });

  it('retries thickness-measurement failures down the ladder before a clear error', async () => {
    const seen: CutterDesignParameters[] = [];
    const base = baseRecipe(async candidate => {
      seen.push({ ...candidate.parameters });
      if (seen.length < 3) throw measurementError();
      return [];
    });
    const onAdapted = vi.fn();
    const recipe = createAutoAdaptedCutterRecipe(base, onAdapted);
    await recipe.generate(documentWith({ taperAngle: 10, wallThickness: 0.8 }), context());
    expect(seen.map(parameters => parameters.taperAngle)).toEqual([10, 7, 5]);
    expect(onAdapted).toHaveBeenCalledWith({ wallThickness: 0.8, taperAngle: 5, attempts: 3 });
  });

  it('translates an exhausted measurement failure into the clear French detail error', async () => {
    const base = baseRecipe(async () => { throw measurementError(); });
    const recipe = createAutoAdaptedCutterRecipe(base);
    await expect(recipe.generate(documentWith({ taperAngle: 0, wallThickness: 0.4 }), context()))
      .rejects.toThrow(/0,4 mm/);
  });

  it('rethrows unresolved topology errors instead of a misleading fine-detail message', async () => {
    const base = baseRecipe(async () => { throw topologyError(); });
    const recipe = createAutoAdaptedCutterRecipe(base);
    await expect(recipe.generate(documentWith({ taperAngle: 0, wallThickness: 0.4 }), context()))
      .rejects.toThrow(/changes topology between height layers/);
  });

  it('never modifies client dimensions while retrying', async () => {
    const seen: CutterDesignParameters[] = [];
    const base = baseRecipe(async candidate => {
      seen.push({ ...candidate.parameters });
      if (seen.length < 3) throw thinDetailError();
      return [];
    });
    const recipe = createAutoAdaptedCutterRecipe(base);
    const document = documentWith({ taperAngle: 7, wallThickness: 1, targetSize: 75, cuttingHeight: 12, totalHeight: 20 });
    await recipe.generate(document, context());
    for (const parameters of seen) {
      expect(parameters.targetSize).toBe(75);
      expect(parameters.cuttingHeight).toBe(12);
      expect(parameters.totalHeight).toBe(20);
    }
  });
});

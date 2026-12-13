import type { CutterDesignParameters } from '../../domain/designParameters';
import type { GeneratedArtifact } from '../../domain/generatedArtifact';
import type { GenerationContext, GenerationRecipe } from '../generationRecipe';
import type { CutterGenerationError as CutterGenerationErrorType } from '../../utils/generationValidation';
import { CutterGenerationError } from '../../utils/generationValidation';
import { removeBackgroundSheet } from '../../import/subjectSelection';

/**
 * Volet B — automatic fine-detail adaptation, layered above the generation
 * engine (which stays untouched). When generation fails because a detail is
 * too thin for the requested wall, the taper angle is stepped down
 * (7→5→3→0°) then the wall thickness toward the printable floor. Client
 * dimensions (targetSize, heights) are never modified.
 */

const ANGLE_LADDER = [10, 7, 5, 3, 0] as const;
/** Quality floor first (0.8 mm), then the durable 0.4 mm nozzle floor. */
const THICKNESS_FLOOR_LADDER = [0.8, 0.4] as const;
export const MAX_AUTO_ADAPTATION_ATTEMPTS = 6;

export type AutoAdaptation = Readonly<{
  wallThickness: number;
  taperAngle: number;
  attempts: number;
}>;

type CutterDocument = Parameters<GenerationRecipe<'cutter'>['generate']>[0];
type BaseCutterRecipe = GenerationRecipe<'cutter'>;

function isThinDetailFailure(error: unknown): boolean {
  return error instanceof CutterGenerationError
    && error.code === 'OFFSET_FAILED'
    && error.message.includes('trop fin');
}

/**
 * A taper too steep for the artwork can close or split fine contours on the
 * widened top layer, changing contour counts between height layers. Softer
 * tapers shrink that top offset and restore matching layers.
 */
function isTopologyFailure(error: unknown): boolean {
  return error instanceof CutterGenerationError
    && error.code === 'OFFSET_FAILED'
    && error.message.includes('changes topology between height layers');
}

/**
 * Degenerate offsets (hairline details at a given ladder step) can leave the
 * engine unable to measure a wall width at all. Its root cause is still a
 * too-fine detail for the requested wall, so keep stepping the ladder down.
 */
function isThicknessMeasurementFailure(error: unknown): boolean {
  return error instanceof CutterGenerationError
    && error.code === 'INVALID_GEOMETRY'
    && error.details?.field === 'wallThickness'
    && error.message.includes('could not be measured');
}

function isAdaptableFailure(error: unknown): boolean {
  return isThinDetailFailure(error) || isTopologyFailure(error)
    || isThicknessMeasurementFailure(error);
}

/** Next softer setting, or null when both printable floors are reached. */
export function nextSofterParameters(
  parameters: CutterDesignParameters
): Pick<CutterDesignParameters, 'wallThickness' | 'taperAngle'> | null {
  const angle = ANGLE_LADDER.find(candidate => candidate < parameters.taperAngle);
  if (angle !== undefined) {
    return { wallThickness: parameters.wallThickness, taperAngle: angle };
  }
  const thickness = THICKNESS_FLOOR_LADDER.find(
    candidate => candidate < parameters.wallThickness - 1e-9
  );
  if (thickness !== undefined) {
    return { wallThickness: thickness, taperAngle: parameters.taperAngle };
  }
  return null;
}

export function tooFineDetailsError(minFeatureWidthMm: unknown): CutterGenerationError {
  const width = typeof minFeatureWidthMm === 'number' && Number.isFinite(minFeatureWidthMm)
    ? minFeatureWidthMm
    : null;
  return new CutterGenerationError(
    'OFFSET_FAILED',
    width === null
      ? 'Les détails de ce dessin sont trop fins (moins de 0,4 mm) pour être imprimables. Agrandissez la forme ou simplifiez le dessin ; aucun STL défectueux n’a été généré.'
      : `Les détails de ce dessin mesurent moins de 0,4 mm (${width.toFixed(2)} mm) : ils ne sont pas imprimables avec une buse de 0,4 mm. Agrandissez la forme ou simplifiez le dessin ; aucun STL défectueux n’a été généré.`,
    { field: 'geometry', minFeatureWidthMm: width }
  );
}

/**
 * Raster tracers also trace the background sheet; drop it at generation time
 * (never in the stored sketch). Failures fall back to the original sketch so
 * error behavior matches the base recipe.
 */
function sketchForGeneration(document: CutterDocument): string {
  if (document.source?.type !== 'raster') return document.sketch.svg;
  try {
    return removeBackgroundSheet(document.sketch.svg).svg;
  } catch {
    return document.sketch.svg;
  }
}

/**
 * Cutter recipe wrapper: retries generation on thin-detail failures, stepping
 * the taper angle down first, then the wall thickness, within the printable
 * floors. The caller is informed of the applied adaptation so the session can
 * mirror it (discreet message, undoable with the existing history).
 */
export function createAutoAdaptedCutterRecipe(
  base: BaseCutterRecipe,
  onAdapted?: (adaptation: AutoAdaptation) => void
): BaseCutterRecipe {
  return Object.freeze({
    kind: 'cutter',

    createDefaultParameters(): CutterDesignParameters {
      return base.createDefaultParameters();
    },

    validateParameters(value: unknown) {
      return base.validateParameters(value);
    },

    async generate(document: CutterDocument, context: GenerationContext): Promise<readonly GeneratedArtifact<'cutter'>[]> {
      let working: CutterDesignParameters = document.parameters;
      let lastError: unknown;
      for (let attempt = 1; attempt <= MAX_AUTO_ADAPTATION_ATTEMPTS; attempt++) {
        context.signal.throwIfAborted();
        try {
          const svg = sketchForGeneration(document);
          const candidate = attempt === 1 && svg === document.sketch.svg
            ? document
            : { ...document, sketch: { ...document.sketch, svg }, parameters: { ...working } };
          const artifacts = await base.generate(candidate, context);
          if (attempt > 1) {
            onAdapted?.({ wallThickness: working.wallThickness, taperAngle: working.taperAngle, attempts: attempt });
          }
          return artifacts;
        } catch (error: unknown) {
          lastError = error;
          if (!isAdaptableFailure(error) || attempt === MAX_AUTO_ADAPTATION_ATTEMPTS) break;
          const next = nextSofterParameters(working);
          if (next === null) break;
          working = { ...working, ...next };
        }
      }
      if (isAdaptableFailure(lastError) && !isTopologyFailure(lastError)) {
        const width = lastError instanceof CutterGenerationError
          ? lastError.details?.minFeatureWidthMm
          : undefined;
        throw tooFineDetailsError(width);
      }
      // A non-adaptable failure keeps its original error untouched.
      throw lastError;
    }
  } satisfies BaseCutterRecipe);
}

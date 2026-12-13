import { expect, it } from 'vitest';
import { DEFAULT_TRACING_PRESET, TRACING_PRESETS, tracingOptions } from '../tracingPresets';

it('offers an automatic default plus two explicit deterministic choices', () => {
  expect(DEFAULT_TRACING_PRESET).toBe('auto');
  expect(TRACING_PRESETS.map(preset => preset.id)).toEqual(['auto', 'contrast', 'photo']);
  expect(tracingOptions('auto')).toEqual(tracingOptions('contrast'));
  expect(tracingOptions('contrast')).toEqual({ ltres: 1, qtres: 1, pathomit: 8, colorsampling: 0, numberofcolors: 2, mincolorratio: 0, colorquantcycles: 3, blurradius: 0, blurdelta: 20, scale: 1, roundcoords: 1, viewbox: true, desc: false });
  expect(tracingOptions('photo')).toMatchObject({ colorsampling: 0, numberofcolors: 2, blurradius: 0, pathomit: 0 });
  expect(Object.isFrozen(tracingOptions('auto'))).toBe(true);
  expect(Object.isFrozen(tracingOptions('contrast'))).toBe(true);
  expect(Object.isFrozen(tracingOptions('photo'))).toBe(true);
});

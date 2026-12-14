import { describe, expect, it } from 'vitest';
import { ImageTracer } from 'imagetracer';
import { flattenAlphaChannel } from '../alphaMask';
import { tracingOptions } from '../tracingPresets';
import { extractClosedContours } from '../../utils/contourExtraction';
import { selectSubjectContours } from '../subjectSelection';
import { contoursOf, opaqueImage, transparentImage } from './imageMaskFixtures';

describe('alpha masking before vectorization', () => {
  it('detects a significant alpha channel and reports the flatten mode', () => {
    const image = transparentImage({ subjectLuminance: 0 });
    expect(flattenAlphaChannel(image).mode).toBe('composite');
    expect(flattenAlphaChannel(opaqueImage({ subjectLuminance: 0 })).mode).toBe('unchanged');
  });

  it('never produces a full-canvas rectangle for a dark subject on transparency', () => {
    const { data } = flattenAlphaChannel(transparentImage({ subjectLuminance: 0 }));
    const contours = contoursOf(trace(data));
    expect(contours.length).toBeGreaterThan(1);
    expect(selectSubjectContours(contours).removedBackground).toBe(true);
  });

  it('traces the real silhouette of a light subject on transparency', () => {
    const { data } = flattenAlphaChannel(transparentImage({ subjectLuminance: 255 }));
    const { removedBackground, contours } = selectSubjectContours(contoursOf(trace(data)));
    expect(removedBackground).toBe(true);
    expect(contours.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps opaque images (white and black backgrounds) untouched', () => {
    const white = opaqueImage({ subjectLuminance: 0, backgroundLuminance: 255 });
    const black = opaqueImage({ subjectLuminance: 255, backgroundLuminance: 0 });
    for (const image of [white, black]) {
      expect(flattenAlphaChannel(image).mode).toBe('unchanged');
      const { removedBackground } = selectSubjectContours(contoursOf(trace(flattenAlphaChannel(image).data)));
      expect(removedBackground).toBe(true);
    }
  });

  it('keeps interior details of a composited subject', () => {
    const image = transparentImage({ subjectLuminance: 0, interior: true });
    const { data } = flattenAlphaChannel(image);
    const traced = trace(data);
    expect(traced).toContain('path');
    const contours = contoursOf(traced);
    // Subject contour, background sheet, and interior detail are all traced.
    expect(contours.length).toBeGreaterThanOrEqual(3);
  });
});

function trace(data: Uint8ClampedArray): string {
  const { width, height } = FIXTURE_DIMENSIONS;
  const imageData = { width, height, data: new Uint8ClampedArray(data) };
  return new ImageTracer().imageDataToSVG(imageData as unknown as Parameters<typeof ImageTracer.prototype.imageDataToSVG>[0], tracingOptions('contrast'));
}

const FIXTURE_DIMENSIONS = { width: 80, height: 60 } as const;

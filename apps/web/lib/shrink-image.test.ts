import { describe, expect, it } from 'vitest';
import { fittedSize, shrinkImage } from './shrink-image';

describe('shrinking an image before it is stored', () => {
  it('keeps the shape, never enlarges and never reaches zero', () => {
    expect(fittedSize(4400, 2200, 2200)).toEqual({ width: 2200, height: 1100 });
    expect(fittedSize(800, 600, 2200)).toEqual({ width: 800, height: 600 });
    expect(fittedSize(9000, 1, 1400)).toEqual({ width: 1400, height: 1 });
  });

  it('sends a file within the limit, and a PDF of any size, untouched', async () => {
    const small = new File(['x'], 'a.png', { type: 'image/png' });
    const pdf = new File(['x'.repeat(50)], 'a.pdf', {
      type: 'application/pdf',
    });
    expect(await shrinkImage(small, 10)).toBe(small);
    expect(await shrinkImage(pdf, 10)).toBe(pdf);
  });
});

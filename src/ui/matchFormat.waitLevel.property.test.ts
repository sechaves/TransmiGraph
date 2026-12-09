// ui/matchFormat.waitLevel.property.test.ts — Task 2.5 (Property 4).
//
// Feature: transmigraph-partida, Property 4: El adorno de espera crece de forma
//   monótona con ω.
// **Validates: Requirements 7.1, 7.2**
//
// Para todo par de valores de espera a ≤ b:
//   - el nivel de espera no retrocede: orden(waitLevel(a)) ≤ orden(waitLevel(b))
//     en el orden calm < warn < alert;
//   - el radio no decrece: waitRadius(a) ≤ waitRadius(b);
//   - el radio está siempre acotado en [min, max] = [3, 8].
//
// fast-check corre numRuns = 300 (≥ 100).
//
// _Requirements: 7.1, 7.2_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { waitLevel, waitRadius, type WaitLevel } from './matchFormat';

const MIN_RADIUS = 3;
const MAX_RADIUS = 8;

const LEVEL_ORDER: Record<WaitLevel, number> = { calm: 0, warn: 1, alert: 2 };

const omega = (): fc.Arbitrary<number> =>
  fc.double({ min: 0, max: 200, noNaN: true, noDefaultInfinity: true });

describe('waitLevel / waitRadius (Property 4)', () => {
  it('waitLevel es monótono no decreciente en ω', () => {
    fc.assert(
      fc.property(omega(), omega(), (x, y) => {
        const [a, b] = x <= y ? [x, y] : [y, x];
        expect(LEVEL_ORDER[waitLevel(a)]).toBeLessThanOrEqual(LEVEL_ORDER[waitLevel(b)]);
      }),
      { numRuns: 300 },
    );
  });

  it('waitRadius es monótono no decreciente y acotado en [3, 8]', () => {
    fc.assert(
      fc.property(omega(), omega(), (x, y) => {
        const [a, b] = x <= y ? [x, y] : [y, x];
        const ra = waitRadius(a);
        const rb = waitRadius(b);

        // Acotado.
        for (const r of [ra, rb]) {
          expect(r).toBeGreaterThanOrEqual(MIN_RADIUS);
          expect(r).toBeLessThanOrEqual(MAX_RADIUS);
        }
        // Monótono no decreciente (con holgura numérica).
        expect(ra).toBeLessThanOrEqual(rb + 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it('waitLevel cambia calm→warn→alert en los umbrales y no retrocede', () => {
    expect(waitLevel(0)).toBe('calm');
    expect(waitLevel(29.9)).toBe('calm');
    expect(waitLevel(30)).toBe('warn');
    expect(waitLevel(49.9)).toBe('warn');
    expect(waitLevel(50)).toBe('alert');
    expect(waitLevel(1000)).toBe('alert');
  });
});

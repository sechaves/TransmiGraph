// ui/matchFormat.lerpPoint.property.test.ts — Task 2.4 (Property 3).
//
// Feature: transmigraph-partida, Property 3: La interpolación de Buses es una
//   combinación convexa que respeta los extremos.
// **Validates: Requirements 5.4**
//
// Para cualquier par de puntos a, b y factor t:
//   - `lerpPoint(a, b, 0) = a` y `lerpPoint(a, b, 1) = b`;
//   - para t ∈ [0, 1] el resultado es una combinación convexa (cae en el
//     segmento a–b: colineal y entre ambos extremos);
//   - un t fuera de [0, 1] se SATURA (clamp) al extremo correspondiente, de modo
//     que la posición interpolada nunca sale del tramo previo→objetivo.
//
// fast-check corre numRuns = 300 (≥ 100).
//
// _Requirements: 5.4_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { lerpPoint, type Point } from './matchFormat';

const coord = (): fc.Arbitrary<number> =>
  fc.double({ min: -10_000, max: 10_000, noNaN: true, noDefaultInfinity: true });

const point = (): fc.Arbitrary<Point> => fc.record({ x: coord(), y: coord() });

// Área del triángulo (a, b, p) ·2: 0 ⇔ colineales.
function doubleArea(a: Point, b: Point, p: Point): number {
  return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
}

function between(lo: number, hi: number, v: number): boolean {
  const min = Math.min(lo, hi);
  const max = Math.max(lo, hi);
  return v >= min - 1e-6 && v <= max + 1e-6;
}

describe('lerpPoint (Property 3)', () => {
  it('respeta los extremos: t=0 → prev, t=1 → next', () => {
    fc.assert(
      fc.property(point(), point(), (a, b) => {
        const atStart = lerpPoint(a, b, 0);
        const atEnd = lerpPoint(a, b, 1);
        expect(atStart.x).toBeCloseTo(a.x, 9);
        expect(atStart.y).toBeCloseTo(a.y, 9);
        expect(atEnd.x).toBeCloseTo(b.x, 9);
        expect(atEnd.y).toBeCloseTo(b.y, 9);
      }),
      { numRuns: 300 },
    );
  });

  it('para t ∈ [0,1] el resultado es una combinación convexa en el segmento', () => {
    fc.assert(
      fc.property(
        point(),
        point(),
        fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (a, b, t) => {
          const p = lerpPoint(a, b, t);
          const scale = 1 + Math.abs(a.x) + Math.abs(a.y) + Math.abs(b.x) + Math.abs(b.y);
          expect(doubleArea(a, b, p)).toBeLessThanOrEqual(1e-6 * scale);
          expect(between(a.x, b.x, p.x)).toBe(true);
          expect(between(a.y, b.y, p.y)).toBe(true);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('satura t fuera de [0,1] a los extremos', () => {
    fc.assert(
      fc.property(
        point(),
        point(),
        fc.double({ min: 0.0001, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (a, b, over) => {
          const above = lerpPoint(a, b, 1 + over); // t > 1 ⇒ next
          const below = lerpPoint(a, b, -over); // t < 0 ⇒ prev
          expect(above.x).toBeCloseTo(b.x, 9);
          expect(above.y).toBeCloseTo(b.y, 9);
          expect(below.x).toBeCloseTo(a.x, 9);
          expect(below.y).toBeCloseTo(a.y, 9);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// ui/matchFormat.maxOmega.property.test.ts — Task 2.6 (Property 5).
//
// Feature: transmigraph-partida, Property 5: El mayor ω del HUD es el máximo de
//   las esperas de los Pasajeros 'waiting'.
// **Validates: Requirements 7.3**
//
// Para cualquier lista de Pasajeros, `maxOmega` es igual al máximo de `omega`
// entre los que están en estado 'waiting', y es 0 cuando no hay ninguno en
// espera. Los Pasajeros que no están 'waiting' se ignoran (aunque su ω sea
// mayor). Property 5 se prueba sobre listas construidas a mano con los campos
// `{ omega, status }` que `maxOmega` consume (subconjunto de `SimPassenger`).
//
// fast-check corre numRuns = 300 (≥ 100).
//
// _Requirements: 7.3_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { PassengerStatus } from '../core/sim/step';
import { maxOmega } from './matchFormat';

const STATUSES: readonly PassengerStatus[] = ['waiting', 'onboard', 'delivered'];

interface PassengerLike {
  omega: number;
  status: PassengerStatus;
}

const passenger = (): fc.Arbitrary<PassengerLike> =>
  fc.record({
    omega: fc.double({ min: 0, max: 500, noNaN: true, noDefaultInfinity: true }),
    status: fc.constantFrom(...STATUSES),
  });

// Máximo de referencia (reducción directa sobre los 'waiting').
function referenceMax(ps: readonly PassengerLike[]): number {
  let m = 0;
  for (const p of ps) {
    if (p.status === 'waiting' && p.omega > m) m = p.omega;
  }
  return m;
}

describe('maxOmega (Property 5)', () => {
  it('es el máximo de ω entre los "waiting" (0 si no hay ninguno)', () => {
    fc.assert(
      fc.property(fc.array(passenger(), { maxLength: 40 }), (ps) => {
        expect(maxOmega(ps)).toBe(referenceMax(ps));
      }),
      { numRuns: 300 },
    );
  });

  it('ignora a los no-"waiting" aunque tengan ω mayor', () => {
    fc.assert(
      fc.property(
        fc.array(passenger(), { maxLength: 40 }),
        fc.double({ min: 1000, max: 5000, noNaN: true, noDefaultInfinity: true }),
        (ps, big) => {
          // Añade pasajeros no-waiting con ω enorme: no deben afectar el máximo.
          const withNoise: PassengerLike[] = [
            ...ps,
            { omega: big, status: 'onboard' },
            { omega: big + 1, status: 'delivered' },
          ];
          expect(maxOmega(withNoise)).toBe(referenceMax(ps));
        },
      ),
      { numRuns: 300 },
    );
  });

  it('devuelve 0 para una lista vacía o sin "waiting"', () => {
    expect(maxOmega([])).toBe(0);
    expect(
      maxOmega([
        { omega: 99, status: 'onboard' },
        { omega: 42, status: 'delivered' },
      ]),
    ).toBe(0);
  });
});

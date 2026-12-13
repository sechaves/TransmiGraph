// ui/omegaWaitLevel.property.test.ts — Propiedad de `omegaWaitLevel`.
//
// Feature: mejoras-visual, Property 1: omegaWaitLevel cubre todos los rangos
// sin solapamiento.
// Validates: Requirements 3.4
//
// `omegaWaitLevel` clasifica la mayor espera ω (segundos) en un nivel de
// semáforo para el Indicador_de_Mayor_Espera del HUD. La propiedad verifica,
// sobre enteros 0..1000 (≥100 casos), que el resultado:
//   - es EXACTAMENTE uno de los tres valores 'green' | 'amber' | 'red'
//     (los rangos no se solapan: hay un único nivel por entrada);
//   - respeta los umbrales: ω < 20 → 'green'; 20 ≤ ω < 60 → 'amber';
//     ω ≥ 60 → 'red'.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { omegaWaitLevel } from './MatchHUD'

const LEVELS = ['green', 'amber', 'red'] as const

describe('omegaWaitLevel (mejoras-visual, Property 1)', () => {
  it('devuelve exactamente un nivel y respeta los umbrales (ω en 0..1000)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1000 }), (omega) => {
        const level = omegaWaitLevel(omega)

        // Resultado dentro del dominio esperado (exactamente uno de los tres).
        expect(LEVELS).toContain(level)

        // Umbrales sin solapamiento: cada ω cae en un único rango.
        const expected =
          omega < 20 ? 'green' : omega < 60 ? 'amber' : 'red'
        expect(level).toBe(expected)
      }),
      { numRuns: 200 },
    )
  })
})

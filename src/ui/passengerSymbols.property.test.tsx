// ui/passengerSymbols.property.test.tsx — Property 15 (Task 5.2).
//
// **Property 15: Agrupar símbolos de pasajero no pierde ni duplica grupos**
// **Validates: Requirements 5.1**
//
// `waitingSymbols` es lógica PURA (no usa el DOM), pero la prueba vive en
// `src/ui` porque la función pertenece a la capa de UI y el Core (src/core) no
// puede importar desde src/ui (Req 4). Se usa la extensión `.tsx` para que el
// proyecto jsdom de Vitest la colecciona (ese proyecto incluye `*.test.tsx`).
//
// Sobre arrays aleatorios de Pasajeros construidos a mano (no se necesita el
// generador de mapas) se verifica que:
//   (a) la suma de `count` es igual al número de Pasajeros de entrada (no pierde
//       ni duplica Pasajeros);
//   (b) no hay ningún (origin, type) repetido en la salida (cada grupo aparece
//       una sola vez);
//   (c) el conjunto de (origin, type) de la salida es exactamente el conjunto
//       de (origin, type) de la entrada (ni de más ni de menos).
//
// fast-check corre numRuns = 300 (≥ 100).

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { ShapeType } from '../core/map'
import type { Passenger } from '../core/passengers'
import { waitingSymbols } from './passengerSymbols'

const SHAPE_TYPES: readonly ShapeType[] = [
  'circle',
  'square',
  'triangle',
  'star',
  'diamond',
]

// Generador de un Pasajero construido a mano: origin y type aleatorios dentro de
// rangos acotados (para forzar colisiones de grupo y poder contar), con id y
// appearsAt arbitrarios que `waitingSymbols` debe ignorar.
const arbitraryPassenger: fc.Arbitrary<Passenger> = fc.record({
  id: fc.integer({ min: 0, max: 1_000_000 }),
  origin: fc.integer({ min: 0, max: 8 }),
  type: fc.constantFrom(...SHAPE_TYPES),
  appearsAt: fc.double({ min: 0, max: 390, noNaN: true }),
})

const key = (origin: number, type: ShapeType): string => `${origin}|${type}`

describe('Property 15: agrupar símbolos de pasajero no pierde ni duplica grupos', () => {
  it('Σ count = nº de pasajeros, grupos únicos y mismo conjunto (origin, type)', () => {
    fc.assert(
      fc.property(fc.array(arbitraryPassenger, { maxLength: 60 }), (passengers) => {
        const symbols = waitingSymbols(passengers)

        // (a) La suma de counts es igual al número de pasajeros de entrada.
        const totalCount = symbols.reduce((acc, s) => acc + s.count, 0)
        expect(totalCount).toBe(passengers.length)

        // (b) No hay (origin, type) repetido en la salida.
        const outKeys = symbols.map((s) => key(s.origin, s.type))
        expect(new Set(outKeys).size).toBe(outKeys.length)
        // Todo count es un entero ≥ 1.
        for (const s of symbols) {
          expect(Number.isInteger(s.count)).toBe(true)
          expect(s.count).toBeGreaterThanOrEqual(1)
        }

        // (c) El conjunto de (origin, type) de salida == el de entrada.
        const inKeys = new Set(passengers.map((p) => key(p.origin, p.type)))
        expect(new Set(outKeys)).toEqual(inKeys)
      }),
      { numRuns: 300 },
    )
  })
})

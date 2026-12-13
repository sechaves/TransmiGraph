// ui/useLineDraw.k8.property.test.ts — Prueba de propiedad de K8 (feature
// mejoras-core, Tarea 13.1).
//
// **Property 4: interior-station y segment en resolveEdits solo producen create**
// **Validates: Requirements 8.1, 8.2, 8.3**
//
// Para CUALQUIER línea y CUALQUIER chain de longitud ≥ 1, si el grab es
// `interior-station` o `segment`, `resolveEdits` devuelve únicamente edits de
// tipo `'create'` (nunca `'insert'`), con el origen correcto (la Estación
// agarrada, o `grab.b` en segment) seguido del chain.
//
// fast-check corre numRuns ≥ 100.
//
// _Requirements: 8.1, 8.2, 8.3_

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { Line } from '../core/expanded'
import { resolveEdits, type GrabPoint } from './useLineDraw'

// Línea fija de prueba A(1)—B(2)—C(3)—D(4): 2 y 3 son interiores, el Tramo
// B—C tiene index 2 (extremo derecho).
const line: Line = { id: 0, color: '#000', stations: [1, 2, 3, 4], closed: false }

// Chain de ids distintos y distintos del origen, de longitud ≥ 1. Se usan ids
// altos (≥ 10) para no coincidir con las Estaciones de la Línea.
const chainArb = fc.uniqueArray(fc.integer({ min: 10, max: 99 }), {
  minLength: 1,
  maxLength: 6,
})

describe('Property 4: interior-station y segment solo producen create (mejoras-core) — Validates: Requirements 8.1, 8.2, 8.3', () => {
  it('interior-station: resolveEdits devuelve solo create [station, ...chain]', () => {
    fc.assert(
      fc.property(chainArb, (chain) => {
        const grab: GrabPoint = { kind: 'interior-station', line: 0, station: 2, index: 1 }
        const edits = resolveEdits(grab, chain, [line])
        expect(edits).toHaveLength(1)
        expect(edits.every((e) => e.type === 'create')).toBe(true)
        const edit = edits[0]
        expect(edit.type === 'create' && edit.stations).toEqual([2, ...chain])
      }),
      { numRuns: 200 },
    )
  })

  it('segment: resolveEdits devuelve solo create [b, ...chain]', () => {
    fc.assert(
      fc.property(chainArb, (chain) => {
        const grab: GrabPoint = { kind: 'segment', line: 0, a: 2, b: 3, index: 2 }
        const edits = resolveEdits(grab, chain, [line])
        expect(edits).toHaveLength(1)
        expect(edits.every((e) => e.type === 'create')).toBe(true)
        const edit = edits[0]
        expect(edit.type === 'create' && edit.stations).toEqual([3, ...chain])
      }),
      { numRuns: 200 },
    )
  })
})

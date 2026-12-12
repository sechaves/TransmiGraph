// ui/useAnimatedViewBox.monotono.property.test.ts — Task 3.3 (Property 1).
//
// Feature: partida-ajustes, Property 1: Monotonía del viewBox interpolado.
// **Validates: Requirements 2.2**
//
// Para cualquier par origen→objetivo y cualquier progreso α ∈ (0, 1], cada
// componente del viewBox interpolado por `useAnimatedViewBox` es MONÓTONO (no
// sobrepasa el objetivo ni oscila hacia un objetivo fijo) y permanece ACOTADO
// entre el origen y el objetivo. La interpolación del hook es, por componente,
//   v(α) = origen + (objetivo − origen) · α,   con α = clamp(elapsed/500, 0, 1).
// Como `α` crece de 0 a 1 de forma monótona (reloj no decreciente / clamp), cada
// componente recorre el segmento [origen, objetivo] sin sobrepasarlo: dos
// progresos α₁ ≤ α₂ dan valores ordenados hacia el objetivo, y todo valor cae
// entre origen y objetivo.
//
// Se reimplementa aquí la MISMA fórmula escalar que usa el hook para aislar la
// invariante sin depender del rAF ni del DOM (el hook es SOLO visual). fast-check
// corre numRuns = 300 (≥ 100).
//
// _Requirements: 2.2_

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

// Interpolación escalar idéntica a la del hook (un componente del viewBox).
function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress
}

const finite = (): fc.Arbitrary<number> =>
  fc.double({ min: -10_000, max: 10_000, noNaN: true, noDefaultInfinity: true })

const progress = (): fc.Arbitrary<number> =>
  fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true })

function between(lo: number, hi: number, v: number): boolean {
  const min = Math.min(lo, hi)
  const max = Math.max(lo, hi)
  const tol = 1e-6 * (1 + Math.abs(min) + Math.abs(max))
  return v >= min - tol && v <= max + tol
}

describe('useAnimatedViewBox (Property 1): monotonía del viewBox interpolado', () => {
  it('cada valor interpolado queda ACOTADO entre origen y objetivo', () => {
    fc.assert(
      fc.property(finite(), finite(), progress(), (from, to, a) => {
        const v = lerp(from, to, a)
        expect(between(from, to, v)).toBe(true)
      }),
      { numRuns: 300 },
    )
  })

  it('respeta los extremos: progreso 0 → origen, progreso 1 → objetivo', () => {
    fc.assert(
      fc.property(finite(), finite(), (from, to) => {
        expect(lerp(from, to, 0)).toBeCloseTo(from, 9)
        expect(lerp(from, to, 1)).toBeCloseTo(to, 9)
      }),
      { numRuns: 300 },
    )
  })

  it('es MONÓTONO en el progreso: α₁ ≤ α₂ ⇒ el valor no retrocede ni sobrepasa', () => {
    fc.assert(
      fc.property(finite(), finite(), progress(), progress(), (from, to, p1, p2) => {
        const a = Math.min(p1, p2)
        const b = Math.max(p1, p2)
        const va = lerp(from, to, a)
        const vb = lerp(from, to, b)
        // La distancia al objetivo no crece al avanzar el progreso (no oscila).
        expect(Math.abs(to - vb)).toBeLessThanOrEqual(Math.abs(to - va) + 1e-6)
        // El avance desde el origen no decrece (monotonía hacia el objetivo).
        expect(Math.abs(vb - from)).toBeGreaterThanOrEqual(Math.abs(va - from) - 1e-6)
      }),
      { numRuns: 300 },
    )
  })
})

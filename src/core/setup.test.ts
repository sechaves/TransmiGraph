import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

describe('entorno del Core', () => {
  it('corre en Node sin DOM', () => {
    // Req 4.3: las pruebas del Core se ejecutan sin DOM.
    expect(typeof window).toBe('undefined')
  })

  it('fast-check ejecuta al menos 100 casos de una propiedad trivial', () => {
    // Req 1.3: fast-check disponible y configurado (≥ 100 casos).
    let count = 0
    fc.assert(
      fc.property(fc.integer(), (n) => {
        count += 1
        return n + 0 === n
      }),
      { numRuns: 100 },
    )
    expect(count).toBeGreaterThanOrEqual(100)
  })
})

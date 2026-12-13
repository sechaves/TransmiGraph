// ui/LinePanel.property.test.tsx — Propiedades de LinePanel (S4, rediseño "solo
// punticos").
//
// Feature: mejoras-visual. LinePanel es presentacional puro; cada propiedad se
// comprueba montando el componente con @testing-library/react y leyendo el DOM.
//
// Property 2: SIEMPRE se muestran las 10 troncales; cada una en uso lleva el nº
//             de Estaciones dentro del punto; las no usadas no llevan número
//             (Req 4.1, 4.3).
// Property 3: una troncal marca data-active iff tiene un Bus con ese lineId
//             (Req 4.4).

import fc from 'fast-check'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Line } from '../core/expanded'
import type { BusView } from './Board'
import { LinePanel } from './LinePanel'
import { LINE_COLORS, MAX_LINES } from '../core/lines'

afterEach(cleanup)

// Construye una Línea para la troncal `id` con `n` estaciones (contenido
// irrelevante para el panel: solo importa la longitud).
function lineFor(id: number, n: number): Line {
  return {
    id,
    color: LINE_COLORS[id % LINE_COLORS.length],
    stations: Array.from({ length: n }, (_, k) => k),
    closed: false,
  }
}

// Subconjunto de troncales en uso (ids 0..MAX_LINES-1 únicos) con un nº de
// estaciones 2..8 cada una.
const arbitraryUsedLines: fc.Arbitrary<Line[]> = fc
  .uniqueArray(fc.integer({ min: 0, max: MAX_LINES - 1 }), { minLength: 0, maxLength: MAX_LINES })
  .chain((ids) =>
    fc.tuple(...ids.map((id) => fc.integer({ min: 2, max: 8 }).map((n) => lineFor(id, n)))),
  )

function arbitraryBuses(lineIds: readonly number[]): fc.Arbitrary<BusView[]> {
  const ids = lineIds.length > 0 ? [...lineIds, 9999] : [9999]
  return fc.array(
    fc.record({
      id: fc.integer({ min: 0, max: 10_000 }),
      x: fc.double({ min: 0, max: 1000, noNaN: true }),
      y: fc.double({ min: 0, max: 1000, noNaN: true }),
      lineId: fc.constantFrom(...ids),
    }),
    { minLength: 0, maxLength: 8 },
  )
}

describe('LinePanel (mejoras-visual, Property 2): 10 troncales; nº de estaciones dentro de las usadas', () => {
  it('siempre 10 punticos; las en uso muestran su station count, las libres no', () => {
    fc.assert(
      fc.property(arbitraryUsedLines, (lines) => {
        const { container } = render(<LinePanel lines={lines} buses={[]} />)
        try {
          const items = container.querySelectorAll('.tg-line-panel-item')
          expect(items.length).toBe(MAX_LINES) // SIEMPRE las 10 troncales

          const usedById = new Map(lines.map((l) => [l.id, l]))
          for (let id = 0; id < MAX_LINES; id++) {
            const item = container.querySelector(
              `.tg-line-panel-item[data-line-id="${id}"]`,
            ) as HTMLElement
            const num = item.querySelector('.tg-line-panel-num')
            const used = usedById.get(id)
            if (used !== undefined) {
              expect(item.getAttribute('data-in-use')).toBe('true')
              expect(num).not.toBeNull()
              expect(num?.textContent).toBe(String(used.stations.length))
            } else {
              expect(item.getAttribute('data-in-use')).toBe('false')
              expect(num).toBeNull()
            }
          }
        } finally {
          cleanup()
        }
      }),
      { numRuns: 150 },
    )
  })
})

describe('LinePanel (mejoras-visual, Property 3): data-active sigue la regla has-active-bus', () => {
  it('una troncal marca data-active iff tiene un Bus con ese lineId', () => {
    fc.assert(
      fc.property(
        arbitraryUsedLines.chain((lines) =>
          arbitraryBuses(lines.map((l) => l.id)).map((buses) => ({ lines, buses })),
        ),
        ({ lines, buses }) => {
          const { container } = render(<LinePanel lines={lines} buses={buses} />)
          try {
            const usedIds = new Set(lines.map((l) => l.id))
            for (let id = 0; id < MAX_LINES; id++) {
              const item = container.querySelector(
                `.tg-line-panel-item[data-line-id="${id}"]`,
              ) as HTMLElement
              const expectedActive = usedIds.has(id) && buses.some((b) => b.lineId === id)
              expect(item.getAttribute('data-active')).toBe(String(expectedActive))
            }
          } finally {
            cleanup()
          }
        },
      ),
      { numRuns: 150 },
    )
  })
})

// ui/LinePanel.property.test.tsx — Propiedades de LinePanel (S4 + S7).
//
// Feature: mejoras-visual. Verifica tres propiedades del panel lateral de
// troncales sobre listas de Líneas y Buses generadas con fast-check (≥100
// casos). LinePanel es presentacional puro, así que cada propiedad se comprueba
// montando el componente con @testing-library/react y leyendo el DOM.
//
// Property 2: una entrada por Línea con el station count correcto (Req 4.3).
// Property 3: el diámetro del punto sigue la regla has-active-bus (Req 4.4).
// Property 5: los botones de acortar aparecen iff la Línea tiene ≥ 2 estaciones
//             (Req 7.1).

import fc from 'fast-check'
import { cleanup, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Line } from '../core/expanded'
import type { BusView } from './Board'
import { LinePanel } from './LinePanel'

afterEach(cleanup)

// Generador de una Línea: id único (lo garantiza el `uniqueArray` de abajo),
// color arbitrario y una lista de estaciones de longitud 0..8. El contenido de
// `stations` no importa para estas propiedades, solo su longitud, así que se
// usan ids arbitrarios. `closed` arbitrario (no afecta al panel).
function arbitraryLine(id: number): fc.Arbitrary<Line> {
  return fc.record({
    id: fc.constant(id),
    color: fc.constantFrom('#e4032e', '#0d47a1', '#2e7d32', '#f9a825', '#6a1b9a'),
    stations: fc.array(fc.integer({ min: 0, max: 999 }), { minLength: 0, maxLength: 8 }),
    closed: fc.boolean(),
  })
}

// Lista de Líneas con ids DISTINTOS (Req: ids únicos). Se generan ids únicos y
// luego se construye una Línea por id.
const arbitraryLines: fc.Arbitrary<Line[]> = fc
  .uniqueArray(fc.integer({ min: 0, max: 50 }), { minLength: 1, maxLength: 6 })
  .chain((ids) => fc.tuple(...ids.map((id) => arbitraryLine(id))))

// Genera Buses cuyos `lineId` se eligen entre los ids de las Líneas dadas más
// algún id ajeno, para cubrir tanto Líneas con Bus activo como sin él.
function arbitraryBuses(lineIds: readonly number[]): fc.Arbitrary<BusView[]> {
  const candidateLineIds = fc.constantFrom(...lineIds, 9999)
  return fc.array(
    fc.record({
      id: fc.integer({ min: 0, max: 10_000 }),
      x: fc.double({ min: 0, max: 1000, noNaN: true }),
      y: fc.double({ min: 0, max: 1000, noNaN: true }),
      lineId: candidateLineIds,
    }),
    { minLength: 0, maxLength: 8 },
  )
}

describe('LinePanel (mejoras-visual, Property 2): una entrada por línea con station count correcto', () => {
  it('renderiza exactamente un ítem por Línea, con color y station count correctos', () => {
    fc.assert(
      fc.property(arbitraryLines, (lines) => {
        const { container } = render(<LinePanel lines={lines} buses={[]} />)
        try {
          const items = container.querySelectorAll('.tg-line-panel-item')
          // Exactamente una entrada por Línea.
          expect(items.length).toBe(lines.length)

          for (const line of lines) {
            const item = container.querySelector(
              `.tg-line-panel-item[data-line-id="${line.id}"]`,
            )
            expect(item).not.toBeNull()
            const scoped = within(item as HTMLElement)
            // El station count mostrado coincide con `line.stations.length`.
            expect(scoped.getByText(`${line.stations.length} est.`)).toBeTruthy()
            // El punto lleva el color de la Línea.
            const dot = (item as HTMLElement).querySelector(
              '.tg-line-panel-dot',
            ) as HTMLElement | null
            expect(dot).not.toBeNull()
            expect(dot?.style.background).not.toBe('')
          }
        } finally {
          cleanup()
        }
      }),
      { numRuns: 150 },
    )
  })
})

describe('LinePanel (mejoras-visual, Property 3): dot diameter sigue la regla has-active-bus', () => {
  it('el punto mide 16px si hay un Bus con ese lineId, 10px si no', () => {
    fc.assert(
      fc.property(
        arbitraryLines.chain((lines) =>
          arbitraryBuses(lines.map((l) => l.id)).map((buses) => ({ lines, buses })),
        ),
        ({ lines, buses }) => {
          const { container } = render(<LinePanel lines={lines} buses={buses} />)
          try {
            for (const line of lines) {
              const hasActiveBus = buses.some((b) => b.lineId === line.id)
              const expected = hasActiveBus ? '16px' : '10px'
              const dot = container.querySelector(
                `.tg-line-panel-item[data-line-id="${line.id}"] .tg-line-panel-dot`,
              ) as HTMLElement | null
              expect(dot).not.toBeNull()
              expect(dot?.style.width).toBe(expected)
              expect(dot?.style.height).toBe(expected)
              expect(dot?.getAttribute('data-active')).toBe(String(hasActiveBus))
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

describe('LinePanel (mejoras-visual, Property 5): botones shorten aparecen iff línea tiene ≥ 2 estaciones', () => {
  it('cada Línea muestra 2 botones de acortar si tiene ≥ 2 estaciones, y 0 si tiene menos', () => {
    fc.assert(
      fc.property(arbitraryLines, (lines) => {
        const { container } = render(<LinePanel lines={lines} buses={[]} />)
        try {
          for (const line of lines) {
            const item = container.querySelector(
              `.tg-line-panel-item[data-line-id="${line.id}"]`,
            ) as HTMLElement | null
            expect(item).not.toBeNull()
            const buttons = item?.querySelectorAll('.tg-line-panel-shorten') ?? []
            if (line.stations.length >= 2) {
              expect(buttons.length).toBe(2)
              const ends = Array.from(buttons).map((b) => b.getAttribute('data-end'))
              expect(ends).toContain('head')
              expect(ends).toContain('tail')
            } else {
              expect(buttons.length).toBe(0)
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

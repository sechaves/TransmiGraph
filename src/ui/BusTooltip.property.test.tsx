// ui/BusTooltip.property.test.tsx — Propiedad de BusTooltip (S5).
//
// Feature: mejoras-visual. Verifica la Property 4 del diseño sobre listas de
// Tipos de Pasajero generadas con fast-check (≥100 casos). BusTooltip es
// presentacional puro, así que la propiedad se comprueba montando el componente
// con @testing-library/react y leyendo el DOM.
//
// Property 4: BusTooltip renderiza un símbolo por cada Tipo de `passengerTypes`
//             (en el mismo orden) y muestra `N pasajeros` con N = `passengerCount`
//             (Req 5.2).

import fc from 'fast-check'
import { cleanup, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { BusTooltip } from './BusTooltip'

afterEach(cleanup)

// Tipos válidos y su símbolo Unicode esperado (debe coincidir con el mapa del
// componente). El generador elige de este conjunto para cubrir todos los casos.
const SYMBOL_BY_TYPE: Record<string, string> = {
  circle: '●',
  square: '■',
  triangle: '▲',
  star: '★',
  diamond: '◆',
}
const TYPES = Object.keys(SYMBOL_BY_TYPE)

// Lista arbitraria de Tipos (0..8 entradas, con repeticiones permitidas: un Bus
// puede llevar varios Pasajeros del mismo Tipo).
const arbitraryTypes: fc.Arbitrary<string[]> = fc.array(fc.constantFrom(...TYPES), {
  minLength: 0,
  maxLength: 8,
})

describe('BusTooltip (mejoras-visual, Property 4): símbolo por tipo y count correcto', () => {
  it('renderiza un símbolo por cada tipo (en orden) y el texto "N pasajeros"', () => {
    fc.assert(
      fc.property(arbitraryTypes, fc.integer({ min: 0, max: 50 }), (types, count) => {
        const { getByTestId } = render(
          <BusTooltip passengerCount={count} passengerTypes={types} x={0} y={0} />,
        )
        try {
          const tooltip = getByTestId('bus-tooltip')
          const scoped = within(tooltip)

          // Un símbolo por cada Tipo de la lista.
          const symbols = tooltip.querySelectorAll('.tg-bus-tooltip-symbol')
          expect(symbols.length).toBe(types.length)

          // Cada símbolo corresponde al Tipo en la MISMA posición de la lista.
          types.forEach((type, i) => {
            const node = symbols[i]
            expect(node.getAttribute('data-ptype')).toBe(type)
            expect(node.textContent).toBe(SYMBOL_BY_TYPE[type])
          })

          // El texto del conteo coincide con `passengerCount`.
          expect(scoped.getByText(`${count} pasajeros`)).toBeTruthy()
        } finally {
          cleanup()
        }
      }),
      { numRuns: 150 },
    )
  })
})

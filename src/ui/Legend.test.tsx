// ui/Legend.test.tsx — Pruebas RTL de la Leyenda de Tipos (Task 4.2, Req 4).
//
// Verifica (por ejemplo):
//   - Req 4.1: aparecen las 5 formas del conjunto T con su nombre en español.
//   - Req 4.2: hay un texto que explica que cada Pasajero quiere llegar a una
//     Estación de un Tipo distinto del de su origen.
//   - Req 4.4: la Leyenda expone un rol/etiqueta accesible que la identifica
//     (role="list" + aria-label), con cada ítem como listitem etiquetado, y
//     los atributos data-legend / data-legend-type para localizarla.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Legend } from './Legend'

afterEach(cleanup)

// Nombre en español esperado por Tipo (orden canónico del conjunto T).
const EXPECTED: ReadonlyArray<{ type: string; name: string }> = [
  { type: 'circle', name: 'Círculo' },
  { type: 'square', name: 'Cuadrado' },
  { type: 'triangle', name: 'Triángulo' },
  { type: 'star', name: 'Estrella' },
  { type: 'diamond', name: 'Rombo' },
]

describe('Legend — leyenda de tipos de estación', () => {
  it('muestra las cinco formas del conjunto T con su nombre en español (Req 4.1)', () => {
    render(<Legend />)
    for (const { name } of EXPECTED) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
  })

  it('dibuja un ítem por cada Tipo con su data-legend-type (Req 4.1)', () => {
    const { container } = render(<Legend />)
    for (const { type, name } of EXPECTED) {
      const item = container.querySelector(`[data-legend-type="${type}"]`)
      expect(item).not.toBeNull()
      // El ítem contiene su nombre y una forma SVG dibujada por StationShape.
      expect(within(item as HTMLElement).getByText(name)).toBeInTheDocument()
      expect((item as HTMLElement).querySelector('svg')).not.toBeNull()
    }
  })

  it('explica que cada pasajero va a un tipo distinto al de su origen (Req 4.2)', () => {
    const { container } = render(<Legend />)
    const goal = container.querySelector('[data-legend-goal]')
    expect(goal).not.toBeNull()
    expect((goal as HTMLElement).textContent ?? '').toMatch(
      /pasajero.*tipo distinto.*origen/i,
    )
  })

  it('expone rol y etiqueta accesibles de leyenda de tipos (Req 4.4)', () => {
    const { container } = render(<Legend />)
    // Raíz localizable para pruebas.
    expect(container.querySelector('[data-legend]')).not.toBeNull()
    // Lista accesible con aria-label que la identifica.
    const list = screen.getByRole('list', {
      name: 'Leyenda de tipos de estación',
    })
    expect(list).toBeInTheDocument()
    // Cinco ítems de lista, cada uno etiquetado con el nombre de su Tipo.
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(EXPECTED.length)
    for (const { name } of EXPECTED) {
      expect(
        within(list).getByRole('listitem', { name: `Tipo ${name}` }),
      ).toBeInTheDocument()
    }
  })

  it('se puede colapsar y expandir (tarjeta discreta)', () => {
    render(<Legend />)
    const toggle = screen.getByRole('button', { name: 'Ocultar' })
    expect(screen.getByRole('list')).toBeInTheDocument()
    fireEvent.click(toggle)
    // Colapsada: la lista deja de renderizarse.
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(screen.getByRole('list')).toBeInTheDocument()
  })
})

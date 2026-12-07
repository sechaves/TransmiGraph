// ui/LineEditor.inner.test.tsx — Pruebas RTL de la edición interior de una
// Línea en el Line_Editor (Task 11.4, Req 11.3, 11.4).
//
// Interacción bajo prueba (por clics, sin drag): sobre la Línea SELECCIONADA,
//   · QUITAR una Estación interior (data-remove-at) → la Línea pierde una.
//   · INSERTAR una Estación interior (selector data-insert-station + botón de
//     hueco data-insert-at) → la Línea gana una, en la posición elegida.
//   · REORDENAR (data-move-up / data-move-down) → cambia el orden de la Línea.
//
// Todo delega en `editLines`; el Aviso devuelto usa el banner data-notice
// conservando el estado previo, y las ediciones entran al Historial (se
// verifica que Deshacer revierte una edición interior).
//
// Se traza por Modo_Clic (clics + "Crear línea"), como las demás pruebas del
// Line_Editor, para no depender de la geometría del Arrastre.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { LineEditor } from './LineEditor'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`Mapa_Prueba inválido: ${result.error.message}`)
  return result.map
}

function clickStation(id: number): void {
  fireEvent.click(screen.getByLabelText(new RegExp(`^Estación ${id} `)))
}

/** Traza una Línea de ≥3 Estaciones por Modo_Clic y la selecciona. */
function createAndSelectLine(ids: number[]): HTMLElement {
  for (const id of ids) clickStation(id)
  fireEvent.click(screen.getByText('Crear línea'))
  // La Línea recién creada tiene id 0 (primera Línea).
  fireEvent.click(screen.getByText(/^Línea #0/))
  return screen.getByLabelText(/^Editar interior de la línea/)
}

/** Lista de ids (en orden) que muestra la vista de secuencia de la Línea. */
function seqStationIds(panel: HTMLElement): number[] {
  return Array.from(panel.querySelectorAll('[data-seq-station]')).map((el) =>
    Number(el.getAttribute('data-seq-station')),
  )
}

describe('LineEditor · edición interior de una línea (Task 11.4)', () => {
  it('quitar una estación interior acorta la línea en uno (Req 11.4)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    // Línea 0 → 1 → 2 → 4: estaciones 1 y 2 son interiores.
    const panel = createAndSelectLine([0, 1, 2, 4])
    expect(seqStationIds(panel)).toEqual([0, 1, 2, 4])

    // Las Puntas (índices 0 y 3) NO tienen botón "quitar".
    expect(panel.querySelector('[data-remove-at="0"]')).toBeNull()
    expect(panel.querySelector('[data-remove-at="3"]')).toBeNull()

    // Quitar la Estación interior en el índice 1 (la estación #1).
    const removeBtn = panel.querySelector('[data-remove-at="1"]') as HTMLButtonElement
    expect(removeBtn).not.toBeNull()
    fireEvent.click(removeBtn)

    const after = screen.getByLabelText(/^Editar interior de la línea/)
    expect(seqStationIds(after)).toEqual([0, 2, 4])
    // No hay Aviso tras una edición válida.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('insertar una estación interior alarga la línea en uno, en la posición elegida (Req 11.3)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    const panel = createAndSelectLine([0, 1, 4])
    expect(seqStationIds(panel)).toEqual([0, 1, 4])

    // Elegir la Estación #3 en el selector y pulsar el hueco de la posición 1
    // (entre #0 y #1).
    const select = panel.querySelector('[data-insert-station]') as HTMLSelectElement
    fireEvent.change(select, { target: { value: '3' } })
    const gap = panel.querySelector('[data-insert-at="1"]') as HTMLButtonElement
    expect(gap).not.toBeNull()
    fireEvent.click(gap)

    const after = screen.getByLabelText(/^Editar interior de la línea/)
    expect(seqStationIds(after)).toEqual([0, 3, 1, 4])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reordenar con subir/bajar cambia el orden de la línea', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    const panel = createAndSelectLine([0, 1, 2, 4])
    expect(seqStationIds(panel)).toEqual([0, 1, 2, 4])

    // Bajar la estación del índice 1 (#1) una posición → [0, 2, 1, 4].
    const down = panel.querySelector('[data-move-down="1"]') as HTMLButtonElement
    fireEvent.click(down)
    expect(seqStationIds(screen.getByLabelText(/^Editar interior de la línea/))).toEqual([
      0, 2, 1, 4,
    ])

    // Subir la estación del índice 2 (ahora #1) → vuelve a [0, 1, 2, 4].
    const up = screen
      .getByLabelText(/^Editar interior de la línea/)
      .querySelector('[data-move-up="2"]') as HTMLButtonElement
    fireEvent.click(up)
    expect(seqStationIds(screen.getByLabelText(/^Editar interior de la línea/))).toEqual([
      0, 1, 2, 4,
    ])
  })

  it('una edición interior entra al Historial: Deshacer la revierte (Req 8)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    const panel = createAndSelectLine([0, 1, 2, 4])
    const removeBtn = panel.querySelector('[data-remove-at="1"]') as HTMLButtonElement
    fireEvent.click(removeBtn)
    expect(seqStationIds(screen.getByLabelText(/^Editar interior de la línea/))).toEqual([
      0, 2, 4,
    ])

    // Deshacer repone la Estación quitada.
    fireEvent.click(screen.getByLabelText('Deshacer edición de líneas'))
    expect(seqStationIds(screen.getByLabelText(/^Editar interior de la línea/))).toEqual([
      0, 1, 2, 4,
    ])
  })
})

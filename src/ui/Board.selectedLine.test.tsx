// ui/Board.selectedLine.test.tsx — Fase 2 (edicion-partida): resalte de la
// Línea SELECCIONADA en el Modo_Partida.
//
// `selectedLineId` es ADITIVA y SOLO VISUAL: si se pasa, el grupo
// `data-line-id` correspondiente se marca con `data-selected="true"` y dibuja
// un trazo de REALCE (`[data-selected-halo]`) por debajo de la Línea en SU
// propio color (`line.color`, de la paleta `LINE_COLORS`). Si no se pasa, nada
// se marca (no-regresión).

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Line } from '../core/expanded'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { Board } from './Board'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`El Mapa_Prueba no cargó: ${result.error.message}`)
  return result.map
}

function pickThree(map: GameMap): [number, number, number] {
  const ids = map.visibleAt(map.stageCount).map((s) => s.id)
  if (ids.length < 3) throw new Error('Se necesitan ≥ 3 Estaciones visibles.')
  return [ids[0], ids[1], ids[2]]
}

describe('Board — resalte de la Línea seleccionada (Fase 2)', () => {
  it('sin selectedLineId no hay halo ni marca de selección (no-regresión)', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const line: Line = { id: 0, color: '#e6194b', stations: [a, b, c], closed: false }
    const { container } = render(<Board map={map} stage={map.stageCount} lines={[line]} />)
    expect(container.querySelector('[data-selected-halo]')).toBeNull()
    expect(container.querySelector('[data-line-id="0"]')?.getAttribute('data-selected')).toBeNull()
  })

  it('con selectedLineId marca el grupo y dibuja el halo en el color de la Línea', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const line0: Line = { id: 0, color: '#e6194b', stations: [a, b, c], closed: false }
    const line1: Line = { id: 1, color: '#3cb44b', stations: [a, c], closed: false }
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[line0, line1]} selectedLineId={1} />,
    )
    // La Línea 1 (seleccionada) está marcada y tiene halo; la 0 no.
    const g1 = container.querySelector('[data-line-id="1"]') as Element
    const g0 = container.querySelector('[data-line-id="0"]') as Element
    expect(g1.getAttribute('data-selected')).toBe('true')
    expect(g0.getAttribute('data-selected')).toBeNull()
    const halo = g1.querySelector('[data-selected-halo]') as SVGElement
    expect(halo).not.toBeNull()
    expect(halo.getAttribute('stroke')).toBe('#3cb44b')
    // Solo la seleccionada tiene halo.
    expect(container.querySelectorAll('[data-selected-halo]').length).toBe(1)
  })
})

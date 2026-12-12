// ui/Board.viewBoxOverride.test.tsx — Prueba RTL de la prop aditiva
// `viewBoxOverride` del Board (Task 3.6 de partida-ajustes, Req 2.1, 2.4).
//
// Sin la prop, el SVG usa `computeViewBox(map.visibleAt(stage))` como atributo
// `viewBox` (comportamiento previo intacto, no regresión de la API). Con la
// prop presente, el SVG usa EXACTAMENTE la cadena recibida. La prop es SOLO
// visual: no cambia qué Estaciones se dibujan (eso lo controlan
// `stage`/`revealedStationIds`), así que verificamos también que el conjunto de
// Estaciones renderizadas es idéntico con y sin override.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { Board } from './Board'
import { computeViewBox } from './viewBox'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Prueba no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

function renderedStationIds(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('[data-station-id]'))
    .map((n) => Number(n.getAttribute('data-station-id')))
    .sort((a, b) => a - b)
}

describe('Board (Task 3.6): prop aditiva viewBoxOverride', () => {
  const map = loadTestMap()
  const stage = 2

  it('sin la prop usa computeViewBox(stageStations) como atributo viewBox', () => {
    const { container } = render(<Board map={map} stage={stage} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('viewBox')).toBe(computeViewBox(map.visibleAt(stage)))
  })

  it('con la prop usa EXACTAMENTE esa cadena como atributo viewBox', () => {
    const override = '-12.5 -7 345 210'
    const { container } = render(
      <Board map={map} stage={stage} viewBoxOverride={override} />,
    )
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('viewBox')).toBe(override)
  })

  it('el override NO cambia qué Estaciones se dibujan (solo visual)', () => {
    const sin = render(<Board map={map} stage={stage} />)
    const idsSin = renderedStationIds(sin.container)
    cleanup()

    const con = render(
      <Board map={map} stage={stage} viewBoxOverride="-12.5 -7 345 210" />,
    )
    const idsCon = renderedStationIds(con.container)

    expect(idsCon).toEqual(idsSin)
  })
})

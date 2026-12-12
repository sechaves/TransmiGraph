// ui/Board.trazado.test.tsx — Pruebas RTL de las capas nuevas del trazado
// (Tarea 2.3) y la NO-REGRESIÓN del Board (Tarea 2.4, NO opcional).
//
// Feature: partida-trazado. Las props `ghostPolyline`, `candidateStationId`,
// `onLineSegmentPointerDown` y `confirmingLineId` son ADITIVAS: con solo las
// props existentes el Board debe renderizar IDÉNTICO (capas ghost/candidate
// vacías, sin capa line-hit, sin clase de confirmación). Aquí se fija ese
// contrato y el comportamiento de cada capa nueva.

import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Line } from '../core/expanded'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { Board } from './Board'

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

// Tres Estaciones visibles en la Etapa máxima para construir una Línea de
// prueba A—B—C (B interior; A y C Puntas). Se toman los tres primeros ids de V_k.
function pickThree(map: GameMap): [number, number, number] {
  const ids = map.visibleAt(map.stageCount).map((s) => s.id)
  if (ids.length < 3) throw new Error('El Mapa_Prueba necesita ≥ 3 Estaciones visibles.')
  return [ids[0], ids[1], ids[2]]
}

describe('Board — no-regresión (Tarea 2.4): API aditiva, render idéntico', () => {
  it('sin las props nuevas: capa ghost vacía, candidate vacía, sin line-hit, sin confirmación', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const line: Line = { id: 0, color: '#e6194b', stations: [a, b, c], closed: false }
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[line]} />,
    )

    // La capa ghost existe pero está vacía (ni polilínea ni segmento).
    const ghost = container.querySelector('[data-layer="ghost"]')
    expect(ghost).not.toBeNull()
    expect(ghost?.querySelector('[data-ghost-polyline]')).toBeNull()
    expect(ghost?.querySelector('[data-ghost-segment]')).toBeNull()

    // La capa candidate existe pero sin ningún halo.
    const candidate = container.querySelector('[data-layer="candidate"]')
    expect(candidate).not.toBeNull()
    expect(candidate?.querySelector('[data-candidate-station]')).toBeNull()

    // La capa line-hit NO se dibuja si no llega el callback.
    expect(container.querySelector('[data-layer="line-hit"]')).toBeNull()

    // El grupo de la Línea NO lleva la marca de confirmación.
    const group = container.querySelector('[data-line-id="0"]')
    expect(group).not.toBeNull()
    expect(group?.getAttribute('data-confirming')).toBeNull()
    expect(group?.classList.contains('tg-line-confirming')).toBe(false)
  })

  it('el ghostSegment simple del Modo_Evaluación sigue funcionando (coexistencia)', () => {
    const map = loadTestMap()
    const { container } = render(
      <Board
        map={map}
        stage={map.stageCount}
        ghostSegment={{ from: { x: 1, y: 2 }, to: { x: 3, y: 4 } }}
      />,
    )
    const seg = container.querySelector('[data-ghost-segment]')
    expect(seg).not.toBeNull()
    // Sin ghostPolyline no hay polilínea.
    expect(container.querySelector('[data-ghost-polyline]')).toBeNull()
  })
})

describe('Board — capas nuevas del trazado (Tarea 2.3)', () => {
  it('data-layer="ghost" dibuja un <polyline> solo cuando llega ghostPolyline', () => {
    const map = loadTestMap()
    const { container } = render(
      <Board
        map={map}
        stage={map.stageCount}
        ghostPolyline={{ points: [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 5 }] }}
      />,
    )
    const poly = container.querySelector('[data-ghost-polyline]')
    expect(poly).not.toBeNull()
    expect(poly?.getAttribute('points')).toBe('0,0 10,10 20,5')
    // La polilínea tiene prioridad: no se dibuja el segmento simple.
    expect(container.querySelector('[data-ghost-segment]')).toBeNull()
  })

  it('data-layer="candidate" resalta solo con candidateStationId visible', () => {
    const map = loadTestMap()
    const [a] = pickThree(map)
    const { container } = render(
      <Board map={map} stage={map.stageCount} candidateStationId={a} />,
    )
    const halo = container.querySelector('[data-candidate-station]')
    expect(halo).not.toBeNull()
    expect(halo?.getAttribute('data-candidate-station')).toBe(String(a))
  })

  it('data-layer="candidate" queda vacía si candidateStationId no es visible', () => {
    const map = loadTestMap()
    const { container } = render(
      <Board map={map} stage={map.stageCount} candidateStationId={999999} />,
    )
    expect(container.querySelector('[data-candidate-station]')).toBeNull()
  })

  it('data-layer="line-hit" existe solo con onLineSegmentPointerDown y reporta {lineId,index,a,b}', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const line: Line = { id: 2, color: '#3cb44b', stations: [a, b, c], closed: false }
    const onSeg = vi.fn()
    const { container } = render(
      <Board
        map={map}
        stage={map.stageCount}
        lines={[line]}
        onLineSegmentPointerDown={onSeg}
      />,
    )
    const layer = container.querySelector('[data-layer="line-hit"]')
    expect(layer).not.toBeNull()
    const hits = layer?.querySelectorAll('line[data-seg-index]') ?? []
    // Línea de 3 Estaciones → 2 Tramos.
    expect(hits.length).toBe(2)

    // El primer Tramo A—B tiene index = 1 (posición del extremo derecho B).
    const first = hits[0]
    expect(first.getAttribute('data-line-id')).toBe('2')
    expect(first.getAttribute('data-seg-index')).toBe('1')

    // pointerdown de ratón dispara el callback con el agarre correcto.
    fireEvent.pointerDown(first, { pointerType: 'mouse' })
    expect(onSeg).toHaveBeenCalledTimes(1)
    const grab = onSeg.mock.calls[0][0]
    expect(grab).toEqual({ lineId: 2, index: 1, a, b })
  })

  it('line-hit ignora pointerdown no-ratón (táctil no arranca gesto de Tramo)', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const line: Line = { id: 3, color: '#4363d8', stations: [a, b, c], closed: false }
    const onSeg = vi.fn()
    const { container } = render(
      <Board
        map={map}
        stage={map.stageCount}
        lines={[line]}
        onLineSegmentPointerDown={onSeg}
      />,
    )
    const hit = container.querySelector('[data-layer="line-hit"] line[data-seg-index]')
    expect(hit).not.toBeNull()
    fireEvent.pointerDown(hit as Element, { pointerType: 'touch' })
    expect(onSeg).not.toHaveBeenCalled()
  })

  it('confirmingLineId marca el grupo data-line-id correcto', () => {
    const map = loadTestMap()
    const [a, b, c] = pickThree(map)
    const l0: Line = { id: 0, color: '#e6194b', stations: [a, b], closed: false }
    const l1: Line = { id: 1, color: '#3cb44b', stations: [b, c], closed: false }
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[l0, l1]} confirmingLineId={1} />,
    )
    const g0 = container.querySelector('[data-layer="lines"] [data-line-id="0"]')
    const g1 = container.querySelector('[data-layer="lines"] [data-line-id="1"]')
    expect(g0?.getAttribute('data-confirming')).toBeNull()
    expect(g0?.classList.contains('tg-line-confirming')).toBe(false)
    expect(g1?.getAttribute('data-confirming')).toBe('true')
    expect(g1?.classList.contains('tg-line-confirming')).toBe(true)
  })
})

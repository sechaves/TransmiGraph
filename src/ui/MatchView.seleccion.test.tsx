// ui/MatchView.seleccion.test.tsx — Fase 2 (edicion-partida): selección de
// línea y edición (borrar/acortar) en el Modo_Partida.
//
// Verifica la integración en MatchView:
//   - tras crear una Línea con el gesto, el panel la muestra EN USO y pulsarla
//     la SELECCIONA (el Board la marca `data-selected` y dibuja su halo);
//   - con la Línea seleccionada aparecen las acciones; pulsar "Borrar línea"
//     encola un `delete` que, aplicado por `step`, saca la Línea de las activas;
//   - crear/extender operan sobre la Línea seleccionada (el gesto usa
//     `selectedLineId` para desempatar en estaciones de cruce — cubierto en
//     useLineDraw.resolve; aquí comprobamos el cableado de selección y borrado).
//
// Mismo arnés de rAF controlado + fake timers acotados que MatchView.trazado.

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import MatchView from './MatchView'

function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) throw new Error(`El Mapa_Bogotá no cargó: ${result.error.message}`)
  return result.map
}

describe('MatchView — selección y edición en partida (Fase 2)', () => {
  let scheduled: Map<number, FrameRequestCallback>
  let nextId: number
  let nowMs: number

  beforeEach(() => {
    scheduled = new Map()
    nextId = 0
    nowMs = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
      const id = ++nextId
      scheduled.set(id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
      scheduled.delete(id)
    })
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    cleanup()
  })

  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const batch = Array.from(scheduled.values())
    scheduled.clear()
    nowMs += deltaMs
    act(() => {
      for (const cb of batch) cb(nowMs)
    })
  }

  function advanceFrames(n: number): void {
    for (let i = 0; i < n; i++) fireFrame(250)
  }

  function twoVisibleStations(container: HTMLElement): [Element, Element] {
    const nodes = container.querySelectorAll('[data-layer="stations"] [data-station-id]')
    if (nodes.length < 2) throw new Error('Se necesitan ≥ 2 Estaciones visibles.')
    return [nodes[0], nodes[1]]
  }

  function stationId(el: Element): number {
    return Number(el.getAttribute('data-station-id'))
  }

  // Crea una Línea con el gesto suelto→destino y devuelve el id de la Línea nueva.
  function crearLinea(container: HTMLElement, map: GameMap): void {
    const svg = container.querySelector('svg') as SVGSVGElement
    const [a, b] = twoVisibleStations(container)
    const dest = map.stations.get(stationId(b))
    if (dest === undefined) throw new Error('Estación destino inexistente.')
    act(() => {
      fireEvent.pointerDown(a, { pointerType: 'mouse' })
    })
    act(() => {
      fireEvent.pointerMove(svg, { pointerType: 'mouse', clientX: dest.x, clientY: dest.y })
    })
    act(() => {
      fireEvent.pointerUp(b, { pointerType: 'mouse' })
    })
    advanceFrames(4)
  }

  it('crear una línea, seleccionarla (Board la resalta) y borrarla la saca de las activas', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)

    crearLinea(container, map)

    // Hay exactamente una Línea dibujada (id 0, la primera creada).
    const grupos = container.querySelectorAll('[data-layer="lines"] [data-line-id]')
    expect(grupos.length).toBe(1)

    // El panel muestra la troncal 0 EN USO y pulsable.
    const selectBtn = container.querySelector('[data-select-line="0"]') as HTMLButtonElement
    expect(selectBtn).not.toBeNull()

    // Seleccionar la línea 0.
    act(() => {
      fireEvent.click(selectBtn)
    })

    // El Board la marca como seleccionada y dibuja su halo.
    const grupo0 = container.querySelector('[data-layer="lines"] [data-line-id="0"]') as Element
    expect(grupo0.getAttribute('data-selected')).toBe('true')
    expect(grupo0.querySelector('[data-selected-halo]')).not.toBeNull()

    // Aparecen las acciones; pulsar "Borrar línea" encola el delete.
    const delBtn = container.querySelector('[data-delete-line]') as HTMLButtonElement
    expect(delBtn).not.toBeNull()
    act(() => {
      fireEvent.click(delBtn)
    })

    // El próximo step aplica el delete: la Línea 0 sale de las activas (pasa a
    // retirada y sus buses la completan). Avanzamos frames para que se consuma.
    advanceFrames(8)
    expect(
      container.querySelector('[data-layer="lines"] [data-line-id="0"]'),
    ).toBeNull()
  })

  it('al deseleccionar (clic de nuevo) el Board deja de resaltar la línea', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)
    crearLinea(container, map)

    const selectBtn = container.querySelector('[data-select-line="0"]') as HTMLButtonElement
    act(() => {
      fireEvent.click(selectBtn)
    })
    expect(
      (container.querySelector('[data-layer="lines"] [data-line-id="0"]') as Element).getAttribute(
        'data-selected',
      ),
    ).toBe('true')

    // Segundo clic → deselecciona.
    act(() => {
      fireEvent.click(container.querySelector('[data-select-line="0"]') as HTMLButtonElement)
    })
    expect(
      (container.querySelector('[data-layer="lines"] [data-line-id="0"]') as Element).getAttribute(
        'data-selected',
      ),
    ).toBeNull()
    expect(container.querySelector('[data-selected-halo]')).toBeNull()
  })
})

// ui/MatchView.trazado.test.tsx — Pruebas RTL de integración del trazado
// (Tarea 3.3) y de la animación de confirmación (Tarea 3.4).
//
// Feature: partida-trazado. MatchView cablea `useLineDraw` con el Board y
// reenvía cada `LineEdit` a `queueEdit` del Game_Loop; al observar que
// `state.lines` cambió marca `confirmingLineId` durante ≤400ms sin pausar el
// Reloj. Aquí se verifica:
//   - un gesto sobre una Estación suelta → soltar sobre otra Estación visible
//     ENCOLA un `create` y, tras aplicarlo, aparece la Línea en el Board;
//   - durante el gesto la capa `data-layer="ghost"` tiene un `<polyline>` y al
//     soltar queda vacía;
//   - un `pointerdown` táctil NO arranca el gesto;
//   - el Reloj sigue avanzando durante y después del gesto (rAF no se pausa);
//   - tras aplicar el edit el grupo de la Línea recibe la clase de confirmación
//     y se limpia a ≤400ms (timers controlados).
//
// Arnés de rAF controlado (fiel al navegador) idéntico al de MatchView.test.tsx:
// cola por id, un frame ejecuta TODOS los callbacks en cola con el mismo
// timestamp. Los temporizadores de `setTimeout`/`clearTimeout` se simulan con
// fake timers de Vitest SIN tocar rAF (toFake acotado).

import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import MatchView from './MatchView'

function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Bogotá no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

describe('MatchView — integración y animación del trazado (Tareas 3.3, 3.4)', () => {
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
    // Fake timers SOLO para setTimeout/clearTimeout (la confirmación), sin
    // interferir con el arnés de rAF controlado de arriba.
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

  // Dos Estaciones visibles distintas en el Board al montar (capa stations).
  function twoVisibleStations(container: HTMLElement): [Element, Element] {
    const nodes = container.querySelectorAll('[data-layer="stations"] [data-station-id]')
    if (nodes.length < 2) throw new Error('Se necesitan ≥ 2 Estaciones visibles.')
    return [nodes[0], nodes[1]]
  }

  function stationId(el: Element): number {
    return Number(el.getAttribute('data-station-id'))
  }

  it('gesto Estación suelta → otra Estación: encola create y dibuja la Línea; reloj sigue', () => {
    const map = loadBogotaMap()
    const { container, getByTestId } = render(<MatchView map={map} onExit={() => {}} />)

    const svg = container.querySelector('svg') as SVGSVGElement
    const [a, b] = twoVisibleStations(container)
    const originId = stationId(a)
    const destStation = map.stations.get(stationId(b))
    if (destStation === undefined) throw new Error('Estación destino inexistente.')

    expect(getByTestId('match-clock').textContent).toBe('00:00')
    // Al inicio no hay ninguna Línea dibujada.
    expect(container.querySelectorAll('[data-layer="lines"] [data-line-id]').length).toBe(0)

    // pointerdown sobre la Estación origen (ratón) → arranca el gesto.
    act(() => {
      fireEvent.pointerDown(a, { pointerType: 'mouse' })
    })

    // Mover el cursor sobre el centro del destino para enganchar la candidata.
    act(() => {
      fireEvent.pointerMove(svg, {
        pointerType: 'mouse',
        clientX: destStation.x,
        clientY: destStation.y,
      })
    })

    // Durante el gesto, la capa ghost tiene una polilínea.
    expect(container.querySelector('[data-layer="ghost"] [data-ghost-polyline]')).not.toBeNull()

    // Soltar sobre la Estación destino (el Board resuelve stationId por el target).
    act(() => {
      fireEvent.pointerUp(b, { pointerType: 'mouse' })
    })

    // Tras soltar, la capa ghost queda vacía (se retira el fantasma).
    expect(container.querySelector('[data-layer="ghost"] [data-ghost-polyline]')).toBeNull()

    // El próximo step aplica el `create` encolado: aparece una Línea en el Board.
    // Avanzamos varios frames (≥ 4 s de Reloj) para que el `step` consuma el
    // edit y el Reloj muestre un valor distinto de 00:00 (muestra segundos enteros).
    advanceFrames(20)
    const lineGroups = container.querySelectorAll('[data-layer="lines"] [data-line-id]')
    expect(lineGroups.length).toBe(1)

    // El Reloj siguió avanzando durante y después del gesto (rAF no se pausó).
    expect(getByTestId('match-clock').textContent).not.toBe('00:00')
    void originId
  })

  it('un pointerdown táctil NO arranca el gesto (no hay fantasma)', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)
    const svg = container.querySelector('svg') as SVGSVGElement
    const [a] = twoVisibleStations(container)

    act(() => {
      fireEvent.pointerDown(a, { pointerType: 'touch' })
      fireEvent.pointerMove(svg, { pointerType: 'touch', clientX: 10, clientY: 10 })
    })

    expect(container.querySelector('[data-layer="ghost"] [data-ghost-polyline]')).toBeNull()
  })

  it('tras aplicar el create, la Línea recibe la clase de confirmación y se limpia a ≤400ms', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)
    const svg = container.querySelector('svg') as SVGSVGElement
    const [a, b] = twoVisibleStations(container)
    const destStation = map.stations.get(stationId(b))
    if (destStation === undefined) throw new Error('Estación destino inexistente.')

    // Cada evento en su propio `act(...)` para que entre ellos ocurra el
    // re-render que actualiza el DragState del hook (si se agrupan en un solo
    // `act`, el pointerup leería el estado previo al pointerdown).
    act(() => {
      fireEvent.pointerDown(a, { pointerType: 'mouse' })
    })
    act(() => {
      fireEvent.pointerMove(svg, {
        pointerType: 'mouse',
        clientX: destStation.x,
        clientY: destStation.y,
      })
    })
    act(() => {
      fireEvent.pointerUp(b, { pointerType: 'mouse' })
    })

    // El step aplica el edit; MatchView observa el cambio de state.lines y marca
    // la Línea nueva como en confirmación. El temporizador de 400ms es de fake
    // timers: no avanza con los frames de rAF (solo con advanceTimersByTime).
    advanceFrames(4)
    const group = container.querySelector('[data-layer="lines"] [data-line-id]')
    expect(group).not.toBeNull()
    expect(group?.classList.contains('tg-line-confirming')).toBe(true)
    expect(group?.getAttribute('data-confirming')).toBe('true')

    // A ≤400ms el temporizador limpia la marca de confirmación.
    act(() => {
      vi.advanceTimersByTime(400)
    })
    const after = container.querySelector('[data-layer="lines"] [data-line-id]')
    expect(after?.classList.contains('tg-line-confirming')).toBe(false)
    expect(after?.getAttribute('data-confirming')).toBeNull()
  })
})

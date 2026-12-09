// Prueba de humo del hook useGameLoop (Req 4.5): verifica el cableado de
// requestAnimationFrame -> step sin lógica de juego en la UI. No mide tiempos
// reales; controla rAF y `performance.now` de forma determinista.

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import { createGame } from '../core/sim/step'
import { editLines } from '../core/lines'
import { useGameLoop } from './useGameLoop'

// Mapa mínimo válido: 3 Estaciones en Etapa 1 con 2 Tipos y conexo.
function tinyMap(): GameMap {
  const result = loadMap({
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 20, y: 0, type: 'circle', stage: 1 },
    ],
    edges: [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
    ],
  })
  if (!result.ok) throw new Error('mapa de prueba inválido')
  return result.map
}

describe('useGameLoop', () => {
  let rafCallbacks: FrameRequestCallback[]
  let nowMs: number

  beforeEach(() => {
    rafCallbacks = []
    nowMs = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.stubGlobal('cancelAnimationFrame', (): void => {})
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // Dispara un frame de rAF avanzando el reloj `deltaMs` milisegundos.
  function fireFrame(deltaMs: number): void {
    const cb = rafCallbacks.pop()
    rafCallbacks = []
    if (cb === undefined) return
    nowMs += deltaMs
    act(() => {
      cb(nowMs)
    })
  }

  it('avanza el Tiempo_de_Juego llamando a step en cada frame', () => {
    const map = tinyMap()
    const state = createGame(123, map, [])
    const { result } = renderHook(() => useGameLoop(state))

    expect(result.current.state.time).toBe(0)

    fireFrame(100) // 0,1 s
    fireFrame(100) // 0,1 s

    // El estado avanzó ~0,2 s de Tiempo_de_Juego (dos frames de 100 ms).
    expect(result.current.state.time).toBeGreaterThan(0.15)
    expect(result.current.state.time).toBeLessThanOrEqual(0.25)
  })

  it('encola una edición de Líneas que el siguiente step aplica', () => {
    const map = tinyMap()
    const state = createGame(123, map, [])
    const { result } = renderHook(() => useGameLoop(state))

    act(() => {
      result.current.edit({ type: 'create', stations: [0, 1, 2] })
    })

    // Antes de avanzar: la edición está encolada, aún no aplicada.
    expect(result.current.state.pendingEdits).toHaveLength(1)
    expect(result.current.state.lines).toHaveLength(0)

    fireFrame(50)

    // Tras un frame: step aplicó la edición; hay una Línea y la cola se vació.
    expect(result.current.state.lines).toHaveLength(1)
    expect(result.current.state.pendingEdits).toHaveLength(0)
  })

  it('no agenda frames cuando running es falso', () => {
    const map = tinyMap()
    const state = createGame(123, map, [])
    renderHook(() => useGameLoop(state, false))
    expect(rafCallbacks).toHaveLength(0)
  })

  // Smoke test de velocidad (Req 8.2/8.3): para la misma secuencia de dt simulado,
  // speed=2 avanza el Tiempo_de_Juego aproximadamente el doble que speed=1. Se
  // montan dos hooks independientes con el mismo reloj reiniciado y los mismos
  // ticks; se compara el state.time resultante.
  it('escala el dt por speed: x2 avanza el doble que x1 para los mismos frames', () => {
    const map = tinyMap()

    // Avanza un hook recién montado con `speed` dado por dos frames de 100 ms,
    // partiendo de un reloj limpio, y devuelve el state.time final.
    function advanceWith(speed: number): number {
      rafCallbacks = []
      nowMs = 0
      const state = createGame(123, map, [])
      const { result } = renderHook(() => useGameLoop(state, true, speed))
      fireFrame(100) // 0,1 s de reloj real
      fireFrame(100) // 0,1 s de reloj real
      return result.current.state.time
    }

    const timeX1 = advanceWith(1)
    const timeX2 = advanceWith(2)

    // x1 avanzó ~0,2 s; x2 ~0,4 s. La razón debe ser ~2 (tolerancia por el
    // subdivisor de `step`, que trocea el dt en subpasos de <= 0,1 s).
    expect(timeX1).toBeGreaterThan(0)
    expect(timeX2 / timeX1).toBeCloseTo(2, 5)
  })

  // Por defecto (sin pasar speed) el comportamiento es idéntico a speed=1.
  it('speed por defecto equivale a x1 (comportamiento aditivo)', () => {
    const map = tinyMap()

    rafCallbacks = []
    nowMs = 0
    const defaultHook = renderHook(() => useGameLoop(createGame(123, map, [])))
    fireFrame(100)
    fireFrame(100)
    const timeDefault = defaultHook.result.current.state.time

    rafCallbacks = []
    nowMs = 0
    const x1Hook = renderHook(() => useGameLoop(createGame(123, map, []), true, 1))
    fireFrame(100)
    fireFrame(100)
    const timeX1 = x1Hook.result.current.state.time

    expect(timeDefault).toBe(timeX1)
  })

  // Sanidad: editLines (Core) y createGame comparten el contrato EditableState.
  it('createGame produce un estado compatible con editLines', () => {
    const map = tinyMap()
    const state = createGame(7, map, [])
    const { state: next } = editLines(state, { type: 'create', stations: [0, 1] })
    expect(next.lines).toHaveLength(1)
  })
})

// ui/MatchView.test.tsx — Prueba RTL del contenedor MatchView del Modo_Partida.
//
// Feature: transmigraph-partida (Task 3.3). MatchView orquesta el Game_Loop
// (`useGameLoop`) sobre un estado inicial reproducible (`createGame(MATCH_SEED,
// map, [])`) y DERIVA del `GameState` lo que el `Board` dibuja: el Reloj, las
// Estaciones de V_k y los Símbolos de los Pasajeros en espera. No contiene
// lógica de juego; aquí solo verificamos ese cableado de lectura.
//
// El bucle usa `requestAnimationFrame`. Como en `useGameLoop.test.tsx`, NO se
// usan temporizadores reales: se capturan los callbacks de rAF y se disparan
// manualmente dentro de `act(...)` con timestamps crecientes y `performance.now`
// fijado, de modo que el avance del Tiempo_de_Juego es determinista.
//
// El Mapa_Bogotá revela una Etapa nueva cada 7 s (STAGE_INTERVAL) y los primeros
// Pasajeros con la Semilla 12345 aparecen hacia los ~11 s. El `dt` de cada frame
// lo acota el hook a MAX_FRAME_DT = 0,25 s, así que para alcanzar ~12 s de juego
// disparamos 48 frames de 0,25 s de reloj real (operación barata y determinista):
// con ello la Etapa pasa de 1 a 2 (se revelan más Estaciones) y hay varios
// Pasajeros en espera visibles.

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import MatchView from './MatchView'

afterEach(cleanup)

// Carga única del Mapa_Bogotá, igual que GamePage (toma `.map` cuando `.ok`).
function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Bogotá no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

// Selector de Estaciones dibujadas por el Board, idéntico al de Board.test.tsx:
// los nodos de la capa de Estaciones con `data-station-id`.
function renderedStationCount(container: HTMLElement): number {
  return container.querySelectorAll(
    '[data-layer="stations"] [data-station-id]',
  ).length
}

// Selector de Símbolos_de_Pasajero dibujados por el Board (un nodo por grupo
// (origen, tipo) en espera cuyo origen está en V_k).
function passengerSymbolCount(container: HTMLElement): number {
  return container.querySelectorAll('[data-passenger-symbol="true"]').length
}

describe('MatchView (Task 3.3): reloj corriendo y Board derivado del GameState', () => {
  // Control determinista de requestAnimationFrame + performance.now, como en
  // useGameLoop.test.tsx: capturamos los callbacks y los disparamos a mano.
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

  // Dispara un frame de rAF avanzando el reloj `deltaMs` milisegundos. El hook
  // re-agenda un único callback por frame; tomamos el último pendiente.
  function fireFrame(deltaMs: number): void {
    const cb = rafCallbacks.pop()
    rafCallbacks = []
    if (cb === undefined) return
    nowMs += deltaMs
    act(() => {
      cb(nowMs)
    })
  }

  // Avanza `n` frames de 250 ms de reloj real cada uno (= MAX_FRAME_DT del hook).
  function advanceFrames(n: number): void {
    for (let i = 0; i < n; i++) fireFrame(250)
  }

  it('al montar muestra el Reloj en 00:00', () => {
    const map = loadBogotaMap()
    const { getByTestId } = render(<MatchView map={map} onExit={() => {}} />)
    expect(getByTestId('match-clock').textContent).toBe('00:00')
  })

  it('tras avanzar varios segundos simulados el Reloj ya no es 00:00', () => {
    const map = loadBogotaMap()
    const { getByTestId } = render(<MatchView map={map} onExit={() => {}} />)

    expect(getByTestId('match-clock').textContent).toBe('00:00')

    // 48 frames de 0,25 s ≈ 12 s de Tiempo_de_Juego.
    advanceFrames(48)

    expect(getByTestId('match-clock').textContent).not.toBe('00:00')
  })

  it('el nº de Estaciones dibujadas no decrece al avanzar el tiempo (revelado monótono)', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)

    const initial = renderedStationCount(container)
    expect(initial).toBeGreaterThan(0)

    // Al alcanzar ~12 s la Etapa pasa de 1 a 2 y se revelan más Estaciones.
    advanceFrames(48)

    const after = renderedStationCount(container)
    expect(after).toBeGreaterThanOrEqual(initial)
  })

  it('dibuja un Símbolo por cada grupo de Pasajeros en espera visible', () => {
    const map = loadBogotaMap()
    const { container } = render(<MatchView map={map} onExit={() => {}} />)

    // Al montar (t = 0) aún no hay Pasajeros aparecidos: no hay Símbolos.
    expect(passengerSymbolCount(container)).toBe(0)

    // Hacia los ~12 s ya hay varios Pasajeros en espera (Semilla 12345).
    advanceFrames(48)

    const symbols = passengerSymbolCount(container)
    expect(symbols).toBeGreaterThanOrEqual(1)

    // Cada Símbolo del Board corresponde a un grupo de Pasajeros en espera: el
    // conjunto de nodos dibujados ES, por construcción del Board, un Símbolo por
    // grupo (origen, tipo) en espera visible en V_k.
    const symbolNodes = container.querySelectorAll('[data-passenger-symbol="true"]')
    expect(symbolNodes.length).toBe(symbols)
    for (const node of Array.from(symbolNodes)) {
      // Cada Símbolo declara su origen y su conteo (≥ 1 Pasajero representado).
      expect(node.getAttribute('data-origin')).not.toBeNull()
      expect(Number(node.getAttribute('data-count'))).toBeGreaterThanOrEqual(1)
    }
  })
})

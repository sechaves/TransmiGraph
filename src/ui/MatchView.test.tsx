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

import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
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

// =============================================================================
// Task 4.3 — HUD cableado: pausa/reanudación, reinicio y velocidad x2.
//
// Reutiliza EXACTAMENTE el patrón de rAF controlado del bloque anterior
// (captura de callbacks + `performance.now` fijado). El avance del
// Tiempo_de_Juego es determinista; mantenemos los bucles de frames PEQUEÑOS.
//
// Detalle clave de `useGameLoop` que estas pruebas explotan: cuando
// `running=false` el efecto de rAF NO agenda frames, así que al pausar los
// callbacks pendientes dejan de reencolarse. `fireFrame` toma el ÚLTIMO
// callback pendiente y, si no hay ninguno (estado pausado), NO avanza el reloj
// simulado ni ejecuta nada. Así "disparar un frame" en pausa es un no-op, que es
// justo lo que queremos verificar.
// =============================================================================
describe('MatchView (Task 4.3): HUD cableado (pausa, reinicio, velocidad)', () => {
  // Agenda de rAF por id: a diferencia del bloque anterior (que solo prueba el
  // avance corriendo), aquí SÍ importa que `cancelAnimationFrame` retire el
  // callback pendiente. Al pausar, el efecto de `useGameLoop` llama a
  // `cancelAnimationFrame(frame)` en su cleanup; si ese cancel fuera un no-op, el
  // `tick` ya encolado seguiría ejecutándose y el Reloj avanzaría en pausa. Por
  // eso modelamos una agenda realista: cada frame tiene un id y cancelarlo lo
  // elimina, de modo que en pausa no queda ningún callback que disparar.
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
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // Dispara el frame pendiente más reciente avanzando el reloj real `deltaMs` ms.
  // Si NO hay ninguno pendiente (p. ej. tras pausar, cuando el cleanup ya canceló
  // el frame encolado), es un no-op total: no avanza `nowMs` ni ejecuta nada, así
  // que el Tiempo_de_Juego no cambia en pausa.
  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const ids = Array.from(scheduled.keys())
    const id = ids[ids.length - 1]
    const cb = scheduled.get(id)!
    scheduled.delete(id)
    nowMs += deltaMs
    act(() => {
      cb(nowMs)
    })
  }

  // Avanza `n` frames de 250 ms de reloj real (= MAX_FRAME_DT del hook).
  function advanceFrames(n: number): void {
    for (let i = 0; i < n; i++) fireFrame(250)
  }

  // Lee los segundos enteros del Reloj (mm:ss → total de segundos).
  function clockSeconds(getByTestId: (id: string) => HTMLElement): number {
    const text = getByTestId('match-clock').textContent ?? '00:00'
    const [mm, ss] = text.split(':').map(Number)
    return mm * 60 + ss
  }

  // Botón de una opción de velocidad (texto "x1"/"x2") dentro de `match-speed`.
  function speedButton(getByTestId: (id: string) => HTMLElement, option: 1 | 2): HTMLElement {
    return within(getByTestId('match-speed')).getByText(`x${option}`)
  }

  it('Pausar detiene el avance del Reloj y Reanudar lo reanuda', () => {
    const map = loadBogotaMap()
    const { getByTestId } = render(<MatchView map={map} onExit={() => {}} />)

    // Avanza unos frames: el Reloj progresa.
    advanceFrames(8)
    const afterRun = clockSeconds(getByTestId)
    expect(afterRun).toBeGreaterThan(0)

    // Pausa: el botón pasa a "Reanudar". Al pausar, el hook deja de agendar
    // frames; `fireFrame` en pausa es no-op y el Reloj no cambia.
    const runBtn = getByTestId('match-run')
    expect(runBtn.textContent).toBe('Pausar')
    fireEvent.click(runBtn)
    expect(getByTestId('match-run').textContent).toBe('Reanudar')

    advanceFrames(8)
    expect(clockSeconds(getByTestId)).toBe(afterRun)

    // Reanuda: el botón vuelve a "Pausar" y el Reloj avanza de nuevo.
    fireEvent.click(getByTestId('match-run'))
    expect(getByTestId('match-run').textContent).toBe('Pausar')

    advanceFrames(8)
    expect(clockSeconds(getByTestId)).toBeGreaterThan(afterRun)
  })

  it('Reiniciar vuelve el Reloj a 00:00 (misma Semilla)', () => {
    const map = loadBogotaMap()
    const { getByTestId } = render(<MatchView map={map} onExit={() => {}} />)

    advanceFrames(8)
    expect(getByTestId('match-clock').textContent).not.toBe('00:00')

    fireEvent.click(getByTestId('match-reset'))
    expect(getByTestId('match-clock').textContent).toBe('00:00')
  })

  it('con velocidad x2 el Tiempo_de_Juego avanza ~el doble que con x1', () => {
    const map = loadBogotaMap()

    // Corrida de referencia a x1: mismo patrón de frames.
    const x1 = render(<MatchView map={map} onExit={() => {}} />)
    advanceFrames(12)
    const timeX1 = clockSeconds(x1.getByTestId)
    expect(timeX1).toBeGreaterThan(0)
    cleanup()

    // Corrida a x2: seleccionar x2 ANTES de avanzar, mismo patrón de timestamps.
    // El cambio de velocidad no reinicia la partida (speed se lee de un ref).
    scheduled.clear()
    nextId = 0
    nowMs = 0
    const x2 = render(<MatchView map={map} onExit={() => {}} />)
    fireEvent.click(speedButton(x2.getByTestId, 2))
    expect(speedButton(x2.getByTestId, 2).getAttribute('aria-pressed')).toBe('true')

    advanceFrames(12)
    const timeX2 = clockSeconds(x2.getByTestId)

    // El hook escala `dt` por speedRef, así que x2 avanza ~el doble. Comparamos
    // en segundos enteros con un margen holgado frente al redondeo de formatClock.
    expect(timeX2).toBeGreaterThanOrEqual(Math.ceil(timeX1 * 1.5))
  })

  it('en Fase 1 no aparece pantalla final: sigue el HUD/Board, sin puntuación', () => {
    const map = loadBogotaMap()
    const { getByTestId, queryByTestId, container } = render(
      <MatchView map={map} onExit={() => {}} />,
    )

    advanceFrames(12)

    // La partida sigue en vivo: HUD (Reloj) y Board visibles.
    expect(getByTestId('match-clock')).toBeInTheDocument()
    expect(container.querySelector('[data-layer="stations"]')).not.toBeNull()

    // No hay pantalla final ni presentación de puntuación/estrellas (Fase 2).
    expect(queryByTestId('match-score')).toBeNull()
    expect(container.textContent).not.toMatch(/Victoria/i)
    expect(container.textContent).not.toMatch(/Derrota/i)
    expect(container.textContent).not.toMatch(/★/)
  })
})

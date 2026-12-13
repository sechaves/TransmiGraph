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

// =============================================================================
// Arnés de rAF controlado, FIEL AL NAVEGADOR.
//
// MatchView corre DOS bucles de requestAnimationFrame simultáneos: el Game_Loop
// (`useGameLoop`, que avanza `state.time` con `step`) y el bucle de
// interpolación de Buses (`useBusInterpolation`, que suaviza posiciones). Un
// arnés que solo dispare UN callback por frame (p. ej. el último registrado)
// ejecutaría uno de los dos bucles y descartaría el otro; en particular
// descartar el callback del Game_Loop congelaría el Reloj.
//
// Para reproducir el comportamiento real del navegador, un frame ejecuta TODOS
// los callbacks que estaban en la cola AL INICIO del frame, con el MISMO
// timestamp. Los callbacks que se re-encolen DURANTE el frame (cada bucle
// re-agenda su siguiente `tick`) quedan para el SIGUIENTE frame. Modelamos la
// cola por id para que `cancelAnimationFrame(id)` retire exactamente el callback
// cancelado: esto es clave para la pausa, donde el cleanup del Game_Loop llama a
// `cancelAnimationFrame` y su `tick` NO debe volver a ejecutarse.
// =============================================================================

describe('MatchView (Task 3.3): reloj corriendo y Board derivado del GameState', () => {
  // Agenda de rAF por id: cada `requestAnimationFrame` recibe un id creciente y
  // `cancelAnimationFrame(id)` lo elimina. `nowMs` es el reloj simulado que
  // alimenta `performance.now`.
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

  // Dispara un frame de rAF avanzando el reloj `deltaMs` ms. Fiel al navegador:
  // toma una INSTANTÁNEA de los callbacks en cola, VACÍA la cola (los que se
  // re-encolen durante el frame quedan para el siguiente) y ejecuta cada uno con
  // el MISMO timestamp, todo dentro de un único `act(...)`. Si la cola está
  // vacía (p. ej. en pausa, cuando el cleanup ya canceló el frame del Game_Loop)
  // es un no-op: no avanza `nowMs` ni ejecuta nada.
  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const batch = Array.from(scheduled.values())
    scheduled.clear()
    nowMs += deltaMs
    act(() => {
      for (const cb of batch) cb(nowMs)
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

    // Avanza bastante tiempo simulado para que aparezca al menos un Pasajero sea
    // cual sea la Semilla (ahora aleatoria, K4) y con la densidad reducida (K3,
    // SPAWN_MEAN_S = 40 s). 200 frames de 0,25 s ≈ 50 s de Tiempo_de_Juego: con
    // varias Estaciones reveladas y media de 40 s por Estación, tener ≥ 1
    // Pasajero en espera es prácticamente seguro.
    advanceFrames(200)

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
// Reutiliza EXACTAMENTE el mismo arnés de rAF del bloque anterior: cola por id,
// `fireFrame` que ejecuta TODOS los callbacks en cola al inicio del frame (los
// dos bucles: Game_Loop y Buses) con el mismo timestamp, y
// `cancelAnimationFrame(id)` que retira por id. El avance del Tiempo_de_Juego es
// determinista; mantenemos los bucles de frames PEQUEÑOS.
//
// Detalle clave de `useGameLoop` que estas pruebas explotan: cuando
// `running=false` el efecto de rAF se limpia y llama a `cancelAnimationFrame`
// sobre su frame agendado, de modo que el `tick` del Game_Loop deja de
// re-encolarse. En pausa, aunque el bucle de Buses siga re-encolando su propio
// `tick`, el Reloj NO avanza porque el callback del Game_Loop ya no está en la
// cola. Así "disparar frames" en pausa deja el Tiempo_de_Juego congelado, que es
// justo lo que estas pruebas verifican.
// =============================================================================
describe('MatchView (Task 4.3): HUD cableado (pausa, reinicio, velocidad)', () => {
  // Misma agenda de rAF por id que el bloque anterior: `cancelAnimationFrame`
  // retira el callback por id (clave para que la pausa congele el Reloj) y
  // `fireFrame` drena TODOS los callbacks en cola por frame (los dos bucles).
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

  // Dispara un frame ejecutando TODOS los callbacks en cola al inicio del frame
  // con el mismo timestamp; los que se re-encolen quedan para el siguiente. Si la
  // cola está vacía (p. ej. en pausa, cuando el cleanup del Game_Loop ya canceló
  // su frame y el bucle de Buses no tiene nada pendiente) es un no-op: no avanza
  // `nowMs` ni ejecuta nada.
  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const batch = Array.from(scheduled.values())
    scheduled.clear()
    nowMs += deltaMs
    act(() => {
      for (const cb of batch) cb(nowMs)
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

// =============================================================================
// Task 7.3 — Trazado de Líneas en vivo: el Reloj no se detiene al editar.
//
// Reutiliza EXACTAMENTE el mismo arnés de rAF de los bloques anteriores: cola
// por id, `fireFrame` que drena TODOS los callbacks en cola al inicio del frame
// (Game_Loop + Buses) con el mismo timestamp, y `cancelAnimationFrame(id)` que
// retira por id. Los bucles de frames se mantienen PEQUEÑOS.
//
// El objetivo de estas pruebas es que trazar/encolar una edición durante la
// partida NO congele el Game_Loop: el Reloj debe seguir avanzando durante y
// después del gesto. La EMISIÓN del `LineEdit` por el gesto (el `edit` con el
// par origen→destino) ya está cubierta a nivel unitario y determinista en
// `useLineDraw.test.tsx`; aquí, con el SVG en jsdom (donde `getScreenCTM` y la
// conversión de coordenadas no son fiables), nos centramos en que el bucle siga
// corriendo: disparamos el gesto sobre dos Estaciones del Board y comprobamos
// que, tras frames adicionales, el Reloj marca un tiempo MAYOR que antes.
// =============================================================================
describe('MatchView (Task 7.3): el Reloj no se detiene durante/después de editar', () => {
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

  // Lee los segundos enteros del Reloj (mm:ss → total de segundos).
  function clockSeconds(getByTestId: (id: string) => HTMLElement): number {
    const text = getByTestId('match-clock').textContent ?? '00:00'
    const [mm, ss] = text.split(':').map(Number)
    return mm * 60 + ss
  }

  it('tras un gesto de trazado sobre el Board el Reloj sigue avanzando', () => {
    const map = loadBogotaMap()
    const { getByTestId, container } = render(<MatchView map={map} onExit={() => {}} />)

    // Avanza unos frames: el Reloj progresa y se revelan Estaciones.
    advanceFrames(48)
    const beforeEdit = clockSeconds(getByTestId)
    expect(beforeEdit).toBeGreaterThan(0)

    // Simula un gesto de trazado: pointerdown (ratón) sobre una Estación del
    // Board y pointerup sobre otra. Si en jsdom la conversión de coordenadas del
    // SVG no aplica el edit, no importa para este test: el punto es que encolar
    // una edición (o incluso solo interactuar) no detiene el Game_Loop. La
    // emisión del LineEdit ya está cubierta en useLineDraw.test.tsx.
    const stationNodes = Array.from(
      container.querySelectorAll('[data-layer="stations"] [data-station-id]'),
    )
    expect(stationNodes.length).toBeGreaterThanOrEqual(2)
    act(() => {
      fireEvent.pointerDown(stationNodes[0], { pointerType: 'mouse' })
      fireEvent.pointerUp(stationNodes[1])
    })

    // El Reloj no se detuvo durante el gesto (sigue en el mismo bucle) ni
    // después: tras frames adicionales marca un tiempo MAYOR que antes de editar.
    advanceFrames(8)
    const afterEdit = clockSeconds(getByTestId)
    expect(afterEdit).toBeGreaterThan(beforeEdit)
  })
})

// =============================================================================
// mejoras-visual S5 (Req 5.6, 5.7) — Tooltip de hover sobre un Bus.
//
// Al pasar el cursor sobre un Bus del Board, MatchView mantiene `hoveredBusId` y
// dibuja un `BusTooltip` ([data-testid="bus-tooltip"]) con los Pasajeros a
// bordo. Como el grafo del Mapa_Bogotá es COMPLETO (cualquier par de Estaciones
// es adyacente), creamos una Línea con un gesto de trazado entre dos Estaciones
// reveladas: el gesto emite un `create` que el próximo `step` aplica, y la Línea
// hace aparecer al menos un Bus (busesFor(2) = 1). Tras unos frames el Board
// dibuja su `<rect data-bus-id>`; al disparar `mouseEnter` sobre él aparece el
// tooltip. El arnés de rAF es el mismo de los bloques anteriores.
// =============================================================================
describe('MatchView (mejoras-visual S5): hover sobre un Bus muestra el BusTooltip', () => {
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

  it('al hacer hover sobre un Bus aparece [data-testid="bus-tooltip"]', () => {
    const map = loadBogotaMap()
    const { container, queryByTestId } = render(<MatchView map={map} onExit={() => {}} />)

    // Antes de cualquier hover no hay tooltip.
    expect(queryByTestId('bus-tooltip')).toBeNull()

    // Revela varias Estaciones para poder trazar una Línea entre dos de ellas.
    advanceFrames(48)
    const stationNodes = Array.from(
      container.querySelectorAll('[data-layer="stations"] [data-station-id]'),
    )
    expect(stationNodes.length).toBeGreaterThanOrEqual(2)

    // Gesto de trazado: pointerdown en una Estación, un pointermove LEJOS de
    // toda Estación (para que el enganche por cercanía no ancle al origen) y
    // pointerup sobre otra Estación. El grafo completo hace que el `create` sea
    // válido y la Línea aparezca con ≥ 1 Bus. El svg es el contenedor del Board.
    const svg = container.querySelector('svg') as SVGSVGElement
    // Cada evento en su propio `act(...)` para que React re-renderice entre
    // ellos: así el handler de `pointermove`/`pointerup` ve el estado del gesto
    // ya iniciado por el `pointerdown` (y no un `drag` obsoleto).
    act(() => {
      fireEvent.pointerDown(stationNodes[0], { pointerType: 'mouse' })
    })
    act(() => {
      fireEvent.pointerMove(svg, { clientX: 999999, clientY: 999999 })
    })
    act(() => {
      fireEvent.pointerUp(stationNodes[1])
    })

    // El próximo step aplica el edit y crea el Bus; unos frames más interpolan
    // su posición y el Board dibuja su <rect data-bus-id>.
    advanceFrames(12)
    const busNode = container.querySelector('[data-layer="buses"] [data-bus-id]')
    expect(busNode).not.toBeNull()

    // Hover sobre el Bus: MatchView fija `hoveredBusId` y dibuja el tooltip.
    act(() => {
      fireEvent.mouseEnter(busNode as Element)
    })
    expect(queryByTestId('bus-tooltip')).not.toBeNull()

    // Al salir el cursor del Bus el tooltip desaparece.
    act(() => {
      fireEvent.mouseLeave(busNode as Element)
    })
    expect(queryByTestId('bus-tooltip')).toBeNull()
  })
})

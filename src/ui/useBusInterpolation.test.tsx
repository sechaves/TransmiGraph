// ui/useBusInterpolation.test.tsx — Pruebas RTL del hook useBusInterpolation
// con rAF CONTROLADO (Task 5.3 de transmigraph-partida).
//
// Feature: transmigraph-partida. Requisitos cubiertos: 5.1, 5.3, 5.4.
//
// `useBusInterpolation` (ver `./useBusInterpolation.ts`) convierte los `SimBus`
// del Core (`state.buses`) a `BusView[]` con posición de pantalla SUAVIZADA
// frame a frame: cada Bus arranca en su objetivo y luego se acerca a ella con
// `lerpPoint(prev, target, SMOOTH=0.3)` en cada frame de su PROPIO bucle de
// `requestAnimationFrame`. El hook NO contiene lógica de juego ni muta el
// `GameState`: por eso lo probamos DIRECTAMENTE con entradas controladas, sin
// montar MatchView ni depender del Core-sim (que arrancaría sin Líneas y
// tardaría en generar Buses). Así las pruebas son simples y deterministas.
//
// Arnés de rAF fiel al navegador, IDÉNTICO en patrón al de `MatchView.test.tsx`:
// cola por id (`requestAnimationFrame` devuelve un id creciente),
// `cancelAnimationFrame(id)` retira por id (clave para el cleanup del efecto), y
// `fireFrame` toma una instantánea de los callbacks en cola al INICIO del frame,
// VACÍA la cola y los ejecuta a todos con el MISMO timestamp dentro de `act(...)`;
// los que se re-encolen DURANTE el frame (el `tick` re-agenda su siguiente
// frame) quedan para el SIGUIENTE. Mantenemos los bucles de frames PEQUEÑOS.

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { SimBus } from '../core/sim/step'
import bogotaMap from '../data/bogota.json'
import { useBusInterpolation } from './useBusInterpolation'

// Mismo factor de suavizado que el hook (`SMOOTH = 0.3`): un Bus ya existente se
// acerca ~30 % hacia su objetivo en cada frame.
const SMOOTH = 0.3

// Carga única del Mapa_Bogotá, igual que MatchView.test.tsx (toma `.map` si `.ok`).
function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Bogotá no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

// Dos ids de Estación que EXISTEN en el mapa (los dos primeros declarados).
function firstTwoStationIds(map: GameMap): [number, number] {
  const ids = Array.from(map.stations.keys())
  if (ids.length < 2) throw new Error('El mapa necesita al menos 2 Estaciones.')
  return [ids[0], ids[1]]
}

// Construye un `SimBus` COMPLETO y válido para `busScreenPosition` (solo usa
// `from/to/progress`); el resto del tipo se rellena con valores válidos:
// `status: 'active'` (un BusStatus real, ver `src/core/sim/step.ts`),
// `direction: 1`, `onboard: []`, `index: 0`.
function makeBus(
  id: number,
  line: number,
  from: number,
  to: number,
  progress: number,
): SimBus {
  return {
    id,
    index: 0,
    line,
    status: 'active',
    from,
    to,
    progress,
    direction: 1,
    onboard: [],
  }
}

// Distancia euclídea entre dos puntos.
function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by)
}

describe('useBusInterpolation (Task 5.3): Buses interpolados con rAF controlado', () => {
  // Agenda de rAF por id (mismo patrón que MatchView.test.tsx): cada
  // `requestAnimationFrame` recibe un id creciente y `cancelAnimationFrame(id)`
  // lo elimina (para el cleanup del efecto al desmontar/re-suscribir).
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
  // cola está vacía es un no-op.
  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const batch = Array.from(scheduled.values())
    scheduled.clear()
    nowMs += deltaMs
    act(() => {
      for (const cb of batch) cb(nowMs)
    })
  }

  // -------------------------------------------------------------------------
  // 1. CONTEO: un BusView por Bus de posición válida; se omiten los inválidos.
  // -------------------------------------------------------------------------
  it('devuelve un BusView por cada Bus con posición válida y OMITE los de Estación inexistente', () => {
    const map = loadBogotaMap()
    const [from, to] = firstTwoStationIds(map)

    // Id de Estación que NO existe en el mapa (todas las keys son ids reales).
    const missing = Math.max(...Array.from(map.stations.keys())) + 1000
    expect(map.stations.has(missing)).toBe(false)

    const lines: Line[] = [{ id: 1, color: '#e4032e', stations: [from, to], closed: false }]

    // N = 2 Buses válidos + 1 Bus con una Estación inexistente (debe omitirse).
    const buses: SimBus[] = [
      makeBus(10, 1, from, to, 0),
      makeBus(11, 1, from, to, 0),
      makeBus(12, 1, missing, to, 0), // `from` inexistente → busScreenPosition = null
    ]

    const { result } = renderHook(() => useBusInterpolation(buses, map, lines))

    // Antes del primer frame el hook aún no ha publicado nada.
    expect(result.current).toHaveLength(0)

    fireFrame(16)

    // Solo los 2 Buses válidos aparecen; el de Estación inexistente se omite.
    expect(result.current).toHaveLength(2)
    const ids = result.current.map((v) => v.id).sort((a, b) => a - b)
    expect(ids).toEqual([10, 11])
  })

  // -------------------------------------------------------------------------
  // 2. CONTINUIDAD / AVANCE: la posición dibujada avanza HACIA la objetivo sin
  //    saltos (cada frame cubre ~SMOOTH de la distancia restante, nunca la
  //    alcanza de golpe salvo que ya estuviera encima).
  // -------------------------------------------------------------------------
  it('un Bus nuevo arranca en su objetivo y luego avanza MONÓTONAMENTE hacia la nueva objetivo sin saltos', () => {
    const map = loadBogotaMap()
    const [from, to] = firstTwoStationIds(map)
    const lines: Line[] = [{ id: 1, color: '#e4032e', stations: [from, to], closed: false }]

    const a = map.stations.get(from)!
    const b = map.stations.get(to)!
    const weight = map.weight(from, to)

    // Objetivo en progress=0 → centro de `from`.
    const target0 = { x: a.x, y: a.y }

    const busesAt = (progress: number): SimBus[] => [makeBus(10, 1, from, to, progress)]

    const { result, rerender } = renderHook(
      ({ buses }: { buses: SimBus[] }) => useBusInterpolation(buses, map, lines),
      { initialProps: { buses: busesAt(0) } },
    )

    // Un frame: el Bus NUEVO arranca EN la objetivo (centro de `from`).
    fireFrame(16)
    expect(result.current).toHaveLength(1)
    const start = result.current[0]
    expect(start.x).toBeCloseTo(target0.x, 6)
    expect(start.y).toBeCloseTo(target0.y, 6)

    // El Core "avanza" el Bus: nueva objetivo a progress = weight/2 (mitad de la
    // Avenida), un punto claramente distinto del de arranque.
    const progress = weight / 2
    const fraction = progress / weight // = 0,5 (saturado a [0,1] por el hook)
    const target1 = {
      x: a.x + (b.x - a.x) * fraction,
      y: a.y + (b.y - a.y) * fraction,
    }
    // La nueva objetivo debe estar lejos del arranque, si no la prueba es trivial.
    expect(dist(start.x, start.y, target1.x, target1.y)).toBeGreaterThan(1)

    // Re-render con nuevas props (simula que el Core avanzó el Bus). El efecto de
    // sincronización actualiza el `ref` de buses ANTES de disparar el frame.
    rerender({ buses: busesAt(progress) })

    // Disparamos varios frames y verificamos, frame a frame:
    //  - la distancia a la objetivo DECRECE estrictamente (avance monótono),
    //  - sin saltos: la posición queda ENTRE la previa y la objetivo (nunca
    //    sobrepasa ni la alcanza de golpe), y el paso cubre ~SMOOTH de lo restante.
    let prev = { x: start.x, y: start.y }
    let prevDistToTarget = dist(prev.x, prev.y, target1.x, target1.y)

    for (let i = 0; i < 6; i++) {
      fireFrame(16)
      expect(result.current).toHaveLength(1)
      const cur = result.current[0]

      const curDistToTarget = dist(cur.x, cur.y, target1.x, target1.y)
      // Avance monótono hacia la objetivo: cada frame acerca.
      expect(curDistToTarget).toBeLessThan(prevDistToTarget)

      // Sin saltos: la posición avanzó, pero NO alcanzó la objetivo de golpe
      // (todavía queda distancia; SMOOTH=0,3 < 1).
      const stepDist = dist(prev.x, prev.y, cur.x, cur.y)
      expect(stepDist).toBeGreaterThan(0)
      expect(curDistToTarget).toBeGreaterThan(0)

      // El punto cae ENTRE el previo y la objetivo: la suma de los dos tramos
      // iguala (salvo tolerancia) la distancia previa→objetivo ⇒ colineal y
      // dentro del segmento, no un salto brusco fuera de la recta.
      expect(stepDist + curDistToTarget).toBeCloseTo(prevDistToTarget, 6)

      // El paso cubre ~SMOOTH de la distancia que quedaba (interpolación lerp).
      expect(stepDist).toBeCloseTo(prevDistToTarget * SMOOTH, 6)

      prev = { x: cur.x, y: cur.y }
      prevDistToTarget = curDistToTarget
    }
  })

  // -------------------------------------------------------------------------
  // 3. COLOR / lineId: cada BusView lleva el id de su Línea y el color de ella.
  // -------------------------------------------------------------------------
  it('cada BusView expone lineId === bus.line y el color de su Línea', () => {
    const map = loadBogotaMap()
    const [from, to] = firstTwoStationIds(map)

    const lines: Line[] = [
      { id: 1, color: '#e4032e', stations: [from, to], closed: false },
      { id: 2, color: '#0067b1', stations: [from, to], closed: false },
    ]

    const buses: SimBus[] = [
      makeBus(10, 1, from, to, 0),
      makeBus(11, 2, from, to, 0),
    ]

    const { result } = renderHook(() => useBusInterpolation(buses, map, lines))
    fireFrame(16)

    expect(result.current).toHaveLength(2)
    const byId = new Map(result.current.map((v) => [v.id, v]))

    const v10 = byId.get(10)!
    expect(v10.lineId).toBe(1)
    expect(v10.color).toBe('#e4032e')

    const v11 = byId.get(11)!
    expect(v11.lineId).toBe(2)
    expect(v11.color).toBe('#0067b1')
  })
})

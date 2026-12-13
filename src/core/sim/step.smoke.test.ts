// Pruebas de humo del motor de simulación (Task 11.2): abordaje según la Ruta
// en H, entrega con incremento de Entregados, Transbordo, y retirada de una
// Línea borrada con su plazo (Req 16.29). NO son las pruebas de propiedad de
// 11.3/11.4/11.5; sirven de sanidad de la implementación de este subpaso.

import { describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../map'
import type { Line } from '../expanded'
import { createGame, queueEdit, step, busesFor, BUS_SPEED, type GameState } from './step'

// Mapa en línea recta 0-1-2-3-4 con Pesos conocidos. Estación 4 es 'square'
// (destino), el resto 'circle'. Etapa 1 con 3 Estaciones y 2 Tipos.
function lineMap(): GameMap {
  const result = loadMap({
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 5, y: 0, type: 'circle', stage: 1 },
      { id: 2, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 3, x: 15, y: 0, type: 'circle', stage: 2 },
      { id: 4, x: 20, y: 0, type: 'triangle', stage: 2 },
    ],
    edges: [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
      { u: 2, v: 3 },
      { u: 3, v: 4 },
    ],
  })
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message)
  return result.map
}

// Avanza `seconds` s en pasos de `dt` (determinista).
function run(state: GameState, seconds: number, dt = 0.1): GameState {
  let s = state
  const steps = Math.round(seconds / dt)
  for (let i = 0; i < steps; i++) s = step(s, dt)
  return s
}

describe('step — abordaje, entrega y permanencia (Req 16.33-16.39)', () => {
  it('un Pasajero sube a un Bus de la Línea correcta y es entregado en su Tipo', () => {
    const map = lineMap()
    // Línea que cubre 0..4 (todas); 1 Bus (n=5 -> 2 Buses, el 1.º sale de 0).
    const line: Line = { id: 0, color: '#000', stations: [0, 1, 2, 3, 4], closed: false }
    let state = createGame(1, map, [line])

    // Inyecta un Pasajero esperando en 0 con destino 'square' (Estación 2).
    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'square',
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    }

    // El abordaje ocurre cuando un Bus LLEGA a la Estación 0 (Req 16.38): el Bus
    // que arranca en 0 ya partió en t=0, así que el Pasajero sube cuando el 2.º
    // Bus vuelve a 0 (~t=20) y es entregado al llegar a la Estación 2 (~t=30).
    const after = run(state, 40)
    const p = after.passengers.find((x) => x.id === 999)
    expect(p?.status).toBe('delivered')
    expect(after.delivered).toBeGreaterThanOrEqual(1)
  })

  it('busesFor coincide con 1 + floor(n/5)', () => {
    expect(busesFor(4)).toBe(1)
    expect(busesFor(5)).toBe(2)
    expect(busesFor(12)).toBe(3)
  })
})

describe('step — pureza (Req 16.1)', () => {
  it('no muta el estado recibido', () => {
    const map = lineMap()
    const line: Line = { id: 0, color: '#000', stations: [0, 1, 2], closed: false }
    const state = createGame(1, map, [line])
    const snapshotTime = state.time
    const snapshotBuses = state.buses.length
    const next = step(state, 0.1)
    expect(state.time).toBe(snapshotTime)
    expect(state.buses.length).toBe(snapshotBuses)
    expect(next).not.toBe(state)
    expect(next.time).toBeGreaterThan(snapshotTime)
  })
})

describe('step — borrado de Línea en partida y plazo de retirada (Req 16.27-16.29)', () => {
  it('tras borrar una Línea, sus Buses desaparecen a más tardar en t + W', () => {
    const map = lineMap()
    // Línea 0-1-2-3-4; W = mayor Peso de sus Avenidas.
    const line: Line = { id: 0, color: '#000', stations: [0, 1, 2, 3, 4], closed: false }
    let state = createGame(1, map, [line])
    // Deja correr un poco para que los Buses estén en tránsito.
    state = run(state, 2)
    expect(state.buses.length).toBeGreaterThan(0)

    // W = mayor Peso de las Avenidas de la Línea (cada Avenida mide 5).
    const W = 5

    // Borra la Línea: pasa a retiring y sus Buses a 'retiring'. El paso de
    // observación se escala con la velocidad: a BUS_SPEED = 100 el Bus llega a
    // su Estación_de_Descenso en W/BUS_SPEED = 0.05 s y la Línea se depuraría de
    // `retiring` en el mismo subpaso; un dt < W/BUS_SPEED deja ver el estado
    // 'retiring' antes de que el Bus complete la retirada.
    state = queueEdit(state, { type: 'delete', line: 0 })
    state = step(state, W / (BUS_SPEED * 4))
    expect(state.retiring).toContain(0)
    const after = run(state, W + 1)
    const busesOfDeleted = after.buses.filter((b) => b.line === 0)
    expect(busesOfDeleted).toHaveLength(0)
    // La Línea_en_Retirada sin Buses liberó su cupo (Req 16.28).
    expect(after.retiring).not.toContain(0)
    // Ningún Pasajero quedó a bordo de un Bus inexistente (Property 22).
    const busIds = new Set(after.buses.map((b) => b.id))
    for (const p of after.passengers) {
      if (p.status === 'onboard') expect(busIds.has(p.bus as number)).toBe(true)
    }
  })
})

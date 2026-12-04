// ui/HUD.test.tsx — Prueba RTL del HUD del Modo_Partida (Task 13.1/13.4).
//
// Verifica lo que el HUD DEBE mostrar en partida (Req 18.1, 18.9) y lo que DEBE
// ocultar (Req 18.2):
//   - el reloj de Tiempo_de_Juego aparece y se formatea mm:ss;
//   - las líneas restantes reflejan `MAX_LINES - (lines.length + retiring.length)`
//     (las Líneas_en_Retirada cuentan como usadas);
//   - se muestra el máximo ω de los Pasajeros que esperan;
//   - los Avisos de `lastNotices` se muestran en el área role="status";
//   - NO aparecen S*, S_H, r ni Estrellas (ni sus atributos data-*).
//
// Se construye el `GameState` partiendo de `createGame` (sobre el Mapa_Prueba)
// y se ajusta a mano lo necesario para tener un estado determinista con
// esperas, líneas en retirada y avisos, sin depender de la temporización real.

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { createGame, type GameState, type SimPassenger } from '../core/sim/step'
import type { Line } from '../core/expanded'
import type { Notice } from '../core/lines'
import { HUD } from './HUD'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) {
    throw new Error(`El Mapa_Prueba no cargó: ${result.error.message}`)
  }
  return result.map
}

// Un par de Estaciones del Mapa_Prueba para una Línea de prueba. Grafo
// completo: cualquier par de estaciones distintas está conectado.
function firstAvenueStations(map: GameMap): [number, number] {
  const ids = [...map.stations.keys()]
  return [ids[0], ids[1]]
}

function makeLine(id: number, stations: number[]): Line {
  return { id, color: '#123456', stations, closed: false }
}

function makeWaitingPassenger(
  id: number,
  origin: number,
  omega: number,
): SimPassenger {
  return {
    id,
    origin,
    type: 'circle',
    appearsAt: 0,
    status: 'waiting',
    at: origin,
    bus: null,
    omega,
    route: null,
  }
}

// Construye un GameState determinista a partir de createGame y lo ajusta para
// la prueba: una Línea activa, una Línea en retirada, tres pasajeros esperando
// con ω conocidos y un par de avisos.
function buildState(map: GameMap): GameState {
  const [u, v] = firstAvenueStations(map)
  const base = createGame(777, map, [])

  const notices: Notice[] = [
    { code: 'DELETE_DEFERRED', message: 'La línea se eliminará pronto.' },
    { code: 'BUS_ON_SEGMENT', message: 'Hay un bus en ese tramo.' },
  ]

  return {
    ...base,
    time: 95, // 01:35
    lines: [makeLine(0, [u, v])],
    retiring: [1, 2], // dos Líneas_en_Retirada: cuentan como usadas
    buses: [],
    passengers: [
      makeWaitingPassenger(10, u, 12.5),
      makeWaitingPassenger(11, v, 47.2), // el máximo
      makeWaitingPassenger(12, u, 3.0),
    ],
    pending: [],
    lastNotices: notices,
  }
}

describe('HUD (Req 18.1, 18.9): muestra reloj, líneas, esperas y avisos', () => {
  const map = loadTestMap()

  it('muestra el reloj de Tiempo_de_Juego formateado mm:ss', () => {
    render(<HUD state={buildState(map)} />)
    const clock = screen.getByText('01:35')
    expect(clock).toHaveAttribute('data-clock')
  })

  it('las líneas restantes cuentan las Líneas_en_Retirada como usadas', () => {
    const { container } = render(<HUD state={buildState(map)} />)
    // 1 activa + 2 en retirada = 3 usadas; 12 - 3 = 9 disponibles.
    const remaining = container.querySelector('[data-lines-remaining]')
    expect(remaining?.textContent).toBe('9')
  })

  it('muestra el máximo ω de los pasajeros que esperan', () => {
    const { container } = render(<HUD state={buildState(map)} />)
    const maxOmega = container.querySelector('[data-max-omega]')
    // El mayor ω entre 12.5, 47.2 y 3.0 es 47.2.
    expect(maxOmega?.textContent).toContain('47.2')
    // Se marca como peligro al superar WAIT_LIMIT - 10 = 50? 47.2 < 50 → no.
    expect(maxOmega?.getAttribute('data-omega-danger')).toBe('false')
  })

  it('resalta la espera máxima cuando se acerca al límite de derrota', () => {
    const state = buildState(map)
    const danger: GameState = {
      ...state,
      passengers: [makeWaitingPassenger(20, state.passengers[0].origin, 58.0)],
    }
    const { container } = render(<HUD state={danger} />)
    const maxOmega = container.querySelector('[data-max-omega]')
    expect(maxOmega?.getAttribute('data-omega-danger')).toBe('true')
  })

  it('muestra los avisos de lastNotices en el área role="status"', () => {
    render(<HUD state={buildState(map)} />)
    const status = screen.getByRole('status')
    expect(within(status).getByText('La línea se eliminará pronto.')).toBeInTheDocument()
    expect(within(status).getByText('Hay un bus en ese tramo.')).toBeInTheDocument()
  })

  it('sin pasajeros esperando, el máximo ω es 0 y lo indica', () => {
    const state = buildState(map)
    const empty: GameState = { ...state, passengers: [] }
    const { container } = render(<HUD state={empty} />)
    const maxOmega = container.querySelector('[data-max-omega]')
    expect(maxOmega?.textContent).toContain('0.0')
    expect(container.querySelector('[data-no-waits]')).not.toBeNull()
  })

  // Robustez (Task 13.4): la lista individual de esperas acompaña al máximo ω.
  // El HUD muestra una entrada por Pasajero que espera, y resalta como peligro
  // exactamente las que alcanzan DANGER_OMEGA = WAIT_LIMIT - 10 = 50 s.
  it('lista una entrada por pasajero que espera y resalta solo las peligrosas', () => {
    const state = buildState(map)
    const origin = state.passengers[0].origin
    const mixed: GameState = {
      ...state,
      passengers: [
        makeWaitingPassenger(30, origin, 55.0), // peligro: 55 ≥ 50
        makeWaitingPassenger(31, origin, 20.0), // seguro
      ],
    }
    const { container } = render(<HUD state={mixed} />)
    const list = container.querySelector('[data-wait-list]')
    expect(list).not.toBeNull()
    expect(container.querySelectorAll('[data-wait-passenger]').length).toBe(2)

    const danger = container.querySelector('[data-wait-passenger="30"]')
    const safe = container.querySelector('[data-wait-passenger="31"]')
    expect(danger?.getAttribute('data-omega-danger')).toBe('true')
    expect(safe?.getAttribute('data-omega-danger')).toBe('false')
  })
})

// Robustez (Task 13.4, Req 18.1): el caso límite de "no quedan líneas". Con las
// 12 Líneas ocupadas (contando las Líneas_en_Retirada) el HUD muestra 0
// disponibles, nunca un negativo, y refleja cuántas están en retirada.
describe('HUD (Req 18.1): límite de líneas y texto de retirada', () => {
  const map = loadTestMap()

  it('con las 12 líneas ocupadas muestra 0 disponibles (sin negativos)', () => {
    const state = buildState(map)
    const full: GameState = {
      ...state,
      lines: [makeLine(0, firstAvenueStations(map))],
      // 11 en retirada + 1 activa = 12 usadas → 0 disponibles.
      retiring: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    }
    const { container } = render(<HUD state={full} />)
    const remaining = container.querySelector('[data-lines-remaining]')
    expect(remaining?.textContent).toBe('0')

    // El desglose de uso indica cuántas están en retirada.
    const used = container.querySelector('[data-lines-used]')
    expect(used?.textContent).toContain('12 en uso')
    expect(used?.textContent).toContain('11 en retirada')
  })

  it('sin líneas en retirada no menciona "en retirada"', () => {
    const state = buildState(map)
    const noRetiring: GameState = {
      ...state,
      lines: [makeLine(0, firstAvenueStations(map))],
      retiring: [],
    }
    const { container } = render(<HUD state={noRetiring} />)
    const used = container.querySelector('[data-lines-used]')
    expect(used?.textContent).toContain('1 en uso')
    expect(used?.textContent).not.toContain('en retirada')
  })
})

describe('HUD (Req 18.2): oculta la puntuación durante la partida', () => {
  const map = loadTestMap()

  it('no renderiza S*, S_H, r ni Estrellas (ni sus atributos data-*)', () => {
    const { container } = render(<HUD state={buildState(map)} />)

    // Ninguno de los atributos data-* de la puntuación (usados por el
    // Line_Editor en Modo_Evaluación) aparece en el HUD.
    expect(container.querySelector('[data-stars]')).toBeNull()
    expect(container.querySelector('[data-stars-display]')).toBeNull()
    expect(container.querySelector('[data-sstar]')).toBeNull()
    expect(container.querySelector('[data-sh]')).toBeNull()
    expect(container.querySelector('[data-r]')).toBeNull()
    expect(container.querySelector('[data-eval-result]')).toBeNull()

    // Ni el texto de la puntuación.
    const text = container.textContent ?? ''
    expect(text).not.toContain('S*')
    expect(text).not.toContain('S_H')
    expect(text.toLowerCase()).not.toContain('estrella')
    expect(text).not.toContain('★')
  })
})

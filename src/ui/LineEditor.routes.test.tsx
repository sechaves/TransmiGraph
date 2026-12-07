// ui/LineEditor.routes.test.tsx — Prueba de ejemplo: selección de grupo y rutas
// (Task 5.6, Req 5.3, 5.4, 5.6, 5.7).
//
// Verifica el flujo de visualización de rutas tras evaluar:
//   - Al seleccionar un GRUPO de Pasajeros (origen, Tipo) con una red que lo
//     conecta, el Board dibuja su Ruta_Óptima (capa `optimal`) y su Ruta_Jugador
//     (capa `player-route`), de forma distinguible (Req 5.4, 5.5).
//   - Cuando el grupo seleccionado NO tiene Ruta_Jugador (origen fuera de toda
//     Línea → `playerPathToType` null), se muestra el aviso de ausencia de ruta
//     y la capa `player-route` queda vacía (Req 5.7).
//   - El panel de puntuación (S*, S_H, r, estrellas) permanece intacto (Req 5.6).
//
// Para evitar flakiness no dependemos de "qué grupo sale primero": calculamos
// los Pasajeros con el MISMO core y la MISMA Semilla/Etapa que el componente, y
// elegimos un grupo reachable (origen en la Línea trazada, de un Tipo distinto
// que también está en la Línea) y uno unreachable (origen fuera de toda Línea).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type ShapeType } from '../core/map'
import { buildSchedule, generatePassengers, type Passenger } from '../core/passengers'
import testMap from '../data/test-map.json'
import { DEFAULT_EVALUATION_SEED, LineEditor } from './LineEditor'

afterEach(cleanup)

const TIMEOUT = 15_000

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`Mapa_Prueba inválido: ${result.error.message}`)
  return result.map
}

// Pasajeros que el componente generará para la Etapa m con la Semilla fija.
function passengersForDefaultStage(map: GameMap): Passenger[] {
  const schedule = buildSchedule(map, map.stageCount)
  return generatePassengers(DEFAULT_EVALUATION_SEED, map, schedule)
}

function clickStation(id: number): void {
  fireEvent.click(screen.getByLabelText(new RegExp(`^Estación ${id} `)))
}

// Traza (Modo_Clic) una Línea por la secuencia de estaciones indicada.
function traceLine(stations: readonly number[]): void {
  for (const id of stations) clickStation(id)
  fireEvent.click(screen.getByText('Crear línea'))
}

// Selecciona el chip del grupo (origin, type).
function selectGroup(origin: number, type: ShapeType): void {
  const chip = document.querySelector(
    `[data-group-item][data-group-origin="${origin}"][data-group-type="${type}"]`,
  )
  if (chip === null) throw new Error(`No existe el chip del grupo (${origin}, ${type})`)
  fireEvent.click(chip)
}

describe('LineEditor · selección de grupo y rutas (Task 5.6)', () => {
  it(
    'dibuja la Ruta_Óptima y la Ruta_Jugador distinguibles de un grupo conectado',
    () => {
      const map = loadTestMap()
      const { container } = render(<LineEditor map={map} />)

      // Línea que recorre TODAS las estaciones de V_m: así cualquier origen con
      // pasajeros está en la Línea y cualquier Tipo destino es alcanzable en H.
      const allIds = [...map.stations.keys()].sort((a, b) => a - b)
      traceLine(allIds)

      // Un grupo cualquiera de los generados: su origen está en la Línea y su
      // Tipo destino existe en la Línea ⇒ hay Ruta_Jugador.
      const P = passengersForDefaultStage(map)
      expect(P.length).toBeGreaterThan(0)
      const group = P[0]

      fireEvent.click(screen.getByText('Evaluar'))
      selectGroup(group.origin, group.type)

      // Ruta_Óptima dibujada (capa optimal con al menos un camino del grupo).
      const optimalLayer = container.querySelector('[data-layer="optimal"]')
      expect(optimalLayer).not.toBeNull()
      expect(
        optimalLayer?.querySelectorAll('[data-optimal-path]').length ?? 0,
      ).toBeGreaterThan(0)

      // Ruta_Jugador dibujada en su propia capa, con segmentos (contenido).
      const playerLayer = container.querySelector('[data-layer="player-route"]')
      expect(playerLayer).not.toBeNull()
      expect(
        playerLayer?.querySelectorAll('[data-player-route-segment]').length ?? 0,
      ).toBeGreaterThan(0)

      // Las dos rutas son distinguibles: distinto color de trazo.
      const optimalStroke = optimalLayer
        ?.querySelector('line')
        ?.getAttribute('stroke')
      const playerStroke = playerLayer
        ?.querySelector('line')
        ?.getAttribute('stroke')
      expect(optimalStroke).toBeTruthy()
      expect(playerStroke).toBeTruthy()
      expect(optimalStroke).not.toBe(playerStroke)

      // No hay aviso de ausencia de ruta para un grupo conectado.
      expect(container.querySelector('[data-no-player-route]')).toBeNull()

      // El panel de puntuación sigue presente e intacto (Req 5.6).
      const panel = container.querySelector('[data-eval-result]')
      expect(panel).not.toBeNull()
      expect(container.querySelector('[data-sstar]')?.textContent).toBeTruthy()
      expect(container.querySelector('[data-sh]')?.textContent).toBeTruthy()
      expect(container.querySelector('[data-r]')?.textContent).toBeTruthy()
      expect(within(panel as HTMLElement).getByLabelText(/de 3 estrellas/)).toBeInTheDocument()
    },
    TIMEOUT,
  )

  it(
    'avisa de ausencia de Ruta_Jugador y no dibuja player-route cuando el grupo es inalcanzable',
    () => {
      const map = loadTestMap()
      const { container } = render(<LineEditor map={map} />)

      const P = passengersForDefaultStage(map)
      expect(P.length).toBeGreaterThan(0)

      // Elegimos un grupo y trazamos una Línea que NO toca su origen, de modo
      // que `playerPathToType(origin)` sea null (origen fuera de toda Línea).
      const target = P[0]
      const allIds = [...map.stations.keys()].sort((a, b) => a - b)
      const lineStations = allIds.filter((id) => id !== target.origin)
      // Necesitamos al menos 2 estaciones para una Línea válida.
      expect(lineStations.length).toBeGreaterThanOrEqual(2)
      traceLine(lineStations)

      fireEvent.click(screen.getByText('Evaluar'))
      selectGroup(target.origin, target.type)

      // Aviso de ausencia de Ruta_Jugador (Req 5.7).
      const notice = container.querySelector('[data-no-player-route]')
      expect(notice).not.toBeNull()
      expect(notice?.textContent).toMatch(/no conecta este viaje/i)

      // La capa player-route queda vacía (sin segmentos).
      const playerLayer = container.querySelector('[data-layer="player-route"]')
      expect(playerLayer).not.toBeNull()
      expect(
        playerLayer?.querySelectorAll('[data-player-route-segment]').length ?? 0,
      ).toBe(0)

      // El panel de puntuación sigue presente (Req 5.6).
      expect(container.querySelector('[data-eval-result]')).not.toBeNull()
    },
    TIMEOUT,
  )
})

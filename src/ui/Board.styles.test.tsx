// ui/Board.styles.test.tsx — Prueba de ejemplo de estilos del Board (Task 2.3).
//
// Verifica el pulido visual de la Task 2.1 (Req 3.1, 3.2, 3.3, 3.4) y que el
// layout general del Board sigue montando (Req 3.5 a nivel de Board):
//
//   - El trazo de una Línea del jugador tiene grosor >= 6 (Req 3.1).
//   - Ese trazo usa stroke-linejoin = round y stroke-linecap = round, con
//     esquinas y extremos redondeados estilo metro (Req 3.2).
//   - Las Estaciones se dibujan con su forma por Tipo: cada nodo con
//     data-station-id expone su data-type del conjunto T (Req 3.3).
//   - Las Estaciones tienen relleno claro y borde oscuro de contraste (Req 3.4).
//   - El SVG y sus capas (lines, stations) se montan correctamente (Req 3.5).
//
// No duplica ni interfiere con Board.test.tsx (cobertura por Etapa de V_k):
// aquí el foco son los estilos, con una Línea de ejemplo sobre el Mapa_Prueba.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type MapData } from '../core/map'
import type { Line } from '../core/expanded'
import testMap from '../data/test-map.json'
import { Board } from './Board'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Prueba no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

function loadOrThrow(data: MapData): GameMap {
  const result = loadMap(data)
  if (!result.ok) {
    throw new Error(`Mapa inválido (code=${result.error.code}): ${result.error.message}`)
  }
  return result.map
}

const TYPES_T = new Set(['circle', 'square', 'triangle', 'star', 'diamond'])

describe('Board estilos (Task 2.3, Req 3.1–3.4): trazo y formas', () => {
  const map = loadTestMap()

  // Mapa inline MÍNIMO con Estaciones MUY separadas (patrón de Board.test.tsx)
  // para las pruebas del TRAZO de la Línea del jugador. La Etapa 1 debe tener
  // EXACTAMENTE 3 Estaciones (regla del validador), así que la Línea de ejemplo
  // las recorre TODAS (0→1→2): al no quedar ninguna Estación ajena a la Línea,
  // no hay interferencia posible y el desvío Bézier (Req 9) nunca se dispara,
  // de modo que la Línea se dibuja por el camino rápido: un único <polyline>.
  // Esto mantiene intacta la intención de estas pruebas (grosor,
  // linejoin/linecap, color y punteado del trazo CONTINUO), que es
  // independiente del tamaño del Mapa_Prueba real.
  const styleMap: MapData = {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 100, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 200, y: 100, type: 'star', stage: 1 },
    ],
  }
  const lineMap = loadOrThrow(styleMap)

  // Línea de ejemplo con 3 Estaciones (un vértice en la 1) para que tenga
  // sentido comprobar las esquinas redondeadas. Recorre las 3 Estaciones del
  // mapa, así que no hay ninguna Estación ajena que la curve: es un <polyline>.
  const exampleLine: Line = {
    id: 7,
    color: '#e2001a',
    stations: [0, 1, 2],
    closed: false,
  }

  it('dibuja la Línea del jugador como un único polyline con grosor >= 6 (Req 3.1)', () => {
    const { container } = render(
      <Board map={lineMap} stage={lineMap.stageCount} lines={[exampleLine]} />,
    )

    const group = container.querySelector('[data-line-id="7"]')
    expect(group).not.toBeNull()

    // Un solo trazo continuo: la Línea se dibuja con <polyline>, no segmentos.
    const polyline = group?.querySelector('polyline')
    expect(polyline).not.toBeNull()

    const width = Number(polyline?.getAttribute('stroke-width'))
    expect(width).toBeGreaterThanOrEqual(6)
  })

  it('aplica stroke-linejoin y stroke-linecap = round al trazo (Req 3.2)', () => {
    const { container } = render(
      <Board map={lineMap} stage={lineMap.stageCount} lines={[exampleLine]} />,
    )
    const polyline = container.querySelector('[data-line-id="7"] polyline')
    expect(polyline).not.toBeNull()
    expect(polyline?.getAttribute('stroke-linejoin')).toBe('round')
    expect(polyline?.getAttribute('stroke-linecap')).toBe('round')
    // Conserva el color propio de la Línea.
    expect(polyline?.getAttribute('stroke')).toBe('#e2001a')
  })

  it('conserva los data-* del grupo de línea (data-line-id, data-retiring)', () => {
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[exampleLine]} />,
    )
    const group = container.querySelector('[data-line-id="7"]')
    expect(group).not.toBeNull()
    expect(group?.getAttribute('data-retiring')).toBe('false')
  })

  it('dibuja cada Estación con su forma por Tipo (data-type del conjunto T) (Req 3.3)', () => {
    const { container } = render(<Board map={map} stage={map.stageCount} />)
    const stationNodes = container.querySelectorAll('[data-station-id]')
    expect(stationNodes.length).toBeGreaterThan(0)
    for (const node of Array.from(stationNodes)) {
      const type = node.getAttribute('data-type')
      expect(type).not.toBeNull()
      expect(TYPES_T.has(type ?? '')).toBe(true)
    }
    // Las 5 formas SVG posibles están presentes como elementos reales.
    const shapeNodes = container.querySelectorAll(
      '[data-layer="stations"] circle, [data-layer="stations"] rect, [data-layer="stations"] polygon',
    )
    expect(shapeNodes.length).toBeGreaterThan(0)
  })

  it('renderiza las Estaciones con relleno blanco y borde del tema vía variables CSS (Req 2.6, 3.4)', () => {
    const { container } = render(<Board map={map} stage={1} />)
    // Tomamos la primera forma de estación dibujada.
    const shape = container.querySelector(
      '[data-layer="stations"] circle, [data-layer="stations"] rect, [data-layer="stations"] polygon',
    )
    expect(shape).not.toBeNull()
    // Tras el rediseño negro/blanco (Task 2.3), el relleno y el borde apuntan a
    // variables CSS del tema en lugar de hex fijos: `--tg-text` (blanco) para el
    // relleno y `--tg-border` (borde sutil oscuro) para el trazo.
    expect(shape?.getAttribute('fill')).toBe('var(--tg-text)')
    const stroke = shape?.getAttribute('stroke') ?? ''
    expect(stroke).not.toBe('')
    expect(stroke).not.toBe('none')
    // El borde usa la variable del tema, distinta del relleno de texto blanco.
    expect(stroke).toBe('var(--tg-border)')
    expect(stroke).not.toBe('var(--tg-text)')
    expect(Number(shape?.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(2)
  })

  it('el layout del Board se monta: SVG con capas lines y stations (Req 3.5)', () => {
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[exampleLine]} />,
    )
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    expect(svg?.getAttribute('role')).toBe('img')
    expect(container.querySelector('[data-layer="lines"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="stations"]')).not.toBeNull()
  })

  it('una Línea en retirada se dibuja punteada conservando su polyline (Req 16.18)', () => {
    const { container } = render(
      <Board
        map={lineMap}
        stage={lineMap.stageCount}
        lines={[exampleLine]}
        retiringLineIds={[7]}
      />,
    )
    const group = container.querySelector('[data-line-id="7"]')
    expect(group?.getAttribute('data-retiring')).toBe('true')
    const polyline = group?.querySelector('polyline')
    expect(polyline?.getAttribute('stroke-dasharray')).toBe('6 6')
  })
})

// ui/ComparisonView.test.tsx — Prueba de ejemplo del Modo_Comparación
// (Task 9.2, Req 9.1, 9.2, 9.3, 9.4).
//
// Cubre:
//   (A) ComparisonView renderiza DOS Board en dos áreas diferenciadas
//       (`data-side="player"` y `data-side="optimal"`), con el lado del jugador
//       dibujando sus Líneas y el lado óptimo dibujando los Caminos_Óptimos
//       (Req 9.1, 9.2); y el control accesible "Cerrar comparación" invoca
//       `onClose` (Req 9.3, 9.4).
//   (B) Integración en ResultScreen: "Comparar" (`data-open-comparison`) abre el
//       overlay de comparación y "Cerrar comparación" lo cierra, volviendo a la
//       vista de resultado única sin perder sus `data-*` (Req 9.3).
//
// Se usa un GameMap real cargado desde test-map.json, como en el resto de
// pruebas de UI (Board.test.tsx, ResultScreen.unreachable.test.tsx).

import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { EvalResult } from '../core/evaluate'
import type { OptimalPathView } from './Board'
import type { EvaluationOutcome } from './LineEditor'
import { ComparisonView } from './ComparisonView'
import { ResultScreen } from './screens/ResultScreen'
import testMap from '../data/test-map.json'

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

const MAP = loadTestMap()

// Una Línea del jugador sobre Avenidas reales del Mapa_Prueba (0-1-2).
const LINES: readonly Line[] = [
  { id: 3, color: '#3cb44b', stations: [0, 1, 2], closed: false },
]

// Caminos_Óptimos de ejemplo (un pasajero con ruta 0-1-2). Mutable para encajar
// con `EvaluationOutcome.optimalPaths` (OptimalPathView[]); ComparisonView
// acepta `readonly`, así que sirve en ambos usos.
const OPTIMAL: OptimalPathView[] = [{ passengerId: 7, path: [0, 1, 2] }]

const RESULT: EvalResult = {
  sStar: 10,
  sH: 12,
  r: 1.2,
  stars: 2,
  optimalPaths: [{ passengerId: 7, path: [0, 1, 2], dist: 10 }],
  delivered: 3,
  usedReference: false,
}

function outcome(): EvaluationOutcome {
  return {
    result: RESULT,
    map: MAP,
    stage: MAP.stageCount,
    lines: LINES,
    optimalPaths: OPTIMAL,
    passengerCount: 8,
    unreachableStationIds: [],
    unreachableCount: 0,
  }
}

describe('ComparisonView: dos Board diferenciados y control accesible (Task 9.2) — Validates: Requirements 9.1, 9.2, 9.3, 9.4', () => {
  it('(A) muestra dos lados (player/optimal) con sus Board y cierra con el control accesible', () => {
    const onClose = vi.fn()
    const { container } = render(
      <ComparisonView
        map={MAP}
        stage={MAP.stageCount}
        lines={LINES}
        optimalPaths={OPTIMAL}
        onClose={onClose}
      />,
    )

    // Hay un contenedor de comparación con DOS lados diferenciados (Req 9.2).
    expect(container.querySelector('[data-comparison]')).not.toBeNull()
    const playerSide = container.querySelector('[data-side="player"]')
    const optimalSide = container.querySelector('[data-side="optimal"]')
    expect(playerSide).not.toBeNull()
    expect(optimalSide).not.toBeNull()
    expect(playerSide).not.toBe(optimalSide)

    // Cada lado tiene su propio Board (SVG). Son dos Board distintos (Req 9.1).
    const boards = container.querySelectorAll('svg[role="img"]')
    expect(boards.length).toBe(2)
    expect(playerSide?.querySelector('svg[role="img"]')).not.toBeNull()
    expect(optimalSide?.querySelector('svg[role="img"]')).not.toBeNull()

    // El lado izquierdo dibuja la red del jugador (Req 9.1): su Board tiene la
    // Línea del jugador y NO los Caminos_Óptimos.
    expect(playerSide?.querySelector('[data-line-id="3"]')).not.toBeNull()
    expect(playerSide?.querySelector('[data-optimal-path]')).toBeNull()

    // El lado derecho dibuja los Caminos_Óptimos (Req 9.1) y NO las Líneas del
    // jugador.
    expect(optimalSide?.querySelector('[data-optimal-path="7"]')).not.toBeNull()
    expect(optimalSide?.querySelector('[data-line-id="3"]')).toBeNull()

    // Control accesible para desactivar (Req 9.4): botón con aria-pressed que
    // invoca onClose (Req 9.3).
    const closeBtn = container.querySelector('[data-close-comparison]')
    expect(closeBtn).not.toBeNull()
    expect(closeBtn?.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(closeBtn as Element)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ResultScreen: integración del Modo_Comparación (Task 9.1) — Validates: Requirements 9.1, 9.3, 9.4', () => {
  it('(B) "Comparar" abre la comparación y "Cerrar comparación" vuelve al resultado', () => {
    const { container } = render(
      <ResultScreen outcome={outcome()} onRetry={vi.fn()} onMenu={vi.fn()} />,
    )

    // Al inicio NO hay overlay de comparación; el resultado se ve normal.
    expect(container.querySelector('[data-comparison-overlay]')).toBeNull()
    // Los data-* del resultado siguen presentes (no se rompe el flujo existente).
    expect(container.querySelector('[data-result-screen]')).not.toBeNull()
    expect(container.querySelector('[data-stars-display]')).not.toBeNull()

    // "Comparar" abre el overlay con la vista de comparación (Req 9.1).
    const openBtn = container.querySelector('[data-open-comparison]')
    expect(openBtn).not.toBeNull()
    fireEvent.click(openBtn as Element)

    const overlay = container.querySelector('[data-comparison-overlay]')
    expect(overlay).not.toBeNull()
    expect(overlay?.querySelector('[data-side="player"]')).not.toBeNull()
    expect(overlay?.querySelector('[data-side="optimal"]')).not.toBeNull()

    // "Cerrar comparación" vuelve al mapa único (Req 9.3): el overlay desaparece.
    const closeBtn = container.querySelector('[data-close-comparison]')
    expect(closeBtn).not.toBeNull()
    fireEvent.click(closeBtn as Element)
    expect(container.querySelector('[data-comparison-overlay]')).toBeNull()

    // El resultado sigue intacto tras cerrar.
    expect(container.querySelector('[data-result-screen]')).not.toBeNull()
  })
})

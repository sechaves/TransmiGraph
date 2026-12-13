// ui/ResultScreen.unreachable.test.tsx — Prueba de ejemplo del resaltado de
// Estaciones_Inalcanzables y su recuento en la pantalla de resultado
// (Task 6.3, Req 6.2, 6.3).
//
// ResultScreen es presentacional: dibuja el `EvaluationOutcome` que recibe. Aquí
// se comprueba, por ejemplo:
//   (A) Con viajes inalcanzables: el Board dibuja la capa `data-layer="unreachable"`
//       con una marca por estación (`data-unreachable-station`), VISUALMENTE
//       DISTINTA de la capa `data-layer="optimal"` (Req 6.3), y el recuento de
//       inalcanzables aparece en el panel (`data-unreachable-count`), Req 6.2.
//   (B) Con todo alcanzable: la capa unreachable queda vacía (sin resaltados,
//       Req 6.4 por extensión) y el recuento es 0 (Req 6.2).
//
// El Board se alimenta con un GameMap real cargado desde test-map.json (como en
// Board.test.tsx / FinalScreens.test.tsx).

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { EvalResult } from '../core/evaluate'
import type { EvaluationOutcome } from './LineEditor'
import testMap from '../data/test-map.json'
import { ResultScreen } from './screens/ResultScreen'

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

// Una Línea mínima sobre Avenidas reales del Mapa_Prueba (0-1-2).
const LINES: readonly Line[] = [
  { id: 1, color: '#e6194b', stations: [0, 1, 2], closed: false },
]

const RESULT: EvalResult = {
  sStar: 10,
  sH: 12,
  r: 1.2,
  stars: 2,
  optimalPaths: [{ passengerId: 7, path: [0, 1, 2], dist: 10 }],
  delivered: 3,
  usedReference: false,
}

// Outcome con 2 orígenes inalcanzables (estaciones 2 y 4) y 3 Pasajeros ∞.
function outcomeWithUnreachable(): EvaluationOutcome {
  return {
    result: RESULT,
    map: MAP,
    stage: MAP.stageCount,
    lines: LINES,
    optimalPaths: [{ passengerId: 7, path: [0, 1, 2] }],
    passengerCount: 8,
    unreachableStationIds: [2, 4],
    unreachableCount: 3,
  }
}

// Outcome con todo alcanzable: sin orígenes inalcanzables y recuento 0.
function outcomeAllReachable(): EvaluationOutcome {
  return {
    result: RESULT,
    map: MAP,
    stage: MAP.stageCount,
    lines: LINES,
    optimalPaths: [{ passengerId: 7, path: [0, 1, 2] }],
    passengerCount: 8,
    unreachableStationIds: [],
    unreachableCount: 0,
  }
}

describe('ResultScreen: resaltado de inalcanzables y recuento (Task 6.3) — Validates: Requirements 6.2, 6.3', () => {
  it('(A) resalta los orígenes inalcanzables de forma DISTINTA del óptimo y muestra el recuento', () => {
    const { container } = render(
      <ResultScreen outcome={outcomeWithUnreachable()} onRetry={vi.fn()} onMenu={vi.fn()} />,
    )

    // Capa de inalcanzables presente y con contenido (Req 6.1).
    const unreachableLayer = container.querySelector('[data-layer="unreachable"]')
    expect(unreachableLayer).not.toBeNull()
    const marks = container.querySelectorAll('[data-unreachable-station]')
    expect(marks.length).toBe(2)
    const markedIds = Array.from(marks)
      .map((el) => Number(el.getAttribute('data-unreachable-station')))
      .sort((a, b) => a - b)
    expect(markedIds).toEqual([2, 4])

    // DISTINTA del resaltado de la Ruta_Óptima (Req 6.3): la capa óptima existe
    // y es otra capa; las marcas de inalcanzable NO viven dentro de la óptima.
    const optimalLayer = container.querySelector('[data-layer="optimal"]')
    expect(optimalLayer).not.toBeNull()
    expect(optimalLayer?.querySelector('[data-unreachable-station]')).toBeNull()
    expect(unreachableLayer?.querySelector('[data-optimal-path]')).toBeNull()

    // El recuento de inalcanzables aparece en el panel (Req 6.2).
    const count = container.querySelector('[data-unreachable-count]')
    expect(count).not.toBeNull()
    expect(count?.textContent).toBe('3')
  })

  it('(B) sin inalcanzables: no hay resaltados y el recuento es 0 (Req 6.2, 6.4)', () => {
    const { container } = render(
      <ResultScreen outcome={outcomeAllReachable()} onRetry={vi.fn()} onMenu={vi.fn()} />,
    )

    // La capa existe pero NO tiene ninguna marca de estación inalcanzable.
    const marks = container.querySelectorAll('[data-unreachable-station]')
    expect(marks.length).toBe(0)

    const count = container.querySelector('[data-unreachable-count]')
    expect(count).not.toBeNull()
    expect(count?.textContent).toBe('0')
  })
})

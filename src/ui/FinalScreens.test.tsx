// ui/FinalScreens.test.tsx — Pruebas RTL de las Pantallas_Finales (Task 13.4,
// Req 18.4, 18.5, 18.6, 18.7, 18.8).
//
// Victoria: con un EvalResult de ejemplo (3★) se comprueban data-stars,
// data-sstar, data-sh, data-r y data-delivered.
// Derrota: data-stars="0" SIEMPRE (regla de UI, Req 18.5) aunque el EvalResult
// traiga estrellas > 0, y que los botones de reinicio disparan sus callbacks.
//
// El Board se alimenta con un GameMap real cargado desde test-map.json con
// `loadMap`, como en Board.test.tsx.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { EvalResult } from '../core/evaluate'
import testMap from '../data/test-map.json'
import { DefeatScreen, FinalScreen, VictoryScreen } from './FinalScreens'

afterEach(cleanup)

// Carga única del Mapa_Prueba (igual que Board.test.tsx).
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

// EvalResult de ejemplo con 3★ (victoria) y un Camino_Óptimo por Pasajero.
const WIN_RESULT: EvalResult = {
  sStar: 42,
  sH: 46,
  r: 1.0952380952,
  stars: 3,
  optimalPaths: [{ passengerId: 7, path: [0, 1, 2], dist: 42 }],
  delivered: 5,
  usedReference: false,
}

function baseProps() {
  return {
    result: WIN_RESULT,
    map: MAP,
    stage: MAP.stageCount,
    lines: LINES,
    onReplaySameSeed: vi.fn(),
    onReplayNewSeed: vi.fn(),
  }
}

describe('VictoryScreen (Req 18.4, 18.5)', () => {
  it('muestra Estrellas, S*, S_H, r y Entregados con sus data-*', () => {
    const { container } = render(
      <VictoryScreen outcome="win" {...baseProps()} />,
    )

    // Encabezado de victoria.
    expect(screen.getByRole('heading')).toHaveTextContent('¡Victoria!')

    // 3★ reales.
    expect(container.querySelector('[data-stars]')?.getAttribute('data-stars')).toBe('3')

    // Métricas con sus data-*.
    expect(container.querySelector('[data-sstar]')?.getAttribute('data-sstar')).toBe('42')
    expect(container.querySelector('[data-sh]')?.getAttribute('data-sh')).toBe('46')
    expect(container.querySelector('[data-r]')?.getAttribute('data-r')).toBe('1.095')
    expect(
      container.querySelector('[data-delivered]')?.getAttribute('data-delivered'),
    ).toBe('5')
  })

  it('muestra ∞ cuando S_H o r no son finitos', () => {
    const infResult: EvalResult = {
      ...WIN_RESULT,
      sH: Infinity,
      r: Infinity,
      stars: 0,
    }
    const { container } = render(
      <VictoryScreen outcome="win" {...baseProps()} result={infResult} />,
    )
    expect(container.querySelector('[data-sh]')?.getAttribute('data-sh')).toBe('∞')
    expect(container.querySelector('[data-r]')?.getAttribute('data-r')).toBe('∞')
  })

  it('los botones de reinicio disparan sus callbacks', () => {
    const props = baseProps()
    const { container } = render(<VictoryScreen outcome="win" {...props} />)

    fireEvent.click(container.querySelector('[data-replay-same]') as HTMLElement)
    expect(props.onReplaySameSeed).toHaveBeenCalledTimes(1)

    fireEvent.click(container.querySelector('[data-replay-new]') as HTMLElement)
    expect(props.onReplayNewSeed).toHaveBeenCalledTimes(1)
  })
})

describe('DefeatScreen (Req 18.5, 18.6, 18.7, 18.8)', () => {
  it('muestra 0★ aunque el EvalResult traiga estrellas > 0', () => {
    const { container } = render(
      // WIN_RESULT trae stars=3; en derrota debe mostrarse 0 por regla de UI.
      <DefeatScreen outcome="lose" {...baseProps()} />,
    )
    expect(screen.getByRole('heading')).toHaveTextContent('Derrota')
    expect(container.querySelector('[data-stars]')?.getAttribute('data-stars')).toBe('0')
  })

  it('dibuja S_H, S* y Entregados, y los Caminos_Óptimos en el Board', () => {
    const { container } = render(<DefeatScreen outcome="lose" {...baseProps()} />)
    expect(container.querySelector('[data-sh]')?.getAttribute('data-sh')).toBe('46')
    expect(container.querySelector('[data-sstar]')?.getAttribute('data-sstar')).toBe('42')
    expect(
      container.querySelector('[data-delivered]')?.getAttribute('data-delivered'),
    ).toBe('5')
    // El Camino_Óptimo del Pasajero 7 se dibuja en la capa optimal del Board.
    expect(container.querySelector('[data-layer="optimal"]')).not.toBeNull()
    expect(container.querySelector('[data-optimal-path="7"]')).not.toBeNull()
  })

  it('los botones de reinicio disparan sus callbacks', () => {
    const props = baseProps()
    const { container } = render(<DefeatScreen outcome="lose" {...props} />)

    fireEvent.click(container.querySelector('[data-replay-same]') as HTMLElement)
    expect(props.onReplaySameSeed).toHaveBeenCalledTimes(1)

    fireEvent.click(container.querySelector('[data-replay-new]') as HTMLElement)
    expect(props.onReplayNewSeed).toHaveBeenCalledTimes(1)
  })
})

// Robustez (Task 13.4, Req 18.4): además del caso 3★ ya cubierto arriba, se
// comprueban 1★ y 2★. `Stars` dibuja MAX_STARS=3 glifos, los `filled` primeros
// llenos (★) y el resto vacíos (☆); data-stars refleja las llenas.
describe('VictoryScreen: estrellas 1★ y 2★ (Req 18.4)', () => {
  const cases: { stars: EvalResult['stars']; full: number; empty: number }[] = [
    { stars: 1, full: 1, empty: 2 },
    { stars: 2, full: 2, empty: 1 },
  ]
  it.each(cases)('con stars=$stars dibuja $full llenas y $empty vacías', ({ stars, full, empty }) => {
    const result: EvalResult = { ...WIN_RESULT, stars }
    const { container } = render(
      <VictoryScreen outcome="win" {...baseProps()} result={result} />,
    )
    const starsEl = container.querySelector('[data-stars]')
    expect(starsEl?.getAttribute('data-stars')).toBe(String(stars))
    const text = starsEl?.textContent ?? ''
    expect((text.match(/★/g) ?? []).length).toBe(full)
    expect((text.match(/☆/g) ?? []).length).toBe(empty)
  })

  it('presenta los Entregados como dato separado de las Estrellas (Req 18.6)', () => {
    const { container } = render(<VictoryScreen outcome="win" {...baseProps()} />)
    const stars = container.querySelector('[data-stars]')
    const delivered = container.querySelector('[data-delivered]')
    // Son dos nodos distintos: los Entregados no viven dentro del bloque de ★.
    expect(stars).not.toBeNull()
    expect(delivered).not.toBeNull()
    expect(stars?.contains(delivered as Node)).toBe(false)
    expect(delivered?.getAttribute('data-delivered')).toBe('5')
  })
})

// Robustez (Task 13.4, Req 18.6): en derrota con algún d_H = ∞, S_H = ∞ debe
// mostrarse como "∞" (el caso ∞ solo estaba cubierto en victoria), y el Board
// de los Caminos_Óptimos debe dibujar la Etapa vigente (G[V_k]).
describe('DefeatScreen: casos infinitos y Etapa del Board (Req 18.6)', () => {
  it('muestra ∞ en S_H cuando algún d_H es infinito', () => {
    const infResult: EvalResult = { ...WIN_RESULT, sH: Infinity, r: Infinity }
    const { container } = render(
      <DefeatScreen outcome="lose" {...baseProps()} result={infResult} />,
    )
    expect(container.querySelector('[data-sh]')?.getAttribute('data-sh')).toBe('∞')
    // S* sigue siendo finito y 0★ se mantiene.
    expect(container.querySelector('[data-sstar]')?.getAttribute('data-sstar')).toBe('42')
    expect(container.querySelector('[data-stars]')?.getAttribute('data-stars')).toBe('0')
  })

  it('dibuja el Board en la Etapa vigente con exactamente sus Estaciones de V_k', () => {
    const { container } = render(<DefeatScreen outcome="lose" {...baseProps()} />)
    const svg = container.querySelector('svg[data-stage]')
    expect(svg?.getAttribute('data-stage')).toBe(String(MAP.stageCount))
    // El Board muestra exactamente las Estaciones reveladas en esa Etapa (Req 18.5).
    const expected = MAP.visibleAt(MAP.stageCount).length
    expect(container.querySelectorAll('[data-station-id]').length).toBe(expected)
  })

  it('sin Caminos_Óptimos la capa optimal existe pero queda vacía', () => {
    const emptyPaths: EvalResult = { ...WIN_RESULT, optimalPaths: [] }
    const { container } = render(
      <DefeatScreen outcome="lose" {...baseProps()} result={emptyPaths} />,
    )
    const layer = container.querySelector('[data-layer="optimal"]')
    expect(layer).not.toBeNull()
    expect(layer?.querySelector('[data-optimal-path]')).toBeNull()
  })
})

describe('FinalScreen (elige según outcome)', () => {
  it('con outcome="win" renderiza la victoria', () => {
    const { container } = render(<FinalScreen outcome="win" {...baseProps()} />)
    expect(container.querySelector('[data-outcome="win"]')).not.toBeNull()
  })

  it('con outcome="lose" renderiza la derrota con 0★', () => {
    const { container } = render(<FinalScreen outcome="lose" {...baseProps()} />)
    expect(container.querySelector('[data-outcome="lose"]')).not.toBeNull()
    expect(container.querySelector('[data-stars]')?.getAttribute('data-stars')).toBe('0')
  })
})

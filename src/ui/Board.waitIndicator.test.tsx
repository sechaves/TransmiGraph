// ui/Board.waitIndicator.test.tsx — Pruebas RTL del Indicador_de_Espera_Por_Pasajero
// (Task 6.2, Req 7.1, 7.2, 7.5, 10.1, 10.2).
//
// Board dibuja, DETRÁS de cada Símbolo_de_Pasajero cuyo origen tenga un ω en
// `omegaByOrigin`, un <circle data-wait-indicator="true" data-wait-level=...>
// con radio `waitRadius(ω)` y color por `waitLevel(ω)`. Aquí probamos ese adorno
// a NIVEL de Board de forma DETERMINISTA: le pasamos `omegaByOrigin` directamente
// (no hace falta llevar la simulación a ω alto). Afirmamos:
//   1. Aparece un indicador por cada grupo de Símbolo visible cubierto por
//      `omegaByOrigin`; sin el prop no se dibuja ninguno (comprobación aditiva).
//   2. El `data-wait-level` y el color (fill) coinciden con el nivel por ω
//      (calm/warn/alert).
//   3. El radio (`r`) crece de forma monótona con ω, acotado a [3, 8].
//   4. Con ω > 60 el adorno existe (alert, r en el tope 8) y Board no muestra
//      ninguna pantalla final de victoria/derrota/puntuación (Fase 2 fuera de
//      alcance): Board ni siquiera tiene esas pantallas.
//
// Determinista: pasamos `stage = map.stageCount` para que TODOS los orígenes
// estén en V_k, y construimos Pasajeros con orígenes presentes en el mapa.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type ShapeType } from '../core/map'
import type { Passenger } from '../core/passengers'
import { waitLevel, waitRadius } from './matchFormat'
import bogotaMap from '../data/bogota.json'
import { Board } from './Board'

afterEach(cleanup)

// Colores por nivel, confirmados abriendo Board.tsx (WAIT_COLOR_BY_LEVEL).
const COLOR_BY_LEVEL: Record<'calm' | 'warn' | 'alert', string> = {
  calm: '#2e7d32', // verde
  warn: '#f9a825', // ámbar
  alert: '#e4032e', // rojo
}

// Carga el Mapa_Bogotá (su JSON es { stations }, sin envoltorio .map).
function loadBogota(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Bogotá no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

// Construye un Pasajero mínimo y válido (el tipo Passenger de core/passengers).
function makePassenger(id: number, origin: number, type: ShapeType): Passenger {
  return { id, origin, type, appearsAt: 0 }
}

// Todos los nodos con data-wait-indicator="true" dentro de la capa passengers.
function indicators(container: HTMLElement): SVGCircleElement[] {
  return Array.from(
    container.querySelectorAll(
      '[data-layer="passengers"] [data-wait-indicator="true"]',
    ),
  ) as SVGCircleElement[]
}

// El grupo de Símbolo (data-passenger-symbol) para un origin dado.
function symbolGroup(container: HTMLElement, origin: number): Element | null {
  return container.querySelector(
    `[data-layer="passengers"] [data-passenger-symbol="true"][data-origin="${origin}"]`,
  )
}

// Radio numérico del indicador de un origin dado (null si no existe).
function indicatorRadius(container: HTMLElement, origin: number): number | null {
  const group = symbolGroup(container, origin)
  const circle = group?.querySelector('[data-wait-indicator="true"]')
  const raw = circle?.getAttribute('r')
  return raw === null || raw === undefined ? null : Number(raw)
}

describe('Board — Indicador_de_Espera_Por_Pasajero (Task 6.2)', () => {
  const map = loadBogota()
  // stage alto para que TODOS los orígenes elegidos estén en V_k.
  const stage = map.stageCount
  const visibleIds = new Set(map.visibleAt(stage).map((s) => s.id))

  // Tres orígenes distintos, todos presentes/visibles en V_k.
  const ORIGIN_A = 0
  const ORIGIN_B = 1
  const ORIGIN_C = 5
  // Un Tipo cualquiera presente en el mapa para dibujar el Símbolo.
  const TYPE: ShapeType = 'triangle'

  // Sanity: los orígenes elegidos existen y son visibles en V_k.
  it('los orígenes elegidos están en V_k (precondición del test)', () => {
    for (const id of [ORIGIN_A, ORIGIN_B, ORIGIN_C]) {
      expect(map.stations.has(id)).toBe(true)
      expect(visibleIds.has(id)).toBe(true)
    }
  })

  const passengers: Passenger[] = [
    makePassenger(1001, ORIGIN_A, TYPE),
    makePassenger(1002, ORIGIN_B, TYPE),
    makePassenger(1003, ORIGIN_C, TYPE),
  ]

  it('1a. aparece un indicador por cada grupo de Símbolo visible cubierto por omegaByOrigin', () => {
    const omegaByOrigin = new Map<number, number>([
      [ORIGIN_A, 10],
      [ORIGIN_B, 40],
      [ORIGIN_C, 55],
    ])
    const { container } = render(
      <Board map={map} stage={stage} passengers={passengers} omegaByOrigin={omegaByOrigin} />,
    )

    // Hay exactamente un Símbolo por origen (un solo Tipo por origen).
    const symbols = container.querySelectorAll(
      '[data-layer="passengers"] [data-passenger-symbol="true"]',
    )
    expect(symbols.length).toBe(3)

    // Y un indicador por cada grupo de Símbolo visible cubierto por el mapa de ω.
    expect(indicators(container).length).toBe(3)
    for (const origin of [ORIGIN_A, ORIGIN_B, ORIGIN_C]) {
      const group = symbolGroup(container, origin)
      expect(group).not.toBeNull()
      expect(group?.querySelector('[data-wait-indicator="true"]')).not.toBeNull()
    }
  })

  it('1b. SIN omegaByOrigin no se dibuja ningún adorno (aditivo)', () => {
    const { container } = render(
      <Board map={map} stage={stage} passengers={passengers} />,
    )
    // Los Símbolos sí se dibujan, pero sin ningún indicador de espera.
    expect(
      container.querySelectorAll(
        '[data-layer="passengers"] [data-passenger-symbol="true"]',
      ).length,
    ).toBe(3)
    expect(indicators(container).length).toBe(0)
  })

  it('2. el nivel y el color coinciden con waitLevel(ω): calm / warn / alert', () => {
    // ω=10 → calm, ω=40 → warn, ω=55 → alert (confirmado contra waitLevel).
    expect(waitLevel(10)).toBe('calm')
    expect(waitLevel(40)).toBe('warn')
    expect(waitLevel(55)).toBe('alert')

    const omegaByOrigin = new Map<number, number>([
      [ORIGIN_A, 10],
      [ORIGIN_B, 40],
      [ORIGIN_C, 55],
    ])
    const { container } = render(
      <Board map={map} stage={stage} passengers={passengers} omegaByOrigin={omegaByOrigin} />,
    )

    const cases: Array<[number, 'calm' | 'warn' | 'alert']> = [
      [ORIGIN_A, 'calm'],
      [ORIGIN_B, 'warn'],
      [ORIGIN_C, 'alert'],
    ]
    for (const [origin, level] of cases) {
      const group = symbolGroup(container, origin)
      const circle = group?.querySelector('[data-wait-indicator="true"]')
      expect(circle).not.toBeNull()
      expect(circle?.getAttribute('data-wait-level')).toBe(level)
      // El color (fill) corresponde al nivel.
      expect(circle?.getAttribute('fill')).toBe(COLOR_BY_LEVEL[level])
    }
  })

  it('3. el radio crece de forma monótona con ω y queda acotado en [3, 8]', () => {
    const omegaByOrigin = new Map<number, number>([
      [ORIGIN_A, 10],
      [ORIGIN_B, 40],
      [ORIGIN_C, 55],
    ])
    const { container } = render(
      <Board map={map} stage={stage} passengers={passengers} omegaByOrigin={omegaByOrigin} />,
    )

    const rA = indicatorRadius(container, ORIGIN_A)
    const rB = indicatorRadius(container, ORIGIN_B)
    const rC = indicatorRadius(container, ORIGIN_C)
    expect(rA).not.toBeNull()
    expect(rB).not.toBeNull()
    expect(rC).not.toBeNull()

    // Monótono no decreciente: r(10) ≤ r(40) ≤ r(55).
    expect(rA!).toBeLessThanOrEqual(rB!)
    expect(rB!).toBeLessThanOrEqual(rC!)
    // En particular r(55) ≥ r(10).
    expect(rC!).toBeGreaterThanOrEqual(rA!)

    // Acotado a [3, 8] y coherente con el helper puro waitRadius.
    for (const [origin, omega] of [
      [ORIGIN_A, 10],
      [ORIGIN_B, 40],
      [ORIGIN_C, 55],
    ] as const) {
      const r = indicatorRadius(container, origin)!
      expect(r).toBeGreaterThanOrEqual(3)
      expect(r).toBeLessThanOrEqual(8)
      expect(r).toBeCloseTo(waitRadius(omega), 6)
    }
  })

  it('4. con ω > 60 el adorno existe (alert, r en el tope 8) y Board no muestra pantalla final', () => {
    const omegaByOrigin = new Map<number, number>([[ORIGIN_A, 90]])
    const single = [makePassenger(2001, ORIGIN_A, TYPE)]
    const { container } = render(
      <Board map={map} stage={stage} passengers={single} omegaByOrigin={omegaByOrigin} />,
    )

    // El adorno se dibuja: nivel alert y radio en el tope 8 (ω > 60).
    expect(waitLevel(90)).toBe('alert')
    const group = symbolGroup(container, ORIGIN_A)
    const circle = group?.querySelector('[data-wait-indicator="true"]')
    expect(circle).not.toBeNull()
    expect(circle?.getAttribute('data-wait-level')).toBe('alert')
    expect(indicatorRadius(container, ORIGIN_A)).toBeCloseTo(8, 6)

    // Board es puramente presentacional: NO contiene pantallas finales ni
    // puntuación/estrellas (Fase 2 fuera de alcance, Req 10.1, 10.2). El único
    // nodo raíz es el <svg> del tablero; no hay texto de Victoria/Derrota ni
    // ningún marcador de puntuación.
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent ?? '').not.toMatch(/victoria|derrota/i)
    expect(container.querySelector('[data-testid="match-score"]')).toBeNull()
  })
})

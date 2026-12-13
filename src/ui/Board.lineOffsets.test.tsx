// ui/Board.lineOffsets.test.tsx — Prueba de ejemplo: color por línea con offset
// (Task 7.4, Req 7.4).
//
// Cuando dos Líneas con colores distintos comparten un Tramo_Compartido (el
// mismo par de Estaciones consecutivas), el Board las separa con un
// Offset_de_Línea perpendicular (Task 7.2). Esta prueba verifica que:
//
//   - Ambas Líneas se dibujan: sus `data-line-id` están presentes (Req 7.1).
//   - Cada Línea conserva su color propio (stroke) al aplicar el offset
//     (Req 7.4).
//   - Sus trazos en el tramo COMPARTIDO no coinciden exactamente: están
//     desplazados uno respecto del otro (Req 7.1), lo que las hace distinguibles.
//   - Una sola Línea por tramo NO recibe offset: se dibuja como un único
//     <polyline> por los centros, igual que antes (Req 7.3), sin romper
//     Board.test.tsx ni Board.styles.test.tsx.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type MapData } from '../core/map'
import type { Line } from '../core/expanded'
import { Board } from './Board'

afterEach(cleanup)

function loadOrThrow(data: MapData): GameMap {
  const result = loadMap(data)
  if (!result.ok) {
    throw new Error(`Mapa inválido (code=${result.error.code}): ${result.error.message}`)
  }
  return result.map
}

// Mapa inline MÍNIMO con Estaciones MUY separadas (como hace Board.test.tsx),
// pensado para los offsets. La Etapa 1 debe tener EXACTAMENTE 3 Estaciones
// (regla del validador): el tramo compartido {0,1} es horizontal, de (0,0) a
// (100,0), y la tercera Estación (2) está lejísimos (200,100), a > 100 u. de ese
// tramo. Así el tramo compartido se dibuja por <line> (offset recto) y NUNCA se
// curva en <path>; la prueba aísla el Offset_de_Línea sin que el desvío Bézier
// (Req 9, umbral 25 u.) altere el tipo de elemento esperado.
const offsetMap: MapData = {
  stations: [
    { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
    { id: 1, x: 100, y: 0, type: 'square', stage: 1 },
    { id: 2, x: 200, y: 100, type: 'star', stage: 1 },
  ],
}

describe('Board offsets por tramo compartido (Task 7.4, Req 7.1, 7.4)', () => {
  const map = loadOrThrow(offsetMap)

  // Dos Líneas que comparten el Tramo_Compartido {0, 1} (Estaciones (0,0) y
  // (100,0)), con colores distintos. Como el tramo es horizontal, la normal es
  // vertical: los offsets desplazan los trazos en el eje Y. La Línea A sigue
  // hasta la Estación 2 (lejos del tramo 0—1); la Línea B termina en la 1. Ni la
  // 2 (para B) interfiere con el tramo 0—1 (queda a > 100 u.), así que no hay
  // curva que altere el tipo de trazo del tramo compartido.
  const COLOR_A = '#e2001a'
  const COLOR_B = '#0057b8'
  const lineA: Line = { id: 1, color: COLOR_A, stations: [0, 1, 2], closed: false }
  const lineB: Line = { id: 2, color: COLOR_B, stations: [0, 1], closed: false }

  it('dibuja ambas Líneas (sus data-line-id están presentes)', () => {
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[lineA, lineB]} />,
    )
    expect(container.querySelector('[data-line-id="1"]')).not.toBeNull()
    expect(container.querySelector('[data-line-id="2"]')).not.toBeNull()
  })

  it('cada Línea conserva su color propio al aplicar el offset (Req 7.4)', () => {
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[lineA, lineB]} />,
    )
    const groupA = container.querySelector('[data-line-id="1"]')
    const groupB = container.querySelector('[data-line-id="2"]')
    // Todos los trazos de la Línea A llevan su color; igual para B. Se incluye
    // <path> además de <line>/<polyline> porque, con el desvío Bézier (Req 9),
    // un tramo puede dibujarse como curva; el color propio debe conservarse en
    // CUALQUIER tipo de trazo de la Línea.
    const strokesA = Array.from(
      groupA?.querySelectorAll('line, polyline, path') ?? [],
    ).map((el) => el.getAttribute('stroke'))
    const strokesB = Array.from(
      groupB?.querySelectorAll('line, polyline, path') ?? [],
    ).map((el) => el.getAttribute('stroke'))
    expect(strokesA.length).toBeGreaterThan(0)
    expect(strokesB.length).toBeGreaterThan(0)
    expect(strokesA.every((s) => s === COLOR_A)).toBe(true)
    expect(strokesB.every((s) => s === COLOR_B)).toBe(true)
  })

  it('en el tramo compartido {0,1} los trazos NO coinciden: están desplazados (Req 7.1)', () => {
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[lineA, lineB]} />,
    )
    // Con offset, cada tramo se dibuja como <line>. Tomamos el primer segmento
    // de cada Línea (tramo {0,1}, de (0,0) a (20,0)).
    const segA = container.querySelector('[data-line-id="1"] line')
    const segB = container.querySelector('[data-line-id="2"] line')
    expect(segA).not.toBeNull()
    expect(segB).not.toBeNull()

    const yA1 = Number(segA?.getAttribute('y1'))
    const yA2 = Number(segA?.getAttribute('y2'))
    const yB1 = Number(segB?.getAttribute('y1'))
    const yB2 = Number(segB?.getAttribute('y2'))

    // El tramo es horizontal (y original = 0 en ambas Estaciones); el offset
    // perpendicular los desplaza en Y en sentidos opuestos (offsets centrados).
    expect(yA1).toBe(yA2) // el segmento sigue siendo horizontal, desplazado
    expect(yB1).toBe(yB2)
    // Los dos trazos del MISMO tramo quedan en coordenadas Y distintas.
    expect(yA1).not.toBe(yB1)
    // Y simétricos respecto del centro original (0): uno positivo, otro negativo.
    expect(Math.sign(yA1)).not.toBe(Math.sign(yB1))
  })

  it('una sola Línea por tramo NO recibe offset: se dibuja como un único polyline (Req 7.3)', () => {
    // Línea en solitario sobre el mapa de offsets: recorre las 3 Estaciones
    // (0→1→2), así que no queda ninguna Estación ajena que pueda interferir y
    // sin offset NI desvío se usa el camino rápido: un único <polyline> por los
    // centros, sin <line> ni <path>.
    const solo: Line = { id: 5, color: '#00a19a', stations: [0, 1, 2], closed: false }
    const { container } = render(
      <Board map={map} stage={map.stageCount} lines={[solo]} />,
    )
    const group = container.querySelector('[data-line-id="5"]')
    expect(group?.querySelector('polyline')).not.toBeNull()
    // Sin offset ni desvío no se descompone en segmentos <line> ni curvas <path>.
    expect(group?.querySelector('line')).toBeNull()
    expect(group?.querySelector('path')).toBeNull()
  })
})

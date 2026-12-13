// ui/bezierDesvio.property.test.ts — Propiedades de la geometría de desvíos (Req 9).
//
// Feature: mejoras-visual.
//   - Property 6: Interferencia detecta exactamente las estaciones a < 25
//     unidades del segmento.  Validates: Requirements 9.1
//   - Property 7: Punto de control del Bézier está exactamente a 20 unidades del
//     midpoint.  Validates: Requirements 9.3
//   - Property 8: bezierDesvio retorna siempre un path SVG válido.
//     Validates: Requirements 9.3, 9.5
//
// Todas las propiedades corren ≥100 casos con fast-check. Los generadores
// acotan el espacio a coordenadas finitas razonables del espacio del mapa.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { ShapeType, StationData } from '../core/map'
import {
  DESVIO_OFFSET,
  INTERFERENCE_THRESHOLD,
  bezierControlPoint,
  bezierDesvio,
  distPointSegment,
  nearestInterferingStation,
  type Segment,
} from './bezierDesvio'

const SHAPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond']

// Coordenada finita acotada (incluye negativos y no enteros).
const coord = fc.double({ min: -500, max: 500, noNaN: true, noDefaultInfinity: true })

// Segmento con una longitud mínima realista (>= 1 unidad), para propiedades que
// necesitan una perpendicular bien definida. Se excluyen longitudes sub-ULP
// (p. ej. 5e-324) que no representan tramos reales del mapa y donde la normal
// unitaria pierde precisión por redondeo de coma flotante.
const nonDegenerateSegment = fc
  .record({ ax: coord, ay: coord, bx: coord, by: coord })
  .filter((s) => Math.hypot(s.bx - s.ax, s.by - s.ay) >= 1)

// Generador de una Estación en una posición dada (los demás campos son irrelevantes).
function stationAt(id: number, x: number, y: number): StationData {
  return { id, x, y, type: SHAPES[id % SHAPES.length], stage: 1 }
}

describe('bezierDesvio (mejoras-visual)', () => {
  // Property 6: Interferencia detecta exactamente las estaciones a < 25 unidades.
  it('Property 6: nearestInterferingStation detecta exactamente las estaciones a < 25 del segmento', () => {
    fc.assert(
      fc.property(
        fc.record({ ax: coord, ay: coord, bx: coord, by: coord }),
        fc.array(fc.record({ x: coord, y: coord }), { minLength: 0, maxLength: 12 }),
        (segInput, points) => {
          const seg: Segment = segInput
          const stations = points.map((p, i) => stationAt(i, p.x, p.y))

          // Verdad de referencia: las estaciones estrictamente a < 25 del segmento.
          const interfering = stations.filter(
            (s) =>
              distPointSegment(s.x, s.y, seg.ax, seg.ay, seg.bx, seg.by) <
              INTERFERENCE_THRESHOLD,
          )

          const result = nearestInterferingStation(seg, stations)

          if (interfering.length === 0) {
            // Ninguna interfiere → null (descarta todas las ≥ 25).
            expect(result).toBeNull()
          } else {
            // Devuelve una de las interferentes (nunca una descartada).
            expect(result).not.toBeNull()
            const r = result as StationData
            const dR = distPointSegment(r.x, r.y, seg.ax, seg.ay, seg.bx, seg.by)
            expect(dR).toBeLessThan(INTERFERENCE_THRESHOLD)
            // Y es efectivamente la MÁS CERCANA de las interferentes.
            const minDist = Math.min(
              ...interfering.map((s) =>
                distPointSegment(s.x, s.y, seg.ax, seg.ay, seg.bx, seg.by),
              ),
            )
            expect(dR).toBeCloseTo(minDist, 9)
          }
        },
      ),
      { numRuns: 200 },
    )
  })

  // Property 7: el punto de control está a ~20 unidades del midpoint.
  it('Property 7: bezierControlPoint queda a 20 unidades del midpoint del segmento', () => {
    fc.assert(
      fc.property(nonDegenerateSegment, coord, coord, (seg, sx, sy) => {
        const { cx, cy } = bezierControlPoint(seg.ax, seg.ay, seg.bx, seg.by, sx, sy)
        const mx = (seg.ax + seg.bx) / 2
        const my = (seg.ay + seg.by) / 2
        const dist = Math.hypot(cx - mx, cy - my)
        // Tolerancia pequeña para el ruido de coma flotante.
        expect(dist).toBeCloseTo(DESVIO_OFFSET, 6)
      }),
      { numRuns: 200 },
    )
  })

  // Property 8: bezierDesvio siempre produce un path SVG válido.
  it('Property 8: bezierDesvio retorna siempre un path SVG válido (empieza por M, contiene Q o L)', () => {
    fc.assert(
      fc.property(coord, coord, coord, coord, coord, coord, (ax, ay, bx, by, cx, cy) => {
        const d = bezierDesvio(ax, ay, bx, by, cx, cy)
        expect(typeof d).toBe('string')
        expect(d.length).toBeGreaterThan(0)
        expect(d.startsWith('M')).toBe(true)
        expect(d.includes('Q') || d.includes('L')).toBe(true)
      }),
      { numRuns: 200 },
    )
  })
})

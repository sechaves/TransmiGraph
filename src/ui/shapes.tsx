// ui/shapes.tsx — Formas SVG por Tipo de Estación (Req 12.3).
//
// Cada Tipo (ShapeType) se dibuja con una FORMA distinta, siguiendo la
// convención del diseño: circle=●, square=■, triangle=▲, star=★, diamond=◆.
// Helper presentacional puro: recibe centro (cx, cy) y radio r y devuelve el
// elemento SVG correspondiente. No contiene lógica de juego.

import type { JSX } from 'react'
import type { ShapeType } from '../core/map'

/** Construye la lista de puntos "x,y x,y ..." de un polígono regular. */
function regularPolygonPoints(
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotationDeg: number,
): string {
  const rotation = (rotationDeg * Math.PI) / 180
  const pts: string[] = []
  for (let i = 0; i < sides; i++) {
    const angle = rotation + (i * 2 * Math.PI) / sides
    const x = cx + r * Math.cos(angle)
    const y = cy + r * Math.sin(angle)
    pts.push(`${round(x)},${round(y)}`)
  }
  return pts.join(' ')
}

/** Puntos de una estrella de `points` picos (radios exterior/interior). */
function starPoints(
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  points: number,
  rotationDeg: number,
): string {
  const rotation = (rotationDeg * Math.PI) / 180
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner
    const angle = rotation + (i * Math.PI) / points
    const x = cx + r * Math.cos(angle)
    const y = cy + r * Math.sin(angle)
    pts.push(`${round(x)},${round(y)}`)
  }
  return pts.join(' ')
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

export interface StationShapeProps {
  type: ShapeType
  cx: number
  cy: number
  r: number
  fill: string
  stroke: string
  strokeWidth: number
}

/**
 * Devuelve el elemento SVG de la forma que corresponde al Tipo. Usa un
 * elemento SVG distinto por Tipo para que cada Tipo sea visual y
 * estructuralmente diferente (Req 12.3):
 *   - circle  -> <circle>
 *   - square  -> <rect>
 *   - triangle-> <polygon> (triángulo apuntando hacia arriba)
 *   - star    -> <polygon> (estrella de 5 picos)
 *   - diamond -> <polygon> (rombo)
 */
export function StationShape({
  type,
  cx,
  cy,
  r,
  fill,
  stroke,
  strokeWidth,
}: StationShapeProps): JSX.Element {
  const common = { fill, stroke, strokeWidth }
  switch (type) {
    case 'circle':
      return <circle cx={cx} cy={cy} r={r} {...common} />
    case 'square': {
      const side = r * Math.SQRT2
      return (
        <rect
          x={round(cx - side / 2)}
          y={round(cy - side / 2)}
          width={round(side)}
          height={round(side)}
          {...common}
        />
      )
    }
    case 'triangle':
      // Triángulo equilátero apuntando hacia arriba (vértice superior a -90°).
      return (
        <polygon points={regularPolygonPoints(cx, cy, r, 3, -90)} {...common} />
      )
    case 'star':
      return (
        <polygon
          points={starPoints(cx, cy, r, r * 0.45, 5, -90)}
          {...common}
        />
      )
    case 'diamond':
      // Rombo: cuadrado rotado 45° (4 lados con vértice superior a -90°).
      return (
        <polygon points={regularPolygonPoints(cx, cy, r, 4, -90)} {...common} />
      )
    default: {
      // Exhaustividad: si se añade un Tipo nuevo, TS marcará el error aquí.
      const _exhaustive: never = type
      return <circle cx={cx} cy={cy} r={r} {...common} data-unknown={String(_exhaustive)} />
    }
  }
}

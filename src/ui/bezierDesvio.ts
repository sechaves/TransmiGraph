// ui/bezierDesvio.ts — Desvíos Bézier para segmentos de troncal (Req 9).
//
// Módulo PURO (sin React ni efectos): cuando una Línea pasa recta cerca de una
// Estación ajena en la que NO para, el Board puede curvar ese tramo para
// esquivarla (estilo Mini Metro). Aquí vive toda la geometría; el Board solo la
// invoca y renderiza el <line> recto o el <path> Bézier resultante.
//
// Convenciones de unidades: todas las coordenadas están en el espacio del MAPA
// (el mismo del `viewBox` del SVG). Los umbrales (25 u. de interferencia, 20 u.
// de desvío) también están en ese espacio.

import type { StationData } from '../core/map'

/** Umbral de interferencia: una Estación a menos de esta distancia del segmento estorba. */
export const INTERFERENCE_THRESHOLD = 25
/** Desvío perpendicular del punto de control respecto al midpoint del segmento. */
export const DESVIO_OFFSET = 20

/** Segmento A→B en coordenadas del mapa. */
export interface Segment {
  ax: number
  ay: number
  bx: number
  by: number
}

/**
 * Distancia euclídea de un punto P=(px,py) al segmento A=(ax,ay)–B=(bx,by).
 *
 * Usa la proyección paramétrica de P sobre la recta AB y ACOTA el parámetro t a
 * [0,1] para que, si la proyección cae fuera del segmento, la distancia se mida
 * al extremo más cercano (A si t<0, B si t>1). Caso degenerado A===B: el
 * segmento es un punto, así que devuelve la distancia euclídea de P a A.
 */
export function distPointSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) {
    // A === B: segmento degenerado → distancia al punto A.
    return Math.hypot(px - ax, py - ay)
  }
  // Parámetro de la proyección de P sobre AB, acotado a [0,1].
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq
  if (t < 0) t = 0
  else if (t > 1) t = 1
  const projX = ax + t * dx
  const projY = ay + t * dy
  return Math.hypot(px - projX, py - projY)
}

/**
 * Punto de control de la Bézier cuadrática que desvía el segmento A→B para
 * esquivar la Estación interferente S=(sx,sy).
 *
 * Se parte del punto medio M del segmento y se desplaza DESVIO_OFFSET unidades a
 * lo largo de la perpendicular al segmento, eligiendo el sentido que ALEJA la
 * curva de S (la perpendicular que apunta en dirección opuesta a S respecto a M).
 * Si el segmento es degenerado (A===B o longitud nula), no hay perpendicular
 * bien definida y se devuelve el propio midpoint.
 */
export function bezierControlPoint(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  sx: number,
  sy: number,
): { cx: number; cy: number } {
  const mx = (ax + bx) / 2
  const my = (ay + by) / 2
  const dx = bx - ax
  const dy = by - ay
  const len = Math.hypot(dx, dy)
  if (len === 0) {
    // Segmento degenerado: sin dirección, el control es el propio midpoint.
    return { cx: mx, cy: my }
  }
  // Normal unitaria del segmento (dos candidatas: ±(-dy, dx)).
  const nx = -dy / len
  const ny = dx / len
  // Vector de M hacia S: queremos alejarnos de S, así que tomamos la normal cuya
  // componente en (S-M) sea NEGATIVA (apunta al lado opuesto de S).
  const toSx = sx - mx
  const toSy = sy - my
  const dot = nx * toSx + ny * toSy
  // Si la normal apunta HACIA S (dot > 0), invertimos su sentido.
  const sign = dot > 0 ? -1 : 1
  return {
    cx: mx + sign * nx * DESVIO_OFFSET,
    cy: my + sign * ny * DESVIO_OFFSET,
  }
}

/**
 * Cadena del atributo `d` de un <path> SVG para la curva de desvío.
 *
 * Caso normal: Bézier cuadrática `M ax ay Q cx cy bx by`.
 * Caso degenerado A===B: no hay curva posible, se devuelve una línea recta
 * `M ax ay L bx by` (que con A===B es un punto, consistente con el <line> recto).
 */
export function bezierDesvio(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): string {
  if (ax === bx && ay === by) {
    return `M ${ax} ${ay} L ${bx} ${by}`
  }
  return `M ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`
}

/**
 * De entre `stations`, devuelve la Estación MÁS CERCANA al segmento cuya
 * distancia sea estrictamente menor que INTERFERENCE_THRESHOLD (25 u.), o `null`
 * si ninguna interfiere. En caso de empate exacto en distancia, se conserva la
 * primera encontrada (recorrido estable del arreglo).
 *
 * El llamador (Board) es responsable de pasar SOLO las Estaciones candidatas
 * (p. ej. excluyendo las que pertenecen a la propia Línea del segmento).
 */
export function nearestInterferingStation(
  seg: Segment,
  stations: readonly StationData[],
): StationData | null {
  let best: StationData | null = null
  let bestDist = Infinity
  for (const s of stations) {
    const d = distPointSegment(s.x, s.y, seg.ax, seg.ay, seg.bx, seg.by)
    if (d < INTERFERENCE_THRESHOLD && d < bestDist) {
      best = s
      bestDist = d
    }
  }
  return best
}

// ui/viewBox.ts — Cálculo del encuadre (viewBox) del Tablero (Req 2.4).
//
// Feature: partida-ajustes, Task 3.1. `computeViewBox` se extrajo de `Board.tsx`
// a este helper COMPARTIDO (refactor puro, sin cambio de comportamiento) para
// que tanto `Board` como `MatchView` lo reusen: `MatchView` necesita calcular el
// Encuadre_de_Etapa OBJETIVO de `V_k` completo para animarlo con
// `useAnimatedViewBox`, y `Board` lo usa como fallback cuando no recibe
// `viewBoxOverride`. No introduce dependencias del Core hacia la UI: solo importa
// el tipo `StationData` como `import type`.

import type { StationData } from '../core/map'

// Margen alrededor de las Estaciones visibles al encuadrar (Cuadritos). Coincide
// con el valor histórico de `Board` (STATION_RADIUS * 3 = 30) para no cambiar el
// encuadre resultante.
const MARGIN = 30

/**
 * viewBox a partir de las coordenadas de las Estaciones visibles, con margen.
 * Si no hay Estaciones visibles, usa un lienzo pequeño por defecto.
 */
export function computeViewBox(visible: readonly StationData[]): string {
  if (visible.length === 0) return '0 0 100 100'
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of visible) {
    if (s.x < minX) minX = s.x
    if (s.y < minY) minY = s.y
    if (s.x > maxX) maxX = s.x
    if (s.y > maxY) maxY = s.y
  }
  const x = minX - MARGIN
  const y = minY - MARGIN
  const width = maxX - minX + 2 * MARGIN
  const height = maxY - minY + 2 * MARGIN
  return `${x} ${y} ${width} ${height}`
}

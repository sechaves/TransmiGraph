// ui/unreachable.ts — Detección de Estaciones_Inalcanzables (Task 6.1, Req 6).
//
// Helper PURO de UI (no toca el core, solo lo consulta de solo lectura). A
// partir de los Pasajeros evaluados `P`, el mapa y las Líneas del jugador,
// decide qué orígenes resaltar como Estación_Inalcanzable y cuántos Pasajeros
// no pueden llegar a su Tipo destino θ en la red del jugador (d_H = ∞).
//
// La detección delega TODA la matemática en `playerDistToType` del core
// (`core/expanded.ts`), que devuelve `Infinity` cuando el Tipo θ no es
// alcanzable desde `source` en H. Se extrae como función pura para poder
// probarla como propiedad (Property 8 y 9 del diseño) sin montar React:
//
//   - Property 8: una Estación está en `stationIds` si y solo si existe un
//     Pasajero con ese origen cuyo `playerDistToType === Infinity`.
//   - Property 9: `passengerCount` == nº de Pasajeros de `P` con d_H = ∞.
//
// NOTA de rendimiento: `playerDistToType` corre un Dijkstra por (origin, type).
// Se memoiza por el par (origin, type) para no repetir el cálculo cuando varios
// Pasajeros comparten grupo (es idéntico para todos los de un mismo grupo).

import type { GameMap, ShapeType } from '../core/map'
import type { Line } from '../core/expanded'
import { playerDistToType } from '../core/expanded'
import type { Passenger } from '../core/passengers'

/** Resultado de la detección de inalcanzables (Req 6.1, 6.2, 6.4). */
export interface UnreachableResult {
  /**
   * Orígenes a resaltar como Estación_Inalcanzable, ordenados ascendentemente y
   * SIN duplicados: las Estaciones con al menos un Pasajero cuyo Tipo destino θ
   * es inalcanzable en la red del jugador (Req 6.1). Vacío si no hay ninguno
   * (Req 6.4: el Board no dibuja resaltado alguno).
   */
  stationIds: number[]
  /**
   * Recuento de Pasajeros inalcanzables (Req 6.2): cuántos Pasajeros de `P`
   * tienen d_H = ∞. Puede ser 0.
   */
  passengerCount: number
}

/**
 * Calcula las Estaciones_Inalcanzables y el recuento de Pasajeros inalcanzables
 * para una evaluación dada. Función PURA: mismas entradas ⇒ mismo resultado.
 *
 * Un Pasajero `(origin, type)` es inalcanzable cuando
 * `playerDistToType(lines, map, origin, type) === Infinity`. Una Estación es
 * Inalcanzable cuando tiene al menos un Pasajero inalcanzable.
 */
export function computeUnreachable(
  passengers: readonly Passenger[],
  map: GameMap,
  lines: readonly Line[],
): UnreachableResult {
  // Memo por grupo (origin, type): el Dijkstra es idéntico para todos los
  // Pasajeros de un mismo grupo, así que se calcula una sola vez por grupo.
  const memo = new Map<string, boolean>()
  const isUnreachable = (origin: number, type: ShapeType): boolean => {
    const key = `${origin}:${type}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    const unreachable = !Number.isFinite(playerDistToType(lines, map, origin, type))
    memo.set(key, unreachable)
    return unreachable
  }

  const stations = new Set<number>()
  let passengerCount = 0
  for (const p of passengers) {
    if (isUnreachable(p.origin, p.type)) {
      stations.add(p.origin)
      passengerCount++
    }
  }

  return {
    stationIds: [...stations].sort((a, b) => a - b),
    passengerCount,
  }
}

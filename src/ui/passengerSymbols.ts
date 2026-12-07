// ui/passengerSymbols.ts — Agrupación de Pasajeros en Símbolos_de_Pasajero (Req 5.1, 5.2).
//
// Lógica PURA de presentación: a partir de la lista de Pasajeros que el Core
// genera (`passengers.ts`), agrupa por (Estación origen, Tipo destino θ) para
// que el Board dibuje UN Símbolo_de_Pasajero por combinación presente, con un
// contador cuando varios Pasajeros del mismo origen piden el mismo Tipo.
//
// No altera la generación de Pasajeros ni depende del estado de partida; solo
// cuenta y ordena de forma determinista (origin asc, luego type asc), de modo
// que el render sea estable entre llamadas (Req 5.2).

import type { ShapeType } from '../core/map'
import type { Passenger } from '../core/passengers'

/**
 * Grupo de Pasajeros que esperan en una misma Estación origen por un mismo
 * Tipo destino θ. `count` es cuántos Pasajeros de la entrada caen en ese grupo.
 */
export interface WaitingSymbol {
  /** id de la Estación origen donde esperan los Pasajeros del grupo. */
  origin: number
  /** Tipo destino θ que piden los Pasajeros del grupo (forma a dibujar). */
  type: ShapeType
  /** Número de Pasajeros de la entrada en este grupo (≥ 1). */
  count: number
}

/**
 * Agrupa los Pasajeros por (origin, type) y devuelve un grupo por combinación
 * presente, con el conteo de cada uno. Propiedades garantizadas (Property 15):
 *   - No pierde ni duplica: Σ count === passengers.length.
 *   - Cada (origin, type) aparece EXACTAMENTE una vez en la salida.
 *   - El conjunto de (origin, type) de salida === el de entrada.
 * Orden determinista: por `origin` ascendente y, a igualdad, por `type`
 * ascendente (orden lexicográfico de la cadena del Tipo).
 */
export function waitingSymbols(passengers: readonly Passenger[]): WaitingSymbol[] {
  // Mapa de clave "origin|type" -> grupo acumulado, para contar en O(n).
  const groups = new Map<string, WaitingSymbol>()
  for (const p of passengers) {
    const key = `${p.origin}|${p.type}`
    const existing = groups.get(key)
    if (existing === undefined) {
      groups.set(key, { origin: p.origin, type: p.type, count: 1 })
    } else {
      existing.count += 1
    }
  }
  return [...groups.values()].sort((a, b) =>
    a.origin !== b.origin ? a.origin - b.origin : a.type < b.type ? -1 : a.type > b.type ? 1 : 0,
  )
}

export default waitingSymbols

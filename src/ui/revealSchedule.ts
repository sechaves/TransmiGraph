// ui/revealSchedule.ts — Revelado progresivo ESTACIÓN POR ESTACIÓN (Modo_Partida).
//
// Feature: transmigraph-partida (ajuste de UX del revelado).
//
// El calendario de revelado ahora vive en el Core (`src/core/revealOrder.ts`)
// como fuente ÚNICA, para que la UI y el generador de Pasajeros
// (`src/core/passengers.ts`) usen EXACTAMENTE el mismo calendario (así un
// Pasajero nunca aparece antes de que su Estación de origen sea visible ni con
// un Tipo destino cuyas Estaciones aún no se revelaron). Este módulo solo
// RE-EXPORTA ese calendario con los nombres que ya usaba la UI, para no cambiar
// los imports de `MatchView` ni de las pruebas existentes.
//
// Es SOLO VISUAL en la UI: el Board recibe el conjunto por el prop ADITIVO
// `revealedStationIds` y dibuja únicamente esas Estaciones. No cambia el modelo
// (V_k, evaluate siguen por Etapa).

import {
  buildStationRevealTimes,
  revealedStationIds as coreRevealedStationIds,
  STAGE_INTERVAL as CORE_STAGE_INTERVAL,
  INTERVALO_REVELADO as CORE_INTERVALO_REVELADO,
} from '../core/revealOrder'
import type { GameMap } from '../core/map'

export const STAGE_INTERVAL = CORE_STAGE_INTERVAL
export const INTERVALO_REVELADO = CORE_INTERVALO_REVELADO

/** Instante (s de Tiempo_de_Juego) en que aparece cada Estación, por id. */
export function buildRevealTimes(
  map: GameMap,
  intervalo: number = INTERVALO_REVELADO,
): Map<number, number> {
  return buildStationRevealTimes(map, intervalo)
}

/**
 * Conjunto de ids de Estación ya reveladas en el instante `time`. Monótono no
 * decreciente en `time`.
 */
export function revealedStationIds(
  revealTimes: ReadonlyMap<number, number>,
  time: number,
): Set<number> {
  return coreRevealedStationIds(revealTimes, time)
}

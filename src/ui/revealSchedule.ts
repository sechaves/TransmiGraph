// ui/revealSchedule.ts — Revelado progresivo ESTACIÓN POR ESTACIÓN (Modo_Partida).
//
// Feature: transmigraph-partida (ajuste de UX del revelado).
//
// El motor (`step`) revela la Etapa k completa en (k-1)*7 s: todas las Estaciones
// de V_k \ V_{k-1} aparecerían de golpe. Para que el mapa crezca de a una
// Estación, este helper PURO calcula, para un instante `time`, el CONJUNTO de
// ids de Estación que ya deberían verse, repartiendo las Estaciones nuevas de
// cada Etapa a lo largo de la ventana de 7 s de esa Etapa.
//
// Es SOLO VISUAL: no cambia el modelo (V_k, evaluate, |V₁|=3 siguen intactos en
// el Core). El Board recibe este conjunto por el prop ADITIVO `revealedStationIds`
// y dibuja únicamente esas Estaciones (y las Avenidas/Símbolos cuyos extremos ya
// aparecieron), manteniendo el encuadre de V_k completo para que no salte.
//
// Orden de aparición DETERMINISTA: por (stage ascendente, id ascendente), que
// define un orden global g = 0, 1, 2, … sobre TODAS las Estaciones. La Etapa 1
// (3 Estaciones, posiciones globales g = 0, 1, 2) se revela entera en t = 0; a
// partir de ahí aparece ~1 Estación cada `intervalo` s (≈ 7 s). Para la Estación
// en posición global g de Etapa k (k ≥ 2):
//   revealTime = max((k - 1) * STAGE_INTERVAL, (g - 2) * intervalo).
// La cota (k-1)*STAGE_INTERVAL respeta la elegibilidad de Etapa (ninguna Estación
// de Etapa k aparece antes de que su Etapa sea visible); el término (g-2)*intervalo
// espacia las apariciones de a una desde el final de la Etapa 1.

import type { GameMap, StationData } from '../core/map'

// Debe coincidir con el STAGE_INTERVAL del Core (s entre revelados de Etapa).
export const STAGE_INTERVAL = 7

// Intervalo objetivo entre la aparición de una Estación y la siguiente (~7 s).
export const INTERVALO_REVELADO = 7

/** Instante (s de Tiempo_de_Juego) en que aparece cada Estación, por id. */
export function buildRevealTimes(
  map: GameMap,
  intervalo: number = INTERVALO_REVELADO,
): Map<number, number> {
  const all: StationData[] = map.visibleAt(map.stageCount)
  // Orden global determinista: por (stage ascendente, id ascendente).
  const ordered = [...all].sort((a, b) => a.stage - b.stage || a.id - b.id)

  const times = new Map<number, number>()
  ordered.forEach((s, g) => {
    if (s.stage <= 1) {
      // La Etapa 1 (g = 0, 1, 2) se revela entera en t = 0.
      times.set(s.id, 0)
      return
    }
    const stageFloor = (s.stage - 1) * STAGE_INTERVAL
    const spaced = (g - 2) * intervalo
    times.set(s.id, Math.max(stageFloor, spaced))
  })
  return times
}

/**
 * Conjunto de ids de Estación ya reveladas en el instante `time`, según el
 * calendario de `buildRevealTimes`. Monótono no decreciente en `time`.
 */
export function revealedStationIds(
  revealTimes: ReadonlyMap<number, number>,
  time: number,
): Set<number> {
  const ids = new Set<number>()
  for (const [id, t] of revealTimes) {
    if (time >= t) ids.add(id)
  }
  return ids
}

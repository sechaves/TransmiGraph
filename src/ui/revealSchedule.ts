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
// Orden de aparición DETERMINISTA: por (stage ascendente, id ascendente). La
// Etapa 1 (3 Estaciones) se revela en t = 0. En la Etapa k ≥ 2 con c Estaciones
// nuevas, la i-ésima (0-based) aparece en (k-1)*7 + (i+1)/(c+1) * 7, de modo que
// se reparten dentro de la ventana y TODAS están presentes al empezar la k+1.

import type { GameMap, StationData } from '../core/map'

// Debe coincidir con el STAGE_INTERVAL del Core (s entre revelados de Etapa).
export const STAGE_INTERVAL = 7

/** Instante (s de Tiempo_de_Juego) en que aparece cada Estación, por id. */
export function buildRevealTimes(map: GameMap): Map<number, number> {
  const all: StationData[] = map.visibleAt(map.stageCount)
  // Agrupa por Etapa.
  const byStage = new Map<number, StationData[]>()
  for (const s of all) {
    const list = byStage.get(s.stage)
    if (list === undefined) byStage.set(s.stage, [s])
    else list.push(s)
  }

  const times = new Map<number, number>()
  for (const [stage, list] of byStage) {
    // Orden determinista dentro de la Etapa: por id ascendente.
    const ordered = [...list].sort((a, b) => a.id - b.id)
    if (stage <= 1) {
      // La Etapa 1 se revela entera en t = 0.
      for (const s of ordered) times.set(s.id, 0)
      continue
    }
    const windowStart = (stage - 1) * STAGE_INTERVAL
    const c = ordered.length
    ordered.forEach((s, i) => {
      // Reparte las c Estaciones en (windowStart, windowStart + 7): la fracción
      // (i+1)/(c+1) deja un hueco al inicio y otro al final de la ventana.
      const t = windowStart + ((i + 1) / (c + 1)) * STAGE_INTERVAL
      times.set(s.id, t)
    })
  }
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

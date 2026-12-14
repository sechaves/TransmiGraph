// core/revealOrder.ts — Calendario de revelado ESTACIÓN POR ESTACIÓN (puro).
//
// Fuente ÚNICA del instante en que cada Estación "aparece" en el Modo_Partida.
// Vive en el Core (sin React) para que tanto la UI (`src/ui/revealSchedule.ts`,
// que lo re-exporta) como el generador de Pasajeros (`src/core/passengers.ts`)
// usen EXACTAMENTE el mismo calendario. Así un Pasajero nunca aparece antes de
// que su Estación de origen sea visible, ni con un Tipo destino cuyas Estaciones
// aún no se han revelado (evita Pasajeros imposibles que harían perder la
// partida sin opción).
//
// IMPORTANTE: esto NO cambia el modelo de evaluación. `evaluate`/V_k siguen
// definidos por Etapa (stage <= k) para la puntuación y el teorema S_H >= S*.
// Este calendario solo rige la JUGABILIDAD (cuándo aparecen Estaciones y
// Pasajeros en pantalla), no el cálculo del óptimo.
//
// Regla (coincide con la decisión de UX acordada):
//   - La Etapa 1 (exactamente 3 Estaciones, |V₁| = 3) aparece ENTERA en t = 0.
//   - A partir de la 4.ª Estación global (orden por (stage, id)), aparece ~1
//     Estación cada `INTERVALO_REVELADO` s, sin adelantar su Etapa: para la
//     Estación en posición global g (k >= 2):
//       revealTime = max((stage - 1) * STAGE_INTERVAL, (g - 2) * intervalo).

import type { GameMap, StationData } from './map.ts';

// s entre revelados de Etapa en el motor (coincide con STAGE_INTERVAL de step).
export const STAGE_INTERVAL = 7;

// Intervalo objetivo entre la aparición de una Estación y la siguiente.
// 6.4 s: con 62 Estaciones la última aparece a ~(62-2)*6.4 = 384 s, dentro de
// los primeros 390 s de la partida (que dura 420 s). Así TODAS las Estaciones
// alcanzan a verse funcionar y quedan ~30 s finales sin nuevas apariciones.
export const INTERVALO_REVELADO = 6.4;

/**
 * Instante (s de Tiempo_de_Juego) en que aparece cada Estación, indexado por id.
 * Determinista: orden global por (stage ascendente, id ascendente). La Etapa 1
 * aparece entera en t = 0; el resto se escalona ~1 cada `intervalo` s sin
 * adelantar su Etapa.
 */
export function buildStationRevealTimes(
  map: GameMap,
  intervalo: number = INTERVALO_REVELADO,
): Map<number, number> {
  const all: StationData[] = map.visibleAt(map.stageCount);
  // Orden global determinista por (stage, id).
  const ordered = [...all].sort((a, b) => a.stage - b.stage || a.id - b.id);

  const times = new Map<number, number>();
  ordered.forEach((s, g) => {
    if (s.stage <= 1) {
      times.set(s.id, 0);
      return;
    }
    const stageFloor = (s.stage - 1) * STAGE_INTERVAL;
    const spaced = (g - 2) * intervalo;
    times.set(s.id, Math.max(stageFloor, spaced));
  });
  return times;
}

/**
 * Conjunto de ids de Estación ya reveladas en el instante `time`, según
 * `buildStationRevealTimes`. Monótono no decreciente en `time`.
 */
export function revealedStationIds(
  revealTimes: ReadonlyMap<number, number>,
  time: number,
): Set<number> {
  const ids = new Set<number>();
  for (const [id, t] of revealTimes) {
    if (time >= t) ids.add(id);
  }
  return ids;
}

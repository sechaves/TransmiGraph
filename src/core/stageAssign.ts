// core/stageAssign.ts — Asignación determinista de etapas por Cercanía_Geográfica.
//
// Adición ESTRICTAMENTE ADITIVA al core (Task 1.1 de transmigraph-ux). No
// modifica ningún módulo existente. Expone una función PURA:
//
//   assignStagesByProximity(data, options?) -> MapData NUEVO
//
// Reasigna el campo `stage` de cada Estación repartiéndolas por cercanía
// geográfica, de forma determinista y reproducible. NO muta la entrada y NO
// cambia `id`, `x`, `y` ni `type`: solo `stage`.
//
// ───────────────────────────────────────────────────────────────────────────
// CRITERIO DETERMINISTA
//
// Etapa 1 (exactamente 3 Estaciones, ≥ 2 Tipos distintos):
//   Se eligen las 3 Estaciones de MENOR `id` que, en conjunto, aporten ≥ 2
//   Tipos distintos. Se toman las 3 de menor id; si las tres comparten el mismo
//   Tipo, se sustituye la última por la siguiente Estación (por id ascendente)
//   que introduzca un segundo Tipo. Totalmente determinista y reproducible
//   (coincide con la decisión 2 del design.md).
//
// Resto (crecimiento de frontera por distancia euclídea):
//   Partiendo de las 3 Estaciones de la Etapa 1 como conjunto "asignado", en
//   cada paso se toma la Estación NO asignada MÁS CERCANA (distancia euclídea)
//   a alguna ya asignada; los empates se rompen por `id` ascendente. Esto
//   produce un orden total y determinista de las Estaciones restantes.
//
//   Ese orden se reparte en (targetStages - 1) etapas (2..m) lo más
//   uniformemente posible: con R Estaciones restantes y B = targetStages - 1
//   bloques, las primeras `R mod B` etapas reciben `ceil(R/B)` Estaciones y el
//   resto `floor(R/B)`. Se garantiza que las etapas usadas formen un rango
//   contiguo 1..m SIN huecos (cada bloque no vacío recibe ≥ 1 Estación) y que
//   m ≈ targetStages, ajustándose a la baja cuando hay pocas Estaciones (B se
//   recorta a R para no dejar etapas vacías intermedias).
//
// PRECONDICIONES (si no se cumplen, se lanza Error con mensaje en español):
//   - Debe haber al menos 3 Estaciones.
//   - Debe haber al menos 2 Tipos distintos en total (necesario para formar una
//     Etapa 1 con ≥ 2 Tipos).
// Estas precondiciones NO se cubren con las pruebas de propiedad: el generador
// `arbitraryValidMap` ya produce ≥ 3 Estaciones y ≥ 2 Tipos.

import type { MapData, StationData } from './map';

export interface StageAssignOptions {
  /** Número de etapas objetivo (>= 2). Por defecto 12. */
  targetStages?: number;
  /**
   * Ids de las 3 Estaciones que forman la Etapa 1. ADITIVO: si se pasa, la
   * Etapa 1 se FIJA a esas 3 Estaciones (deben existir y aportar >= 2 Tipos
   * distintos) y el resto crece por Cercanía_Geográfica DESDE ellas. Si se
   * omite, se usa el criterio por defecto (las 3 de menor id con >= 2 Tipos).
   */
  seedStage1Ids?: readonly number[];
}

const DEFAULT_TARGET_STAGES = 12;

/**
 * Reasigna las etapas de un `MapData` por Cercanía_Geográfica de forma
 * determinista. Devuelve un `MapData` NUEVO con las mismas Estaciones (mismos
 * `id`, `x`, `y`, `type`) y solo `stage` recalculado. No muta la entrada.
 *
 * @throws Error si hay menos de 3 Estaciones o menos de 2 Tipos distintos.
 */
export function assignStagesByProximity(
  data: MapData,
  options?: StageAssignOptions,
): MapData {
  const target = Math.max(2, Math.trunc(options?.targetStages ?? DEFAULT_TARGET_STAGES));

  const stations = data.stations;
  if (stations.length < 3) {
    throw new Error(
      `assignStagesByProximity requiere al menos 3 Estaciones; se recibieron ${stations.length}.`,
    );
  }
  const distinctTypes = new Set(stations.map((s) => s.type));
  if (distinctTypes.size < 2) {
    throw new Error(
      'assignStagesByProximity requiere al menos 2 Tipos distintos de Estación para formar la Etapa 1.',
    );
  }

  // Trabajamos sobre copias ordenadas por id ascendente (orden determinista).
  const byIdAsc = [...stations].sort((a, b) => a.id - b.id);

  // --- Etapa 1: semilla explícita si se pasa, si no las 3 de menor id. ------
  const stage1 =
    options?.seedStage1Ids !== undefined
      ? pickStage1FromSeed(byIdAsc, options.seedStage1Ids)
      : pickStage1(byIdAsc);
  const stage1Ids = new Set(stage1.map((s) => s.id));

  // --- Orden de frontera para el resto (crecimiento por cercanía). ----------
  const rest = byIdAsc.filter((s) => !stage1Ids.has(s.id));
  const frontierOrder = frontierGrowth(stage1, rest);

  // --- Reparto uniforme del resto en etapas 2..m sin huecos. ----------------
  const stageById = new Map<number, number>();
  for (const s of stage1) stageById.set(s.id, 1);

  const blocks = blockSizes(frontierOrder.length, target - 1);
  let pos = 0;
  for (let b = 0; b < blocks.length; b++) {
    const stage = 2 + b; // etapas contiguas 2, 3, ...
    for (let k = 0; k < blocks[b]; k++) {
      stageById.set(frontierOrder[pos].id, stage);
      pos++;
    }
  }

  // --- Reconstruye MapData preservando id/x/y/type y el orden original. ------
  const newStations: StationData[] = stations.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    type: s.type,
    stage: stageById.get(s.id) as number,
  }));

  return { stations: newStations };
}

/**
 * Elige las 3 Estaciones de la Etapa 1 a partir de una SEMILLA explícita de
 * ids. Valida que sean exactamente 3 ids existentes y que aporten >= 2 Tipos
 * distintos (misma precondición que la Etapa 1 por defecto). `sortedByIdAsc`
 * debe venir ordenado por id ascendente (solo se usa para buscar por id).
 */
function pickStage1FromSeed(
  sortedByIdAsc: readonly StationData[],
  seedIds: readonly number[],
): StationData[] {
  if (seedIds.length !== 3) {
    throw new Error(
      `seedStage1Ids debe tener exactamente 3 ids; se recibieron ${seedIds.length}.`,
    );
  }
  const byId = new Map(sortedByIdAsc.map((s) => [s.id, s]));
  const chosen: StationData[] = [];
  for (const id of seedIds) {
    const s = byId.get(id);
    if (s === undefined) {
      throw new Error(`seedStage1Ids referencia un id inexistente en el mapa: ${id}.`);
    }
    chosen.push(s);
  }
  const types = new Set(chosen.map((s) => s.type));
  if (types.size < 2) {
    throw new Error(
      'seedStage1Ids debe aportar al menos 2 Tipos distintos para formar la Etapa 1.',
    );
  }
  return chosen;
}

/**
 * Elige las 3 Estaciones de la Etapa 1: las de menor id que garanticen >= 2
 * Tipos distintos. `sortedByIdAsc` debe venir ordenado por id ascendente.
 */
function pickStage1(sortedByIdAsc: readonly StationData[]): StationData[] {
  const first = sortedByIdAsc[0];
  const second = sortedByIdAsc[1];
  const third = sortedByIdAsc[2];

  const types = new Set([first.type, second.type, third.type]);
  if (types.size >= 2) {
    return [first, second, third];
  }

  // Las 3 de menor id comparten Tipo: sustituye la tercera por la siguiente
  // Estación (por id) que introduzca un Tipo distinto.
  for (let i = 3; i < sortedByIdAsc.length; i++) {
    if (sortedByIdAsc[i].type !== first.type) {
      return [first, second, sortedByIdAsc[i]];
    }
  }

  // Inalcanzable: la precondición de >= 2 Tipos garantiza encontrar uno.
  throw new Error('No fue posible formar una Etapa 1 con al menos 2 Tipos distintos.');
}

/**
 * Orden total determinista de `rest` por crecimiento de frontera: en cada paso
 * se añade la Estación no asignada más cercana (distancia euclídea) a alguna ya
 * asignada; empates por id ascendente. Devuelve `rest` en ese orden.
 */
function frontierGrowth(
  stage1: readonly StationData[],
  rest: readonly StationData[],
): StationData[] {
  const assigned: StationData[] = [...stage1];
  const remaining: StationData[] = [...rest];
  const order: StationData[] = [];

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestDist = Infinity;
    let bestId = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let dist = Infinity;
      for (const a of assigned) {
        const d = sqDist(cand, a);
        if (d < dist) dist = d;
      }
      // Desempate por id ascendente ante distancias iguales.
      if (dist < bestDist || (dist === bestDist && cand.id < bestId)) {
        bestDist = dist;
        bestId = cand.id;
        bestIndex = i;
      }
    }

    const chosen = remaining.splice(bestIndex, 1)[0];
    assigned.push(chosen);
    order.push(chosen);
  }

  return order;
}

/** Distancia euclídea al cuadrado (basta para comparar; evita `sqrt`). */
function sqDist(a: StationData, b: StationData): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/**
 * Reparte `total` elementos en `desiredBlocks` bloques lo más uniformemente
 * posible, SIN bloques vacíos intermedios. Si hay menos elementos que bloques
 * deseados, se usan solo `total` bloques (cada uno con 1 elemento), de modo que
 * las etapas resultantes 2..m formen un rango contiguo sin huecos.
 *
 * Devuelve un arreglo de tamaños cuya suma es `total` y sin ceros.
 */
function blockSizes(total: number, desiredBlocks: number): number[] {
  if (total === 0) return [];
  const blocks = Math.max(1, Math.min(desiredBlocks, total));
  const base = Math.floor(total / blocks);
  const extra = total % blocks; // primeros `extra` bloques reciben uno más
  const sizes: number[] = [];
  for (let b = 0; b < blocks; b++) {
    sizes.push(base + (b < extra ? 1 : 0));
  }
  return sizes;
}

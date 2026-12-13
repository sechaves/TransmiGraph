// core/evaluate.reference.classic.property.test.ts — Prueba de propiedad de la
// equivalencia clásica sin Red_Referencia (Task 2.2).
//
// **Feature: optimo-referencia, Property 1: Equivalencia clásica sin referencia**
// **Validates: Requirements 1.1, 1.4**
//
// ENUNCIADO (Property 1)
// ----------------------
// Para todo mapa, toda Etapa k, todo conjunto de Pasajeros P y todo conjunto de
// Líneas del jugador, `evaluate(P, map, k, lines)` y la MISMA llamada con un
// objeto de opciones vacío `evaluate(P, map, k, lines, DEFAULT_THRESHOLDS, 0, {})`
// producen EXACTAMENTE el mismo `sStar`, `sH`, `r` y `stars`. Es decir, añadir
// el 7.º parámetro `options` (vacío, sin `reference`) no cambia nada: el
// comportamiento previo a la feature queda intacto.
//
// GENERACIÓN
// ----------
// Mapas de `arbitraryValidMap`; Pasajeros reales con `buildSchedule` +
// `generatePassengers`; Líneas del jugador como caminos (`buildPath`) sobre el
// grafo COMPLETO del mapa. Se comparan las dos llamadas término a término.
//
// fast-check corre numRuns ≥ 100.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS, evaluate, type EvalResult } from './evaluate';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { buildSchedule, generatePassengers } from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  if (!loaded.ok) throw new Error(`mapa inválido inesperado: ${loaded.error.code}`);
  return loaded.map;
}

// Construye un CAMINO como caminata por el grafo COMPLETO: cada par consecutivo
// es una Avenida real (todo par lo es) y no se revisita una Estación.
function buildPath(
  map: GameMap,
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
): Line {
  const ids = [...map.stations.keys()];
  const start = ids[startSeed % ids.length];
  const stations: number[] = [start];
  let prev = -1;
  let current = start;

  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? [];
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev);
    if (candidates.length === 0) break;
    const next = candidates[seed % candidates.length];
    if (stations.includes(next)) break;
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

// Vista comparable: los campos que la propiedad exige idénticos. `r` puede ser
// Infinity (algún d_H = ∞), así que se usa igualdad estructural estricta que
// trata Infinity === Infinity correctamente.
function scoreView(res: EvalResult): { sStar: number; sH: number; r: number; stars: number } {
  return { sStar: res.sStar, sH: res.sH, r: res.r, stars: res.stars };
}

const arbSeed = fc.integer({ min: 0, max: 0xffffffff });
const arbMap = arbitraryValidMap({ minStations: 4, maxStations: 14, minStages: 1, maxStages: 4 });

const scenarioArb = arbMap.chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: arbSeed,
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 0, maxLength: 8 }),
      }),
      { minLength: 0, maxLength: 3 },
    ),
  }),
);

describe('Feature: optimo-referencia, Property 1: Equivalencia clásica sin referencia — Validates: Requirements 1.1, 1.4', () => {
  it('evaluate sin options == evaluate con options vacío, en toda Etapa (≥ 100 casos)', () => {
    fc.assert(
      fc.property(scenarioArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs.map((spec, i) =>
          buildPath(map, i, spec.startSeed, spec.stepSeeds),
        );

        for (let k = 1; k <= map.stageCount; k++) {
          const schedule = buildSchedule(map, k);
          const P = generatePassengers(seed, map, schedule);

          // Las tres formas equivalentes de la llamada clásica:
          const base = evaluate(P, map, k, lines);
          const withEmptyOptions = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS, 0, {});
          const withDefaultThresholds = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS);

          expect(scoreView(withEmptyOptions)).toStrictEqual(scoreView(base));
          expect(scoreView(withDefaultThresholds)).toStrictEqual(scoreView(base));

          // En el modo clásico, usedReference es false y hay un Camino_Óptimo
          // por Pasajero.
          expect(base.usedReference).toBe(false);
          expect(withEmptyOptions.usedReference).toBe(false);
          expect(base.optimalPaths.length).toBe(P.length);
        }
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

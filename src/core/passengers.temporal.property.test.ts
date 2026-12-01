// core/passengers.temporal.property.test.ts — Pruebas de propiedad TEMPORALES
// de `passengers.ts` con fast-check (Task 4.3).
//
// Valida con fast-check (>= 100 casos por propiedad) los invariantes temporales
// de la Generación de Pasajeros enunciados en design.md:
//
//   - Property 11: Rango temporal de P según la Etapa   (Req 8.9, 8.10)
//   - Property 12: Tasa de aparición                     (Req 8.13)
//
// Property 11 usa `buildSchedule` sobre mapas válidos generados por
// `arbitraryValidMap`. Property 12 NO puede usar `buildSchedule`: ese helper
// fija el horizonte a lo sumo a 390 s y revela las Etapas en múltiplos de 7 s,
// lo que impide un intervalo D lo bastante largo para esperar >= 2 000
// Pasajeros con pocas Estaciones. Por eso Property 12 construye a mano un
// `Schedule` SINTÉTICO (el tipo es público) con todas las Estaciones visibles
// desde t = 0 y un horizonte D grande. El cálculo de n, D y la tolerancia se
// documenta junto a la prueba.
//
// _Requirements: 8.9, 8.10, 8.13_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData } from './map';
import {
  SPAWN_MEAN_S,
  buildSchedule,
  generatePassengers,
  type Schedule,
} from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

// Convierte un MapData válido en GameMap. El generador garantiza `ok: true`;
// si fallara, lanzamos para no enmascarar el problema.
function toGameMap(data: MapData): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`arbitraryValidMap produjo un mapa inválido: ${result.error.code}`);
  }
  return result.map;
}

// Semillas enteras de 32 bits sin signo (el dominio de `mulberry32`).
const arbSeed = fc.integer({ min: 0, max: 0xffffffff });

// ---------------------------------------------------------------------------
// Property 11: Rango temporal de P según la Etapa (Req 8.9, 8.10)
// ---------------------------------------------------------------------------
//
// Para toda Semilla y mapa válido, y cada Etapa de evaluación k:
//   - si k < m (= map.stageCount): todo Pasajero cumple appearsAt ∈ [0, k·7)
//     (intervalo SEMIABIERTO, Req 8.9);
//   - si k = m: todo Pasajero cumple appearsAt ∈ [0, 390] (CERRADO, Req 8.10).
//
// Se verifica contra `schedule.horizon` (= k·7 si k<m, = 390 si k=m) y
// `schedule.duration` (= 390). La prueba puede fallar: si la implementación
// usara el borde equivocado (p. ej. <= en vez de < para k<m), un Pasajero con
// appearsAt == k·7 rompería el invariante.
describe('Property 11: Rango temporal de P según la Etapa (Req 8.9, 8.10)', () => {
  // Mapas con varias Etapas para ejercitar horizontes intermedios (k<m) y el
  // final (k=m).
  const arbMap = arbitraryValidMap({ minStations: 3, maxStations: 14, minStages: 2, maxStages: 5 });

  it('todo appearsAt cae en [0, k·7) si k<m y en [0, 390] si k=m (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);
        const m = map.stageCount;

        for (let k = 1; k <= m; k++) {
          const schedule = buildSchedule(map, k);
          const passengers = generatePassengers(seed, map, schedule);

          for (const p of passengers) {
            // Cota inferior común a ambos casos: appearsAt >= 0.
            expect(p.appearsAt).toBeGreaterThanOrEqual(0);

            if (k < m) {
              // Semiabierto [0, k·7): horizon == k·7, borde EXCLUIDO (Req 8.9).
              expect(schedule.horizon).toBe(k * 7);
              expect(p.appearsAt).toBeLessThan(schedule.horizon);
            } else {
              // Cerrado [0, 390]: horizon == duration == 390, borde INCLUIDO
              // (Req 8.10).
              expect(schedule.horizon).toBe(schedule.duration);
              expect(schedule.duration).toBe(390);
              expect(p.appearsAt).toBeLessThanOrEqual(schedule.duration);
            }
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30000);
});

// ---------------------------------------------------------------------------
// Property 12: Tasa de aparición (Req 8.13)
// ---------------------------------------------------------------------------
//
// Enunciado: con >= 100 Semillas y un `schedule` sintético lo bastante largo
// para que las n Estaciones del mapa sean visibles durante un intervalo de
// duración D con cantidad esperada E = n·D/20 >= 2 000 Pasajeros, la cantidad
// generada en ese intervalo difiere de E en no más del 10 %.
//
// --- Construcción del schedule sintético ---------------------------------
// `buildSchedule` no sirve (horizonte <= 390, Etapas en múltiplos de 7). En su
// lugar construimos un `Schedule` a mano. Para que las n Estaciones sean
// visibles desde t = 0 fijamos revealTimes = [0, 0, ..., 0] (una entrada por
// Etapa): así `generatePassengers` arranca el flujo de cada Estación en
// revealTimes[stage-1] = 0, sea cual sea su Etapa.
//
//   evalStage = m  => `generatePassengers` toma `map.visibleAt(m)` = TODAS las
//                     Estaciones, y `withinHorizon` usa el borde CERRADO
//                     (t <= horizon) porque evalStage >= revealTimes.length.
//   horizon   = D  => el corte efectivo del muestreo es t <= D (el campo que
//                     `generatePassengers` usa para cortar es `horizon`, no
//                     `duration`; fijamos ambos a D por coherencia).
//
// --- Elección de n y D ----------------------------------------------------
// Usamos un mapa FIJO de n = 10 Estaciones (determinista, no aleatorio: la
// aleatoriedad del caso está en la Semilla, como pide el enunciado). Con
// media SPAWN_MEAN_S = 20 s por Estación y n = 10:
//     E = n·D/20 = 10·D/20 = D/2.
// Para E >= 2 000 basta D >= 4 000. Tomamos D = 5 000 => E = 2 500 (margen
// por encima del mínimo). La desviación estándar relativa de una suma de
// procesos de Poisson con media E es 1/√E = 1/√2500 = 2 %, de modo que el
// límite del 10 % equivale a ~5 desviaciones estándar: la propiedad se cumple
// con altísima probabilidad por caso y, aun así, puede FALLAR si la
// implementación no respeta la media de 20 s (p. ej. una media de 10 s
// duplicaría el conteo, ~100 % de desviación, muy por fuera del 10 %).
//
// --- Sesgo por descarte ---------------------------------------------------
// `generatePassengers` descarta una llegada cuando no hay ningún Tipo visible
// distinto de τ(s). Con las 10 Estaciones visibles desde t = 0 y >= 2 Tipos
// presentes en el mapa, SIEMPRE existe al menos un Tipo candidato != τ(s) para
// cada Estación, así que NO se descarta ninguna llegada: el conteo no tiene
// sesgo por descarte. El mapa fijo de abajo usa 2 Tipos distintos repartidos
// de forma que ninguna Estación sea la única de su Tipo visible.
const N_STATIONS = 10;
const D_HORIZON = 5000;
const EXPECTED_PER_SEED = (N_STATIONS * D_HORIZON) / SPAWN_MEAN_S; // = 2500
const TOLERANCE = 0.1; // 10 % del enunciado (Req 8.13); NO se infla.

// Mapa FIJO de 10 Estaciones en una rejilla de paso 10 (Pesos euclídeos >= 1),
// con 2 Tipos alternados (>= 2 Tipos distintos siempre presentes). TODAS las
// Estaciones están en la Etapa 1... salvo que `loadMap` exige EXACTAMENTE 3
// Estaciones en la Etapa 1 (Req 5.8). Por eso dejamos 3 en la Etapa 1 y el
// resto en la Etapa 2, y hacemos que el schedule sintético revele AMBAS Etapas
// en t = 0 (revealTimes = [0, 0]); así las 10 son visibles desde el inicio.
const RATE_MAP_DATA: MapData = (() => {
  const types = ['circle', 'square'] as const;
  const stations = Array.from({ length: N_STATIONS }, (_, i) => ({
    id: i,
    x: (i % 5) * 10,
    y: Math.floor(i / 5) * 10,
    type: types[i % 2],
    stage: i < 3 ? 1 : 2,
  }));
  // Aristas: cadena 0-1-2-...-9 (conexa en G[V_1] y en G[V_2]). G[V_1] son las
  // Estaciones 0,1,2, conectadas por 0-1 y 1-2 (conexo). El resto encadena.
  const edges = Array.from({ length: N_STATIONS - 1 }, (_, i) => ({ u: i, v: i + 1 }));
  return { stations, edges };
})();

// Schedule sintético: ambas Etapas reveladas en t = 0, evaluación en la última
// Etapa (borde cerrado), horizonte D.
function syntheticRateSchedule(map: GameMap, d: number): Schedule {
  const revealTimes = new Array<number>(map.stageCount).fill(0);
  return {
    revealTimes,
    evalStage: map.stageCount,
    duration: d,
    horizon: d,
  };
}

describe('Property 12: Tasa de aparición (Req 8.13)', () => {
  it('|count - n·D/20| <= 10% de n·D/20 para >= 100 Semillas', () => {
    const map = toGameMap(RATE_MAP_DATA);
    // Sanidad del montaje: 10 Estaciones, todas visibles en la última Etapa,
    // y >= 2 Tipos presentes (garantiza cero descartes).
    expect(map.stations.size).toBe(N_STATIONS);
    const schedule = syntheticRateSchedule(map, D_HORIZON);
    const visible = map.visibleAt(schedule.evalStage);
    expect(visible.length).toBe(N_STATIONS);
    expect(new Set(visible.map((s) => s.type)).size).toBeGreaterThanOrEqual(2);

    fc.assert(
      fc.property(arbSeed, (seed) => {
        const passengers = generatePassengers(seed, map, schedule);
        // Todos los appearsAt caen en [0, D] por construcción del horizonte;
        // contamos la cantidad en el intervalo [0, D].
        const count = passengers.filter((p) => p.appearsAt >= 0 && p.appearsAt <= D_HORIZON).length;
        const deviation = Math.abs(count - EXPECTED_PER_SEED);
        expect(deviation).toBeLessThanOrEqual(TOLERANCE * EXPECTED_PER_SEED);
      }),
      { numRuns: 120 },
    );
  }, 60000);
});

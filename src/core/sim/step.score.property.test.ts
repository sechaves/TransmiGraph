// core/sim/step.score.property.test.ts — Prueba de propiedad del puntaje del
// motor de simulación (Task 12.5).
//
// **Property 16: Puntuación idéntica con y sin simulación**
//   — **Validates: Requirements 17.7, 18.3**
//
// _Requirements: 17.7, 18.3_
//
// ENUNCIADO (design.md, Property 16): para los mismos `P`, `map`, `k` y `lines`,
// `evaluate` devuelve el mismo `S*`, `S_H`, `r` y Estrellas, se haya simulado
// antes o no. Es decir, la puntuación final de una partida (lo que guarda
// `finalize` en `state.result`) depende ÚNICAMENTE de `(P, map, k, lines)` y no
// del hecho de haber simulado: `evaluate` es una función pura de esos cuatro
// argumentos.
//
// CÓMO SE ALINEAN k Y P ENTRE LOS DOS CAMINOS (el punto fino de la propiedad)
// --------------------------------------------------------------------------
// `finalize` (step.ts) fija el desenlace con:
//   - k  = `state.stage`  (la Etapa VIGENTE en el instante del desenlace), y
//   - P  = `state.passengers`  (los Pasajeros APARECIDOS en [0, t], es decir
//          todos los que tienen `appearsAt ≤ state.time`), convertidos a
//          `Passenger` quedándose con (id, origin, type, appearsAt).
// y llama `evaluate(P, map, k, lines, DEFAULT_THRESHOLDS, delivered)`.
//
// Para comparar "manzanas con manzanas" reconstruimos el Camino A con EXACTAMENTE
// el mismo k y el mismo P que usó la simulación:
//   - kFinal = stateFinal.stage.
//   - Pfinal = generatePassengers(seed, map, buildSchedule(map, m)) filtrado por
//     `appearsAt ≤ stateFinal.time`. Esto reproduce EXACTO el conjunto que
//     `spawnPassengers` movió a `state.passengers` durante la simulación, porque:
//       · `createGame` genera `pending` con el horizonte de la última Etapa m
//         (cerrado [0, 390]), que cubre toda la partida;
//       · `spawnPassengers` mueve a `passengers` precisamente los de
//         `appearsAt ≤ time`;
//       · `generatePassengers` es determinista e independiente de las Líneas
//         (Req 8.3) y prefijo-consistente (Req 8.11), así que el mismo (seed,
//         map, m) da la misma lista completa, y filtrar por `appearsAt ≤ t`
//         recupera los aparecidos hasta t.
//
// Entonces `evaluate(Pfinal, map, kFinal, lines)` DEBE coincidir EXACTAMENTE con
// `stateFinal.result` en `sStar`, `sH`, `r` y `stars`. Si difiere, hay un bug en
// `finalize` (toma mal k o P) o `evaluate` no sería pura: la prueba PUEDE fallar.
//
// COMPROBACIÓN AUXILIAR (evaluate sin estado): además, llamar
// `evaluate(P, map, k, lines)` dos veces (una tras construir y descartar un
// GameState, otra en frío) da idéntico resultado — `evaluate` no tiene estado
// oculto. Es una comprobación más robusta y barata que complementa la fuerte.
//
// FORZAR EL FIN DE LA PARTIDA
// ---------------------------
// `finalize` solo corre al declararse el desenlace (`outcome !== 'playing'`).
// Para garantizar que la partida TERMINE (y por tanto exista `state.result`),
// avanzamos con `dt = 5 s` hasta cubrir la Duración_de_Partida (390 s) más un
// margen. El motor subdivide internamente en subpasos ≤ 0,1 s, así que un `dt`
// grande no salta eventos; solo acelera la prueba. El desenlace puede ser:
//   - DERROTA, si algún Pasajero espera > 60 s (lo habitual con Líneas pobres),
//     declarada en t < 390; o
//   - VICTORIA a los 390 s, si ningún Pasajero superó el límite de espera.
// En AMBOS casos `finalize` corrió y `state.result` está definido; la propiedad
// se verifica igual (compara contra el k y el t del desenlace real).
//
// GENERACIÓN DE LÍNEAS VÁLIDAS (local, igual que step.movement.property.test):
// se parte de un MapData de `arbitraryValidMap`, se carga con `loadMap` (siempre
// `ok: true`) y cada Línea es un CAMINO que recorre Avenidas EXISTENTES,
// construido como caminata aleatoria por `map.adjacency` sin retroceder.
//
// fast-check corre numRuns ≥ 100, con timeout holgado (las partidas de 390 s con
// muchos subpasos tardan; por eso usamos dt = 5 y limitamos el tamaño del mapa).

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData } from '../map';
import type { Line } from '../expanded';
import { createGame, step, GAME_DURATION, type GameState } from './step';
import { evaluate, DEFAULT_THRESHOLDS, type EvalResult } from '../evaluate';
import { buildSchedule, generatePassengers, type Passenger } from '../passengers';
import { buildStationRevealTimes } from '../revealOrder';
import { arbitraryValidMap } from '../testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES. Todo par
// consecutivo es una Avenida real y nunca se repite la Estación inmediatamente
// anterior, por lo que no hay Estaciones consecutivas iguales ni revisitas.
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
    if (stations.includes(next)) break; // un camino no revisita Estaciones.
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

// Corre una partida completa: avanza con `dt = 5 s` hasta que termine
// (`outcome !== 'playing'`) o se agote un horizonte de seguridad holgado. Como
// el motor no avanza una vez terminado y `finalize` fija `result`, al salir del
// bucle (si terminó) `state.result` está definido.
function runToEnd(seed: number, map: GameMap, lines: Line[]): GameState {
  let state = createGame(seed, map, lines);
  const dt = 5; // s de Tiempo_de_Juego por llamada; el motor subdivide a ≤ 0,1 s.
  // Horizonte de seguridad: algo más que la Duración_de_Partida para garantizar
  // la victoria si no hubo derrota. +50 s de margen cubre el redondeo de dt.
  const maxTime = GAME_DURATION + 50;
  while (state.outcome === 'playing' && state.time < maxTime) {
    state = step(state, dt);
  }
  return state;
}

// Reconstruye EXACTAMENTE el P que usó `finalize`: los Pasajeros de la partida
// completa (horizonte de la última Etapa m) aparecidos hasta el instante `time`
// del desenlace. generatePassengers es determinista, independiente de las Líneas
// y prefijo-consistente, así que este filtrado reproduce `state.passengers`.
function passengersUpTo(seed: number, map: GameMap, time: number): Passenger[] {
  // Mismo calendario estación-por-estación que usa `createGame` al construir el
  // Schedule; sin él, P en frío quedaría desincronizado del P simulado y S*/sH
  // diferirían (los Pasajeros nacen con otro calendario de aparición).
  const schedule = buildSchedule(map, map.stageCount, buildStationRevealTimes(map));
  const all = generatePassengers(seed, map, schedule);
  return all.filter((p) => p.appearsAt <= time);
}

// Vista comparable de un EvalResult: solo lo que la propiedad exige idéntico
// (S*, S_H, r, Estrellas). `r` y `sH` pueden ser Infinity; `toStrictEqual` los
// compara correctamente (Infinity === Infinity).
interface ScoreView {
  sStar: number;
  sH: number;
  r: number;
  stars: number;
}
function scoreView(result: EvalResult): ScoreView {
  return { sStar: result.sStar, sH: result.sH, r: result.r, stars: result.stars };
}

// =====================================================================
// Property 16: Puntuación idéntica con y sin simulación
// (Validates: Requirements 17.7, 18.3)
// =====================================================================

const gameArb = arbitraryValidMap({ minStations: 6, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      seed: fc.nat({ max: 1_000_000 }),
      lineSpecs: fc.array(
        fc.record({
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 8 }),
        }),
        { minLength: 1, maxLength: 3 },
      ),
    }),
);

describe('Property 16: Puntuación idéntica con y sin simulación (Task 12.5) — Validates: Requirements 17.7, 18.3', () => {
  it('state.result de una partida real coincide con evaluate(Pfinal, map, kFinal, lines) en frío', () => {
    fc.assert(
      fc.property(gameArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        // Camino B: simular hasta el desenlace y tomar el result de finalize.
        const stateFinal = runToEnd(seed, map, lines);
        // La partida DEBE haber terminado (win a 390 s o lose antes): si no,
        // no hay result que comparar y el caso no es informativo.
        fc.pre(stateFinal.outcome !== 'playing');
        expect(stateFinal.result).toBeDefined();
        const simResult = stateFinal.result as EvalResult;

        // Alinea k y P al desenlace REAL de la simulación.
        const kFinal = stateFinal.stage;
        const Pfinal = passengersUpTo(seed, map, stateFinal.time);

        // Camino A: evaluate en frío con EXACTAMENTE ese k y ese P.
        const coldResult = evaluate(Pfinal, map, kFinal, lines, DEFAULT_THRESHOLDS);

        // El puntaje NO depende de haber simulado: debe coincidir exactamente.
        expect(scoreView(coldResult)).toStrictEqual(scoreView(simResult));
      }),
      { numRuns: 120 },
    );
  }, 120_000);

  it('evaluate no tiene estado: dos llamadas con el mismo (P, map, k, lines) dan idéntico resultado', () => {
    fc.assert(
      fc.property(gameArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        // Elige una Etapa k y el P correspondiente (horizonte de la última Etapa,
        // filtrado hasta el reveal de k para variar el conjunto).
        const k = Math.min(map.stageCount, 1 + (seed % map.stageCount));
        const P = passengersUpTo(seed, map, GAME_DURATION);

        // Primera llamada: tras construir y DESCARTAR un GameState (no debe
        // contaminar el resultado de evaluate de ninguna forma).
        const throwaway = createGame(seed, map, lines);
        void throwaway;
        const a = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS);

        // Segunda llamada: en frío, sin nada previo.
        const b = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS);

        expect(scoreView(a)).toStrictEqual(scoreView(b));
        // Y las longitudes de optimalPaths también coinciden (misma P).
        expect(a.optimalPaths.length).toBe(b.optimalPaths.length);
        expect(a.optimalPaths.length).toBe(P.length);
      }),
      { numRuns: 120 },
    );
  }, 60_000);
});

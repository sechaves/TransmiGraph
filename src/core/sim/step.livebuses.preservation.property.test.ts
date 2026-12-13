// core/sim/step.livebuses.preservation.property.test.ts — Pruebas de
// PRESERVACIÓN del bugfix `partida-buses-en-vivo` (Task 2).
//
// **Property 2: Preservation — Estado no afectado por el arreglo**
//   — **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
//
// METODOLOGÍA (observación primero)
// ---------------------------------
// El arreglo del bug (crear Buses para las Líneas dibujadas EN VIVO) NO debe
// cambiar nada de lo que ya funciona. Estas pruebas FIJAN la línea base del
// código ACTUAL (sin arreglar) para tres aspectos que el arreglo no debe tocar:
//
//   1. Buses INICIALES inalterados: las Líneas pasadas DIRECTAMENTE a
//      `createGame(seed, map, lines)` (no en vivo) reciben exactamente
//      `busesFor(n)` Buses, con ids `busId(line.id, ordinal)` y la geometría
//      CAMINO/CICLO actual (alternancia de Puntas). — Req 3.1
//   2. Retirada inalterada: tras `delete` de una Línea en partida, la Línea pasa
//      a `retiring` y NO gana Buses nuevos; su cupo se gestiona igual. — Req 3.2
//      (observación complementaria a Property 22 de `step.retire.property.test.ts`,
//      enfocada en "no gana Buses").
//   3. `evaluate` final inalterado: la evaluación final de una partida (con
//      Líneas iniciales) depende solo de `(P, map, k, lines)` y coincide con el
//      `result` que `finalize` guardó; dos evaluaciones del mismo input son
//      idénticas. — Req 3.4 (alineado con `step.score.property.test.ts`).
//
// Estas pruebas DEBEN PASAR sobre el código ACTUAL (sin arreglar) y seguirán
// pasando tras el arreglo (son la garantía de NO regresión).
//
// GENERACIÓN DE LÍNEAS VÁLIDAS (local, idéntico criterio que
// `step.movement.property.test.ts` / `step.score.property.test.ts`): se parte de
// un MapData de `arbitraryValidMap` (reutilizado, NO duplicado), se carga con
// `loadMap` (siempre `ok: true`) y cada Línea es un CAMINO que recorre Avenidas
// EXISTENTES, construido como caminata aleatoria por `map.adjacency` sin
// retroceder ni revisitar Estaciones. Para los ciclos se cierra el camino solo
// cuando n ≥ 3 y la última y la primera Estación están unidas por una Avenida.
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeout holgado.
//
// _Requirements: 3.1, 3.2, 3.3, 3.4_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData } from '../map';
import type { Line } from '../expanded';
import {
  createGame,
  queueEdit,
  step,
  busesFor,
  GAME_DURATION,
  type GameState,
  type SimBus,
} from './step';
import { evaluate, DEFAULT_THRESHOLDS, type EvalResult } from '../evaluate';
import { buildSchedule, generatePassengers, type Passenger } from '../passengers';
import { buildStationRevealTimes } from '../revealOrder';
import { arbitraryValidMap } from '../testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// Id determinista de un Bus = lineId * BUS_ID_STRIDE + ordinal. Replicado aquí
// porque `busId`/`BUS_ID_STRIDE` son privados en `step.ts`; es la convención de
// ids ACTUAL que la preservación debe fijar (ver `createBusesForLine`).
const BUS_ID_STRIDE = 1000;
function busId(lineId: number, ordinal: number): number {
  return lineId * BUS_ID_STRIDE + ordinal;
}

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES. Todo par
// consecutivo es una Avenida real y nunca se repite la Estación inmediatamente
// anterior ni una ya visitada (un camino no revisita Estaciones).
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

// ¿Existe Avenida (no dirigida) u-v en el mapa?
function isAvenue(map: GameMap, u: number, v: number): boolean {
  const neighbors = map.adjacency.get(u) ?? [];
  return neighbors.some((e) => e.to === v);
}

// Buses de una Línea ordenados por su `index` global (orden de creación).
function busesOfLineOrdered(buses: readonly SimBus[], lineId: number): SimBus[] {
  return buses.filter((b) => b.line === lineId).sort((a, b) => a.index - b.index);
}

// =====================================================================
// Property 2 (parte 1): Buses iniciales inalterados (Validates: Req 3.1)
// =====================================================================
//
// Para 1-3 Líneas (caminos, y algún ciclo) pasadas DIRECTAMENTE a `createGame`,
// cada Línea de n Estaciones recibe exactamente `busesFor(n)` Buses, con:
//   - ids `busId(line.id, ordinal)` para ordinal en [0, busesFor(n));
//   - geometría CAMINO: el i-ésimo Bus (1-based, por index) sale de la primera
//     Estación (dir +1) si i es impar y de la última (dir -1) si i es par;
//   - geometría CICLO: todos salen de la primera Estación con dir +1;
//   - progress = 0 (recién creados).
// Se observa sobre el estado recién creado y, de nuevo, tras `step(state, 0)`
// (que no avanza: dt ≤ 0 devuelve el estado sin cambios), para fijar que un
// avance nulo tampoco altera los Buses iniciales.

const initialLinesArb = arbitraryValidMap({
  minStations: 5,
  maxStations: 20,
  maxStages: 3,
}).chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: fc.nat({ max: 1_000_000 }),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 14 }),
        // Intento de cerrar en ciclo (solo se aplica si es un ciclo válido).
        tryClose: fc.boolean(),
      }),
      { minLength: 1, maxLength: 3 },
    ),
  }),
);

// Verifica la geometría/ids/conteo de los Buses iniciales de `line` en `state`.
function assertInitialBuses(state: GameState, line: Line): void {
  const n = line.stations.length;
  const expectedCount = busesFor(n);
  const buses = busesOfLineOrdered(state.buses, line.id);

  // Conteo = busesFor(n) (Req 3.1 / Req 16.7).
  expect(busesFor(n)).toBe(1 + Math.floor(n / 5)); // sanidad de la fórmula.
  expect(buses.length).toBe(expectedCount);

  // ids deterministas: ordinal 0..count-1 ⇒ busId(line.id, ordinal).
  const expectedIds = Array.from({ length: expectedCount }, (_, k) => busId(line.id, k)).sort(
    (a, b) => a - b,
  );
  const actualIds = buses.map((b) => b.id).sort((a, b) => a - b);
  expect(actualIds).toEqual(expectedIds);

  // Todos activos y en reposo inicial (progress 0) y de la Línea correcta.
  const first = line.stations[0];
  const last = line.stations[n - 1];
  buses.forEach((bus, idx) => {
    expect(bus.line).toBe(line.id);
    expect(bus.status).toBe('active');
    expect(bus.progress).toBe(0);

    if (line.closed) {
      // CICLO: todos desde la primera Estación con sentido directo (+1).
      expect(bus.from).toBe(first);
      expect(bus.direction).toBe(1);
    } else {
      // CAMINO: alternancia de Puntas por paridad (1-based).
      const i = idx + 1;
      if (i % 2 === 1) {
        expect(bus.from).toBe(first);
        expect(bus.direction).toBe(1);
      } else {
        expect(bus.from).toBe(last);
        expect(bus.direction).toBe(-1);
      }
    }
  });
}

describe('Property 2 — Preservación: Buses iniciales inalterados (Task 2) — Validates: Requirements 3.1', () => {
  it('createGame crea busesFor(n) Buses por Línea inicial con ids busId(line.id, ordinal) y geometría CAMINO/CICLO actual', () => {
    fc.assert(
      fc.property(initialLinesArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);

        // 1-3 Líneas con ids distintos; se cierran en ciclo solo si es válido.
        const lines: Line[] = lineSpecs
          .map((spec, i) => {
            const path = buildPath(map, i, spec.startSeed, spec.stepSeeds);
            const seq = path.stations;
            const canClose =
              spec.tryClose && seq.length >= 3 && isAvenue(map, seq[seq.length - 1], seq[0]);
            return canClose ? { ...path, closed: true } : path;
          })
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const state = createGame(seed, map, lines);

        // El total de Buses es la suma de busesFor(n) de cada Línea (no hay
        // Buses de Líneas no presentes).
        let total = 0;
        for (const line of lines) {
          assertInitialBuses(state, line);
          total += busesFor(line.stations.length);
        }
        expect(state.buses.length).toBe(total);

        // Un avance nulo (dt ≤ 0 no avanza) no altera los Buses iniciales.
        const sameState = step(state, 0);
        for (const line of lines) assertInitialBuses(sameState, line);
        expect(sameState.buses.length).toBe(total);
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// =====================================================================
// Property 2 (parte 2): Retirada inalterada — la Línea borrada NO gana Buses
// (Validates: Req 3.2)
// =====================================================================
//
// Observación complementaria a Property 22 (`step.retire.property.test.ts`),
// enfocada en "no gana Buses": sobre una partida con 1-2 Líneas iniciales, se
// borra una Línea viva con `delete`; tras aplicar la edición (un `step`), esa
// Línea entra en `retiring` y el nº de Buses que le corresponden NO aumenta
// respecto al que tenía antes del borrado (y nunca supera `busesFor(n)`). Al
// avanzar el Tiempo_de_Juego, sus Buses solo pueden MENGUAR (se retiran), jamás
// crecer: su cupo se gestiona igual que hoy.

const retireCaseArb = arbitraryValidMap({
  minStations: 6,
  maxStations: 14,
  minStages: 2,
  maxStages: 4,
}).chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: fc.integer({ min: 0, max: 1_000_000 }),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 8 }),
      }),
      { minLength: 1, maxLength: 2 },
    ),
    // dt previos al borrado (dejan Buses en tránsito).
    warmupDts: fc.array(fc.double({ min: 0.05, max: 2, noNaN: true }), {
      minLength: 0,
      maxLength: 6,
    }),
    // dt posteriores al borrado (ejercitan la retirada).
    afterDts: fc.array(fc.double({ min: 0.05, max: 2, noNaN: true }), {
      minLength: 1,
      maxLength: 8,
    }),
  }),
);

function countBusesOfLine(state: GameState, lineId: number): number {
  return state.buses.filter((b) => b.line === lineId).length;
}

describe('Property 2 — Preservación: la Línea borrada pasa a retiring y NO gana Buses (Task 2) — Validates: Requirements 3.2', () => {
  it('tras delete, la Línea entra en retiring y su nº de Buses nunca aumenta (solo mengua al retirarse)', () => {
    fc.assert(
      fc.property(retireCaseArb, ({ data, seed, lineSpecs, warmupDts, afterDts }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const targetId = lines[0].id;
        const expectedCap = busesFor(lines[0].stations.length);

        let state = createGame(seed, map, lines);
        // La Línea objetivo arranca con exactamente busesFor(n) Buses.
        expect(countBusesOfLine(state, targetId)).toBe(expectedCap);

        // Calentamiento: los Buses se ponen en tránsito.
        for (const dt of warmupDts) state = step(state, dt);
        const busesBeforeDelete = countBusesOfLine(state, targetId);
        // Durante el juego normal, una Línea viva no excede su cupo.
        expect(busesBeforeDelete).toBeLessThanOrEqual(expectedCap);

        // Borra la Línea y aplica la edición con un step.
        state = queueEdit(state, { type: 'delete', line: targetId });
        state = step(state, afterDts[0]);

        // Si la Línea aún tiene algún Bus, está en `retiring`; si ya no tiene
        // Buses, el motor libera su cupo (pruneEmptyRetiring) y la saca de
        // `retiring`. En cualquier caso NO debe ganar Buses nuevos.
        const busesAfterDelete = countBusesOfLine(state, targetId);
        if (busesAfterDelete > 0) {
          expect(state.retiring).toContain(targetId);
        }
        expect(busesAfterDelete).toBeLessThanOrEqual(busesBeforeDelete);

        // Al seguir avanzando, los Buses de la Línea borrada solo pueden
        // MENGUAR (se retiran), jamás crecer; y nunca superan el cupo original.
        let prevCount = busesAfterDelete;
        for (let i = 1; i < afterDts.length; i++) {
          state = step(state, afterDts[i]);
          const now = countBusesOfLine(state, targetId);
          expect(now).toBeLessThanOrEqual(prevCount);
          expect(now).toBeLessThanOrEqual(expectedCap);
          prevCount = now;
        }
      }),
      { numRuns: 150 },
    );
  }, 60_000);
});

// =====================================================================
// Property 2 (parte 3): `evaluate` final inalterado (Validates: Req 3.4)
// =====================================================================
//
// La evaluación final de una partida con Líneas iniciales no cambia: `evaluate`
// es función pura de (P, map, k, lines). Se corre una partida reproducible
// (semilla fija + Líneas iniciales) hasta el desenlace y se observa que el
// `result` guardado por `finalize` coincide EXACTAMENTE, en (S*, S_H, r,
// Estrellas), con `evaluate(Pfinal, map, kFinal, lines)` calculado en frío (línea
// base a preservar). Además, dos llamadas a `evaluate` con el mismo input dan el
// mismo resultado (sin estado oculto). Alineado con `step.score.property.test.ts`.

function runToEnd(seed: number, map: GameMap, lines: Line[]): GameState {
  let state = createGame(seed, map, lines);
  const dt = 5; // s por llamada; el motor subdivide a ≤ 0,1 s.
  const maxTime = GAME_DURATION + 50;
  while (state.outcome === 'playing' && state.time < maxTime) {
    state = step(state, dt);
  }
  return state;
}

// Reconstruye el P que usó `finalize`: los Pasajeros de la partida completa
// aparecidos hasta `time`. `generatePassengers` es determinista, independiente
// de las Líneas y prefijo-consistente, así que este filtrado reproduce
// `state.passengers`.
function passengersUpTo(seed: number, map: GameMap, time: number): Passenger[] {
  // Mismo calendario estación-por-estación que usa `createGame` al construir el
  // Schedule; sin él, P en frío quedaría desincronizado del P simulado y S*/sH
  // diferirían (los Pasajeros nacen con otro calendario de aparición).
  const schedule = buildSchedule(map, map.stageCount, buildStationRevealTimes(map));
  const all = generatePassengers(seed, map, schedule);
  return all.filter((p) => p.appearsAt <= time);
}

interface ScoreView {
  sStar: number;
  sH: number;
  r: number;
  stars: number;
}
function scoreView(result: EvalResult): ScoreView {
  return { sStar: result.sStar, sH: result.sH, r: result.r, stars: result.stars };
}

const evalCaseArb = arbitraryValidMap({ minStations: 6, maxStations: 14, maxStages: 3 }).chain(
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

describe('Property 2 — Preservación: evaluate final inalterado (Task 2) — Validates: Requirements 3.4', () => {
  it('el result de finalize coincide con evaluate(Pfinal, map, kFinal, lines) en frío (línea base a preservar)', () => {
    fc.assert(
      fc.property(evalCaseArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const stateFinal = runToEnd(seed, map, lines);
        fc.pre(stateFinal.outcome !== 'playing');
        expect(stateFinal.result).toBeDefined();
        const simResult = stateFinal.result as EvalResult;

        const kFinal = stateFinal.stage;
        const Pfinal = passengersUpTo(seed, map, stateFinal.time);
        const coldResult = evaluate(Pfinal, map, kFinal, lines, DEFAULT_THRESHOLDS);

        // El puntaje final NO depende de haber simulado: es la línea base que el
        // arreglo (que solo crea Buses) no debe alterar.
        expect(scoreView(coldResult)).toStrictEqual(scoreView(simResult));
      }),
      { numRuns: 120 },
    );
  }, 120_000);

  it('evaluate no tiene estado: dos llamadas con el mismo (P, map, k, lines) dan idéntico resultado', () => {
    fc.assert(
      fc.property(evalCaseArb, ({ data, seed, lineSpecs }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const k = Math.min(map.stageCount, 1 + (seed % map.stageCount));
        const P = passengersUpTo(seed, map, GAME_DURATION);

        const a = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS);
        const b = evaluate(P, map, k, lines, DEFAULT_THRESHOLDS);

        expect(scoreView(a)).toStrictEqual(scoreView(b));
        expect(a.optimalPaths.length).toBe(b.optimalPaths.length);
        expect(a.optimalPaths.length).toBe(P.length);
      }),
      { numRuns: 120 },
    );
  }, 60_000);
});

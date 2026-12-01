// core/sim/step.movement.property.test.ts — Pruebas de propiedad del movimiento
// del motor de simulación (Task 11.4).
//
// **Property 20: Número de Buses**              — **Validates: Requirements 16.7**
// **Property 21: Estación de salida de los Buses** — **Validates: Requirements 16.5, 16.6**
// **Property 23: Simulación determinista**      — **Validates: Requirements 16.42**
// **Property 28: Progreso en los ciclos**       — **Validates: Requirements 16.36, 16.39**
//
// _Requirements: 16.5, 16.6, 16.7, 16.36, 16.39, 16.42_
//
// GENERACIÓN DE LÍNEAS VÁLIDAS (local, como en expanded/lines.property.test):
// se parte de un MapData de `arbitraryValidMap`, se carga con `loadMap` (siempre
// `ok: true`) y cada Línea es un CAMINO que recorre Avenidas EXISTENTES. La
// Línea se construye como una caminata aleatoria por `map.adjacency` evitando
// volver a la Estación inmediatamente anterior, de modo que todo par consecutivo
// es una Avenida real (Req 15) y no hay Estaciones consecutivas repetidas. Para
// los ciclos (Property 28) se cierra el camino solo cuando la última y la
// primera Estación están unidas por una Avenida y n ≥ 3.
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeout holgado.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData } from '../map';
import type { Line } from '../expanded';
import {
  createGame,
  queueEdit,
  step,
  busesFor,
  BUS_SPEED,
  type GameState,
  type SimBus,
  type SimPassenger,
} from './step';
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
// anterior, por lo que no hay Estaciones consecutivas iguales.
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
    // Evita repetir una Estación ya presente (un camino no revisita Estaciones).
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

// Peso de la Avenida u-v (asume que existe).
function avenueWeight(map: GameMap, u: number, v: number): number {
  const neighbors = map.adjacency.get(u) ?? [];
  const edge = neighbors.find((e) => e.to === v);
  return edge?.w ?? Infinity;
}

// =====================================================================
// Property 20: Número de Buses (Validates: Req 16.7)
// =====================================================================
//
// Para una Línea de n Estaciones (n ≥ 2), el nº de Buses activos de esa Línea en
// el estado inicial (`createGame`) es `busesFor(n) = 1 + ⌊n/5⌋`. Se genera UNA
// Línea-camino de tamaño variado y se cuentan sus Buses por id de Línea.

const singlePathArb = arbitraryValidMap({ minStations: 4, maxStations: 20, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      startSeed: fc.nat({ max: 100_000 }),
      // Hasta 18 pasos -> caminos de 1 a ~19 Estaciones; filtramos n ≥ 2.
      stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 18 }),
      seed: fc.nat({ max: 1_000_000 }),
    }),
);

describe('Property 20: Número de Buses (Task 11.4) — Validates: Requirements 16.7', () => {
  it('createGame crea exactamente 1 + ⌊n/5⌋ Buses para una Línea de n Estaciones', () => {
    fc.assert(
      fc.property(singlePathArb, ({ data, startSeed, stepSeeds, seed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);
        const n = line.stations.length;
        fc.pre(n >= 2); // una Línea tiene al menos 2 Estaciones.

        const state = createGame(seed, map, [line]);
        const busesOfLine = state.buses.filter((b) => b.line === 0);

        const expected = 1 + Math.floor(n / 5);
        expect(busesFor(n)).toBe(expected); // sanidad de la fórmula.
        expect(busesOfLine.length).toBe(expected);
        // Todos arrancan activos (ningún Bus_en_Retirada en el estado inicial).
        expect(busesOfLine.every((b) => b.status === 'active')).toBe(true);
      }),
      { numRuns: 200 },
    );
  }, 30_000);

  it('con varias Líneas, cada una aporta 1 + ⌊n/5⌋ Buses y el total es la suma', () => {
    const multiArb = arbitraryValidMap({ minStations: 5, maxStations: 20, maxStages: 3 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          lineSpecs: fc.array(
            fc.record({
              startSeed: fc.nat({ max: 100_000 }),
              stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 12 }),
            }),
            { minLength: 1, maxLength: 4 },
          ),
          seed: fc.nat({ max: 1_000_000 }),
        }),
    );

    fc.assert(
      fc.property(multiArb, ({ data, lineSpecs, seed }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const state = createGame(seed, map, lines);

        let total = 0;
        for (const line of lines) {
          const count = state.buses.filter((b) => b.line === line.id).length;
          expect(count).toBe(1 + Math.floor(line.stations.length / 5));
          total += count;
        }
        expect(state.buses.length).toBe(total);
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// =====================================================================
// Property 21: Estación de salida de los Buses (Validates: Req 16.5, 16.6)
// =====================================================================
//
// CAMINO: el i-ésimo Bus (1-based, en orden de index global) sale de la primera
// Estación si i es impar y de la última si i es par; su `direction` inicial es
// +1 (impar) o -1 (par).
// CICLO: todos los Buses salen de la primera Estación con `direction = +1`.

// Ordena los Buses de una Línea por su `index` global (orden de creación).
function busesOfLineOrdered(buses: readonly SimBus[], lineId: number): SimBus[] {
  return buses.filter((b) => b.line === lineId).sort((a, b) => a.index - b.index);
}

describe('Property 21: Estación de salida de los Buses (Task 11.4) — Validates: Requirements 16.5, 16.6', () => {
  it('en un camino, los Buses impares salen de la primera Estación y los pares de la última', () => {
    fc.assert(
      fc.property(singlePathArb, ({ data, startSeed, stepSeeds, seed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);
        const n = line.stations.length;
        fc.pre(n >= 2);

        const state = createGame(seed, map, [line]);
        const buses = busesOfLineOrdered(state.buses, 0);
        const first = line.stations[0];
        const last = line.stations[n - 1];

        buses.forEach((bus, idx) => {
          const i = idx + 1; // 1-based
          if (i % 2 === 1) {
            // Impar: sale de la primera Estación con sentido directo (+1).
            expect(bus.from).toBe(first);
            expect(bus.direction).toBe(1);
          } else {
            // Par: sale de la última Estación con sentido inverso (-1).
            expect(bus.from).toBe(last);
            expect(bus.direction).toBe(-1);
          }
          // Recién creado: aún no ha avanzado dentro de su primera Avenida.
          expect(bus.progress).toBe(0);
        });
      }),
      { numRuns: 200 },
    );
  }, 30_000);

  it('en un ciclo, todos los Buses salen de la primera Estación con sentido directo', () => {
    // Construye un camino y lo cierra solo si forma un ciclo válido (n ≥ 3 y la
    // última Estación está unida por Avenida con la primera).
    const cycleArb = arbitraryValidMap({ minStations: 6, maxStations: 20, maxStages: 3 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 2, maxLength: 14 }),
          seed: fc.nat({ max: 1_000_000 }),
        }),
    );

    fc.assert(
      fc.property(cycleArb, ({ data, startSeed, stepSeeds, seed }) => {
        const map = loadOrThrow(data);
        const path = buildPath(map, 0, startSeed, stepSeeds);
        const seq = path.stations;
        const n = seq.length;
        // Un ciclo exige n ≥ 3 y Avenida de cierre última-primera.
        fc.pre(n >= 3 && isAvenue(map, seq[n - 1], seq[0]));

        const cycle: Line = { ...path, closed: true };
        const state = createGame(seed, map, [cycle]);
        const buses = busesOfLineOrdered(state.buses, 0);
        const first = seq[0];

        expect(buses.length).toBe(1 + Math.floor(n / 5));
        for (const bus of buses) {
          expect(bus.from).toBe(first);
          expect(bus.direction).toBe(1);
          expect(bus.progress).toBe(0);
        }
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// =====================================================================
// Property 23: Simulación determinista (Validates: Req 16.42)
// =====================================================================
//
// Para la misma Semilla, mismas Líneas, misma secuencia de dt y de ediciones en
// los mismos instantes, dos corridas de `step` producen el mismo estado final.
// Se compara una vista serializable (buses/pasajeros ordenados por id).

// Vista canónica y serializable de un GameState: ordena buses por id y
// pasajeros por id; incluye lo observable del avance del motor.
interface BusView {
  id: number;
  line: number;
  status: string;
  from: number;
  to: number;
  progress: number;
  direction: number;
  onboard: number[];
}
interface PassengerView {
  id: number;
  status: string;
  at: number | null;
  bus: number | null;
  route: { nextStation: number; line: number } | null;
}
interface StateView {
  time: number;
  stage: number;
  delivered: number;
  outcome: string;
  retiring: number[];
  lineIds: number[];
  buses: BusView[];
  passengers: PassengerView[];
}

function viewOf(state: GameState): StateView {
  const buses: BusView[] = state.buses
    .map((b: SimBus) => ({
      id: b.id,
      line: b.line,
      status: b.status,
      from: b.from,
      to: b.to,
      progress: b.progress,
      direction: b.direction,
      onboard: [...b.onboard].sort((a, c) => a - c),
    }))
    .sort((a, b) => a.id - b.id);
  const passengers: PassengerView[] = state.passengers
    .map((p: SimPassenger) => ({
      id: p.id,
      status: p.status,
      at: p.at,
      bus: p.bus,
      route: p.route ? { nextStation: p.route.nextStation, line: p.route.line } : null,
    }))
    .sort((a, b) => a.id - b.id);
  return {
    time: state.time,
    stage: state.stage,
    delivered: state.delivered,
    outcome: state.outcome,
    retiring: [...state.retiring].sort((a, b) => a - b),
    lineIds: state.lines.map((l) => l.id).sort((a, b) => a - b),
    buses,
    passengers,
  };
}

// Una edición programada en un instante (índice de paso) de la secuencia.
interface ScheduledEdit {
  atStep: number;
  lineId: number; // Línea a borrar (determinista: delete de una Línea existente)
}

// Corre una partida: `dtSeq` pasos; antes de cada paso aplica las ediciones
// programadas para ese índice (determinista).
function runDeterministic(
  seed: number,
  map: GameMap,
  lines: Line[],
  dtSeq: readonly number[],
  edits: readonly ScheduledEdit[],
): GameState {
  let state = createGame(seed, map, lines);
  for (let i = 0; i < dtSeq.length; i++) {
    for (const e of edits) {
      if (e.atStep === i) state = queueEdit(state, { type: 'delete', line: e.lineId });
    }
    state = step(state, dtSeq[i]);
  }
  return state;
}

describe('Property 23: Simulación determinista (Task 11.4) — Validates: Requirements 16.42', () => {
  it('dos corridas con la misma entrada producen el mismo estado final', () => {
    const detArb = arbitraryValidMap({ minStations: 6, maxStations: 16, maxStages: 3 }).chain(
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
          // Secuencia de dt (cada uno en (0, 0.3]); 20..60 pasos.
          dtSeq: fc.array(fc.double({ min: 0.02, max: 0.3, noNaN: true }), {
            minLength: 20,
            maxLength: 60,
          }),
          // Instantes (índices de paso) para programar ediciones.
          editSteps: fc.array(fc.nat({ max: 50 }), { minLength: 0, maxLength: 3 }),
        }),
    );

    fc.assert(
      fc.property(detArb, ({ data, seed, lineSpecs, dtSeq, editSteps }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        // Ediciones: borrar Líneas existentes en instantes fijos (deterministas).
        // Cada editStep borra la Línea (step % nºLíneas); el delete sobre una
        // Línea ya retirada es idempotente, así que no rompe el determinismo.
        const edits: ScheduledEdit[] = editSteps.map((s) => ({
          atStep: s % dtSeq.length,
          lineId: lines[s % lines.length].id,
        }));

        const a = runDeterministic(seed, map, lines, dtSeq, edits);
        const b = runDeterministic(seed, map, lines, dtSeq, edits);

        // La misma entrada DEBE producir estados finales estructuralmente iguales.
        expect(viewOf(a)).toStrictEqual(viewOf(b));
      }),
      { numRuns: 120 },
    );
  }, 60_000);
});

// =====================================================================
// Property 28: Progreso en los ciclos (Validates: Req 16.36, 16.39)
// =====================================================================
//
// En un ciclo con UN Bus, un Pasajero a bordo cuya Ruta sigue usando esa Línea
// llega a la Estación donde baja (Transbordo o destino) en a lo sumo una vuelta
// completa del ciclo. La vuelta mide `sum(pesos del ciclo) / BUS_SPEED` segundos;
// el Pasajero debe bajar o ser entregado antes de 1 vuelta + epsilon.
//
// Diseño del caso para que la Ruta del Pasajero use el ciclo: se toma una Línea
// en ciclo (única Línea, sin transbordos posibles) y un Pasajero cuyo Tipo
// objetivo es el de ALGUNA Estación del ciclo DISTINTA de su origen. Como el
// ciclo pasa por todas sus Estaciones, la Ruta en H del Pasajero usa esa Línea y
// la única bajada posible es la entrega en su Estación de destino.

describe('Property 28: Progreso en los ciclos (Task 11.4) — Validates: Requirements 16.36, 16.39', () => {
  it('un Pasajero a bordo de un Bus de ciclo llega a su bajada en ≤ una vuelta', () => {
    const cycleTripArb = arbitraryValidMap({ minStations: 6, maxStations: 16, maxStages: 3 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 3, maxLength: 12 }),
          seed: fc.nat({ max: 1_000_000 }),
          // Elige qué Estación del ciclo es el destino y en cuál arranca el Pasajero.
          targetSeed: fc.nat({ max: 100_000 }),
          originSeed: fc.nat({ max: 100_000 }),
        }),
    );

    fc.assert(
      fc.property(
        cycleTripArb,
        ({ data, startSeed, stepSeeds, seed, targetSeed, originSeed }) => {
          const map = loadOrThrow(data);
          const path = buildPath(map, 0, startSeed, stepSeeds);
          const seq = path.stations;
          const n = seq.length;
          // Ciclo válido: n ≥ 3 y Avenida de cierre última-primera.
          fc.pre(n >= 3 && isAvenue(map, seq[n - 1], seq[0]));

          const cycle: Line = { ...path, closed: true };

          // El tipo de cada Estación del ciclo.
          const typeAt = (st: number) => map.stations.get(st)?.type;

          // Origen del Pasajero: una Estación del ciclo.
          const originIdx = originSeed % n;
          const origin = seq[originIdx];
          const originType = typeAt(origin);
          if (originType === undefined) return;

          // Destino: una Estación del ciclo de Tipo distinto al del origen.
          // (Así hay un viaje real: el Pasajero no está ya en su Tipo.)
          const distinctTargets = seq.filter((st) => typeAt(st) !== originType);
          fc.pre(distinctTargets.length > 0);
          const targetType = typeAt(distinctTargets[targetSeed % distinctTargets.length]);
          if (targetType === undefined) return;

          // Longitud de una vuelta completa del ciclo (suma de Pesos), en s.
          let lap = 0;
          for (let i = 0; i < n; i++) {
            const u = seq[i];
            const v = seq[(i + 1) % n];
            if (!isAvenue(map, u, v)) return; // no debería pasar (camino + cierre).
            lap += avenueWeight(map, u, v);
          }
          const lapSeconds = lap / BUS_SPEED;

          // Estado inicial con UN solo Bus en el ciclo: nos quedamos con el Bus
          // de menor index y descartamos el resto para controlar el recorrido.
          let state = createGame(seed, map, [cycle]);
          const buses = busesOfLineOrdered(state.buses, 0);
          fc.pre(buses.length >= 1);
          const theBus = buses[0];

          // Inyecta un Pasajero A BORDO de ese Bus, con destino `targetType`.
          const rider: SimPassenger = {
            id: 777,
            origin,
            type: targetType,
            status: 'onboard',
            at: null,
            bus: theBus.id,
            omega: 0,
            route: null,
          };
          state = {
            ...state,
            buses: [{ ...theBus, onboard: [777] }],
            passengers: [rider],
          };

          // Avanza en pasos finos hasta una vuelta + epsilon. El Pasajero debe
          // dejar de estar 'onboard' (entregado, o bajado para Transbordo) antes.
          const dt = 0.05;
          const horizon = lapSeconds + 1; // 1 s de margen (1 vuelta + epsilon).
          const maxSteps = Math.ceil(horizon / dt);

          let leftBoard = false;
          for (let i = 0; i < maxSteps; i++) {
            state = step(state, dt);
            const p = state.passengers.find((x) => x.id === 777);
            if (p === undefined || p.status !== 'onboard') {
              leftBoard = true;
              break;
            }
          }

          // En a lo sumo una vuelta (+ epsilon) el Pasajero llegó a su bajada.
          expect(leftBoard).toBe(true);
          // Y acabó entregado (único destino posible en este ciclo de 1 Línea)
          // o esperando tras bajar: nunca sigue a bordo.
          const final = state.passengers.find((x) => x.id === 777);
          expect(final?.status === 'delivered' || final?.status === 'waiting').toBe(true);
        },
      ),
      { numRuns: 120 },
    );
  }, 60_000);
});

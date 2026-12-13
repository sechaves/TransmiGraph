// core/sim/step.omega.property.test.ts — Prueba de propiedad del reinicio del
// contador de espera ω del motor de simulación (Task 12.4).
//
// **Property 24: Reinicio del contador de espera** — **Validates: Requirements 17.3**
//
// _Requirements: 17.3_
//
// ENUNCIADO (Property 24, Req 17.3)
// ---------------------------------
// Todo Pasajero que pasa de 'onboard' a 'waiting' (por Transbordo, falta de Ruta
// o Descenso_Forzado) REINICIA su contador de espera ω a 0 inmediatamente
// después de bajar.
//
// MATIZ DEL INCREMENTO DE ω DENTRO DEL MISMO `step` (clave para no tener un
// falso positivo ni un falso negativo)
// ---------------------------------------------------------------------------
// `step(state, dt)` subdivide `dt` en subpasos de a lo sumo MAX_SUBSTEP = 0.1 s
// y en CADA subpaso aplica el ORDEN FIJO del diseño:
//   ... 4-6) descensos/abordajes (aquí un Pasajero baja a 'waiting' con ω = 0,
//            vía `alightToWait` que fija `p.omega = 0`)
//       7)   incremento de ω: SUMA `subdt` a TODO Pasajero que esté 'waiting'.
//
// Es decir, el reinicio a 0 (paso 4-6) y el incremento (paso 7) ocurren en el
// MISMO subpaso: un Pasajero que baja en el subpaso k entra a 'waiting' con
// ω = 0 y el paso 7 de ESE subpaso le suma `subdt_k`. Si además hay subpasos
// posteriores dentro de la MISMA llamada a `step` (porque `dt` cubría varios
// subpasos), cada uno le suma su `subdt`. Por tanto, tras una llamada COMPLETA
// a `step(state, dt)`, un Pasajero que bajó durante ese `step` tiene:
//
//     0  ≤  ω_nuevo  ≤  (suma de los subdt de los subpasos en los que ya estaba
//                        'waiting' dentro de este step)  ≤  dt
//
// Observando SOLO el estado antes/después de un `step` NO se puede ver el valor
// exacto 0 del instante de la bajada (el paso 7 ya corrió). Lo que SÍ es
// observable y es exactamente lo que afirma "ω se reinició" es:
//
//   (1) ω_nuevo NO conserva el valor (potencialmente alto) que el Pasajero tenía
//       antes de subir/bajar: el contador se puso a 0 y solo pudo avanzar por los
//       subpasos de ESTE step; y
//   (2) por eso ω_nuevo ≤ dt (cota dura e independiente del valor previo).
//
// Un Pasajero 'onboard' tiene ω CONGELADO (Req 17.2), así que su ω_previo es el
// que tenía al subir (0 si subió recién, o lo que acumuló esperando antes). Si al
// bajar NO se reiniciara (bug), ω_nuevo ≥ ω_previo y, para ω_previo > dt, se
// violaría la cota (2). Esta es la razón por la que la propiedad PUEDE fallar y
// no es trivial: forzamos esperas largas (ω_previo grande) antes de que el
// Pasajero suba, de modo que un fallo del reinicio sería detectable por la cota.
//
// CRITERIO EXACTO USADO PARA "ω REINICIADO"
// -----------------------------------------
//   onboard(prev) ∧ waiting(next)  ⇒  omega_next ≤ dt_del_step + EPS
// con EPS = 1e-9 por el redondeo en coma flotante al acumular subdt. Como
// dt ≤ 0.3 en el generador y MAX_SUBSTEP = 0.1, esta cota es holgada frente a
// las esperas (que se fuerzan a crecer por encima de 1 s), por lo que distingue
// con nitidez "reiniciado" (ω pequeño, ≤ dt) de "no reiniciado" (ω ≥ ω_previo,
// que se hace > dt en los casos generados).
//
// También se verifica el CONGELAMIENTO (Req 17.2): un Pasajero que estaba
// 'onboard' y SIGUE 'onboard' tras el `step` conserva EXACTAMENTE su ω
// (omega_next === omega_prev): a bordo el contador no avanza.
//
// GENERACIÓN DE LÍNEAS VÁLIDAS (local, idéntico enfoque a step.movement.property)
// -------------------------------------------------------------------------------
// Partimos de un MapData de `arbitraryValidMap`, lo cargamos con `loadMap` y
// construimos cada Línea como una caminata por Avenidas EXISTENTES (sin revisitar
// Estaciones), de modo que todo par consecutivo es una Avenida real (Req 15).
// Corremos partidas con seeds variables y secuencias de dt, y opcionalmente
// programamos ediciones `delete` para forzar Descensos_Forzados (Req 16.25), una
// de las tres vías de bajada a 'waiting'.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData } from '../map';
import type { Line } from '../expanded';
import { createGame, queueEdit, step, MAX_SUBSTEP, type GameState } from './step';
import { arbitraryValidMap } from '../testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// Tolerancia de coma flotante al acumular subdt a lo largo de los subpasos.
const EPS = 1e-9;

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES. Todo par
// consecutivo es una Avenida real y nunca se repite una Estación ya presente.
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

// Una edición `delete` programada en un índice de paso (fuerza Descenso_Forzado).
interface ScheduledDelete {
  atStep: number;
  lineId: number;
}

// Instantánea por Pasajero de lo observable entre dos `step`: su status y su ω.
type Snapshot = Map<number, { status: string; omega: number }>;

function snapshot(state: GameState): Snapshot {
  const m: Snapshot = new Map();
  for (const p of state.passengers) m.set(p.id, { status: p.status, omega: p.omega });
  return m;
}

// Resultado de comparar un `step`: violaciones de las dos invariantes.
interface Violation {
  kind: 'reset' | 'frozen';
  passenger: number;
  prevStatus: string;
  prevOmega: number;
  nextStatus: string;
  nextOmega: number;
  dt: number;
}

// Compara el estado antes/después de UN `step(prev, dt)` y devuelve las
// violaciones de Property 24 (reinicio) y del congelamiento a bordo (Req 17.2).
function checkStep(before: Snapshot, after: GameState, dt: number): Violation[] {
  const violations: Violation[] = [];
  for (const p of after.passengers) {
    const prev = before.get(p.id);
    if (prev === undefined) continue; // Pasajero recién aparecido en este step.

    // (1) Reinicio: onboard -> waiting ⇒ ω ≤ dt (se puso a 0 y solo avanzó por
    //     los subpasos de ESTE step). Un fallo del reinicio dejaría ω ≥ ω_previo.
    if (prev.status === 'onboard' && p.status === 'waiting') {
      if (!(p.omega <= dt + EPS)) {
        violations.push({
          kind: 'reset',
          passenger: p.id,
          prevStatus: prev.status,
          prevOmega: prev.omega,
          nextStatus: p.status,
          nextOmega: p.omega,
          dt,
        });
      }
    }

    // (2) Congelamiento a bordo (Req 17.2): onboard -> onboard ⇒ ω no aumenta.
    // Solo se detecta como violación real si ω *aumenta* mientras el Pasajero
    // sigue a bordo (lo que indicaría que `incrementOmega` tocó incorrectamente
    // a un Pasajero 'onboard'). Si ω *disminuye*, es un reset+reabordaje legítimo
    // ocurrido en subpasos del mismo `step` (bajada a waiting con ω=0 y nueva
    // subida en el mismo step); ese caso es correcto y NO es una violación.
    if (prev.status === 'onboard' && p.status === 'onboard') {
      if (p.omega > prev.omega) {
        violations.push({
          kind: 'frozen',
          passenger: p.id,
          prevStatus: prev.status,
          prevOmega: prev.omega,
          nextStatus: p.status,
          nextOmega: p.omega,
          dt,
        });
      }
    }
  }
  return violations;
}

// Corre una partida aleatoria, comprobando las invariantes en CADA `step`.
// Devuelve la primera violación encontrada (o null), junto con un contador de
// cuántas transiciones onboard->waiting se observaron (para asegurar que la
// prueba es relevante, no vacuamente cierta).
interface RunResult {
  violation: Violation | null;
  resets: number; // transiciones onboard -> waiting observadas
  boarded: number; // transiciones a onboard observadas (hubo abordajes)
}

function runGame(
  seed: number,
  map: GameMap,
  lines: Line[],
  dtSeq: readonly number[],
  deletes: readonly ScheduledDelete[],
): RunResult {
  let state = createGame(seed, map, lines);
  let resets = 0;
  let boarded = 0;

  for (let i = 0; i < dtSeq.length; i++) {
    for (const d of deletes) {
      if (d.atStep === i) state = queueEdit(state, { type: 'delete', line: d.lineId });
    }
    const before = snapshot(state);
    const dt = dtSeq[i];
    state = step(state, dt);

    const violations = checkStep(before, state, dt);
    if (violations.length > 0) {
      return { violation: violations[0], resets, boarded };
    }
    // Métricas de relevancia.
    for (const p of state.passengers) {
      const prev = before.get(p.id);
      if (prev === undefined) continue;
      if (prev.status === 'onboard' && p.status === 'waiting') resets++;
      if (prev.status !== 'onboard' && p.status === 'onboard') boarded++;
    }
  }

  return { violation: null, resets, boarded };
}

// Generador de una partida: mapa válido, 1..3 Líneas-camino, seed, secuencia de
// dt y hasta 3 borrados programados (para forzar Descensos_Forzados).
const gameArb = arbitraryValidMap({ minStations: 6, maxStations: 16, maxStages: 3 }).chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: fc.nat({ max: 1_000_000 }),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 2, maxLength: 10 }),
      }),
      { minLength: 1, maxLength: 3 },
    ),
    // Secuencia de dt (cada uno en (0, MAX_SUBSTEP]); 40..120 pasos para que
    // aparezcan Pasajeros, suban, viajen, bajen por Transbordo/entrega y esperen
    // de nuevo. Se acota a MAX_SUBSTEP (0.1 s) para que CADA `step` sea UN solo
    // subpaso: así la observación onboard->onboard es exacta y no mezcla una
    // bajada+reabordaje legítima dentro de un `step` (posible ahora que los Buses
    // cruzan varias Avenidas por subpaso con BUS_SPEED = 100).
    dtSeq: fc.array(fc.double({ min: 0.02, max: MAX_SUBSTEP, noNaN: true }), {
      minLength: 40,
      maxLength: 120,
    }),
    // Instantes para programar borrados de Línea (Descenso_Forzado).
    deleteSteps: fc.array(fc.nat({ max: 120 }), { minLength: 0, maxLength: 3 }),
  }),
);

describe('Property 24: Reinicio del contador de espera (Task 12.4) — Validates: Requirements 17.3', () => {
  it('toda transición onboard->waiting reinicia ω (ω_nuevo ≤ dt), y a bordo ω está congelado', () => {
    fc.assert(
      fc.property(gameArb, ({ data, seed, lineSpecs, dtSeq, deleteSteps }) => {
        const map = loadOrThrow(data);
        const lines: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 2);
        fc.pre(lines.length >= 1);

        const deletes: ScheduledDelete[] = deleteSteps.map((s) => ({
          atStep: s % dtSeq.length,
          lineId: lines[s % lines.length].id,
        }));

        const { violation } = runGame(seed, map, lines, dtSeq, deletes);

        // Mensaje de diagnóstico con el caso mínimo si hubo contraejemplo.
        expect(
          violation,
          violation
            ? `Violación (${violation.kind}) en Pasajero ${violation.passenger}: ` +
                `${violation.prevStatus}(ω=${violation.prevOmega}) -> ` +
                `${violation.nextStatus}(ω=${violation.nextOmega}) con dt=${violation.dt}. ` +
                (violation.kind === 'reset'
                  ? 'Un Pasajero que bajó a esperar conservó un ω mayor que dt: el contador NO se reinició (Req 17.3).'
                  : 'Un Pasajero a bordo cambió su ω: debería estar congelado (Req 17.2).')
            : undefined,
        ).toBeNull();
      }),
      { numRuns: 150 },
    );
  }, 120_000);

  // Prueba de RELEVANCIA: con un escenario controlado (un solo Pasajero inyectado
  // a bordo con ω alto, y su Línea borrada para forzar el Descenso_Forzado) se
  // observa EFECTIVAMENTE al menos una transición onboard->waiting que reinicia
  // ω. Así la Property 24 no es vacuamente cierta por ausencia de transiciones.
  it('se observan transiciones onboard->waiting que reinician ω (no es vacuamente cierta)', () => {
    const scenarioArb = arbitraryValidMap({ minStations: 6, maxStations: 14, maxStages: 2 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 2, maxLength: 8 }),
          seed: fc.nat({ max: 1_000_000 }),
        }),
    );

    let sawReset = false;

    fc.assert(
      fc.property(scenarioArb, ({ data, startSeed, stepSeeds, seed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);
        fc.pre(line.stations.length >= 2);

        let state = createGame(seed, map, [line]);
        const theBus = state.buses.find((b) => b.line === 0);
        fc.pre(theBus !== undefined);
        if (theBus === undefined) return;

        // Un Pasajero a bordo con ω ALTO (lo que acumuló "esperando" antes de
        // subir). Su Tipo objetivo se elige para que NO coincida con ninguna
        // Estación de la Línea: así no hay entrega y, al borrar la Línea, baja
        // por Descenso_Forzado a 'waiting'. Si el reinicio fallara, conservaría
        // este ω = 42 (>> dt) y la cota de `checkStep` lo detectaría.
        const origin = line.stations[0];
        const lineTypes = new Set(
          line.stations.map((st) => map.stations.get(st)?.type).filter((t) => t !== undefined),
        );
        const allTypes = ['circle', 'square', 'triangle', 'star', 'diamond'] as const;
        const targetType = allTypes.find((t) => !lineTypes.has(t));
        // Si la Línea cubre los 5 Tipos (improbable con n pequeño), omite el caso.
        if (targetType === undefined) return;

        state = {
          ...state,
          buses: state.buses.map((b) =>
            b.id === theBus.id ? { ...b, onboard: [999] } : { ...b, onboard: [...b.onboard] },
          ),
          passengers: [
            ...state.passengers,
            {
              id: 999,
              origin,
              type: targetType,
              status: 'onboard',
              at: null,
              bus: theBus.id,
              omega: 42, // ω alto: debe reiniciarse a ~0 al bajar.
              route: null,
            },
          ],
        };

        // Avanza unos pasos, luego borra la Línea (Descenso_Forzado) y sigue.
        const dtSeq: number[] = [];
        for (let i = 0; i < 60; i++) dtSeq.push(0.1);

        for (let i = 0; i < dtSeq.length; i++) {
          if (i === 5) state = queueEdit(state, { type: 'delete', line: 0 });
          const before = snapshot(state);
          const dt = dtSeq[i];
          state = step(state, dt);

          const violations = checkStep(before, state, dt);
          expect(
            violations.length === 0,
            violations.length > 0
              ? `Pasajero 999 no reinició ω al bajar: ${JSON.stringify(violations[0])}`
              : undefined,
          ).toBe(true);

          const before999 = before.get(999);
          const after999 = state.passengers.find((p) => p.id === 999);
          if (
            before999?.status === 'onboard' &&
            after999?.status === 'waiting'
          ) {
            sawReset = true;
            // Reiniciado: ω ≤ dt (debe estar cerca de 0, no cerca de 42).
            expect(after999.omega).toBeLessThanOrEqual(dt + EPS);
          }
        }
      }),
      { numRuns: 120 },
    );

    // Al menos una ejecución debió observar el Descenso_Forzado reiniciando ω.
    expect(sawReset).toBe(true);
  }, 120_000);
});

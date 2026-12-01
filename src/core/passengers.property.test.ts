// core/passengers.property.test.ts — Pruebas de propiedad de `passengers.ts`
// con fast-check (Task 4.2).
//
// Valida con fast-check (>= 100 casos por propiedad) los invariantes de la
// Generación de Pasajeros enunciados en design.md:
//
//   - Property 8:  P es determinista e independiente de las Líneas  (Req 8.3)
//   - Property 9:  P es prefijo-consistente                         (Req 8.11)
//   - Property 10: Pasajeros bien formados                          (Req 8.5, 8.6, 8.7)
//
// El generador `arbitraryValidMap` (src/core/testing/arbitraries.ts) produce
// MapData que SIEMPRE pasan `loadMap`; aquí los convertimos a GameMap con
// `loadMap` y generamos Pasajeros con `buildSchedule` + `generatePassengers`.
//
// Nota sobre la independencia de las Líneas (Property 8): la firma de
// `generatePassengers(seed, map, schedule)` NO recibe Líneas ni estado de
// partida, así que la independencia es ESTRUCTURAL (no hay forma de inyectar
// Líneas). La prueba comprueba el otro extremo observable: el determinismo,
// esto es, que dos llamadas idénticas producen listas idénticas.
//
// Cada prueba usa numRuns = 150 (>= 100) y un timeout explícito de 30 s: bajo
// la ejecución paralela del suite completo, 150 casos x todas las Etapas pueden
// superar el límite por defecto de 5 s de Vitest (no hay testTimeout global).
//
// _Requirements: 8.3, 8.5, 8.6, 8.7, 8.11_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type ShapeType } from './map';
import {
  buildSchedule,
  generatePassengers,
  type Passenger,
  type Schedule,
} from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

// Convierte un MapData válido en GameMap. El generador garantiza `ok: true`,
// pero si por algún motivo fallara, lanzamos para no enmascarar el problema.
function toGameMap(data: Parameters<typeof loadMap>[0]): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`arbitraryValidMap produjo un mapa inválido: ${result.error.code}`);
  }
  return result.map;
}

// Semillas enteras de 32 bits sin signo (el dominio de `mulberry32`).
const arbSeed = fc.integer({ min: 0, max: 0xffffffff });

// Mapas con varias Etapas para ejercitar horizontes intermedios y el final.
const arbMap = arbitraryValidMap({ minStations: 3, maxStations: 14, minStages: 2, maxStages: 5 });

// Igualdad campo a campo de dos Pasajeros.
function samePassenger(a: Passenger, b: Passenger): boolean {
  return (
    a.id === b.id &&
    a.origin === b.origin &&
    a.type === b.type &&
    a.appearsAt === b.appearsAt
  );
}

// --- Property 8: determinismo (independencia estructural de las Líneas) -----
describe('Property 8: P es determinista e independiente de las Líneas (Req 8.3)', () => {
  it('dos llamadas con los mismos (seed, map, schedule) dan listas idénticas (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);
        // Para cada Etapa válida k, dos llamadas deben coincidir exactamente.
        for (let k = 1; k <= map.stageCount; k++) {
          const schedule = buildSchedule(map, k);
          const a = generatePassengers(seed, map, schedule);
          const b = generatePassengers(seed, map, schedule);
          expect(a.length).toBe(b.length);
          for (let i = 0; i < a.length; i++) {
            expect(samePassenger(a[i], b[i])).toBe(true);
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30000);
});

// --- Property 9: prefijo-consistencia ---------------------------------------
describe('Property 9: P es prefijo-consistente (Req 8.11)', () => {
  it('para k_a < k_b, los Pasajeros con appearsAt < horizon_a coinciden (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);
        const m = map.stageCount;
        // El generador fuerza m >= 2, así que siempre hay un par k_a < k_b.
        for (let ka = 1; ka < m; ka++) {
          for (let kb = ka + 1; kb <= m; kb++) {
            const scheduleA = buildSchedule(map, ka);
            const scheduleB = buildSchedule(map, kb);
            const listA = generatePassengers(seed, map, scheduleA);
            const listB = generatePassengers(seed, map, scheduleB);

            // Prefijo definido por el horizonte de A. El horizonte de A es
            // SIEMPRE semiabierto (ka < m => kb <= m, y ka < kb <= m, por lo
            // que ka < m): el borde correcto es appearsAt < horizon_a.
            const horizonA = scheduleA.horizon;
            const prefixA = listA.filter((p) => p.appearsAt < horizonA);
            const prefixB = listB.filter((p) => p.appearsAt < horizonA);

            // Mismos Pasajeros (mismo largo y mismos campos en el mismo orden):
            // ambas listas vienen ordenadas con el mismo criterio determinista.
            expect(prefixB.length).toBe(prefixA.length);
            for (let i = 0; i < prefixA.length; i++) {
              expect(samePassenger(prefixA[i], prefixB[i])).toBe(true);
            }
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30000);
});

// --- Property 10: Pasajeros bien formados -----------------------------------
describe('Property 10: Pasajeros bien formados (Req 8.5, 8.6, 8.7)', () => {
  it('cada Pasajero tiene origen visible y Tipo válido distinto de τ(origen) (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);

        for (let k = 1; k <= map.stageCount; k++) {
          const schedule = buildSchedule(map, k);
          const passengers = generatePassengers(seed, map, schedule);

          for (const p of passengers) {
            const origin = map.stations.get(p.origin);
            // (a) El origen existe y es una Estación de V_k.
            expect(origin).toBeDefined();
            if (origin === undefined) continue;
            expect(origin.stage).toBeLessThanOrEqual(k);

            // (a') El origen es visible en p.appearsAt:
            //      revealTimes[stage-1] <= appearsAt.
            const originReveal = schedule.revealTimes[origin.stage - 1];
            expect(originReveal).toBeLessThanOrEqual(p.appearsAt);

            // Tipos presentes en las Estaciones_Visibles en p.appearsAt:
            // Estaciones de V_k ya reveladas (revealTimes[stage-1] <= appearsAt).
            const visibleTypes = visibleTypesAt(map, schedule, k, p.appearsAt);

            // (c) θ ≠ τ(origen).
            expect(p.type).not.toBe(origin.type);

            // (b) θ es un Tipo presente en alguna Estación_Visible en appearsAt.
            expect(visibleTypes.has(p.type)).toBe(true);
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30000);
});

// Reconstruye, desde el mapa y el schedule, el conjunto de Tipos presentes en
// las Estaciones_Visibles en el instante t: Estaciones de V_k cuya Etapa ya
// está revelada (revealTimes[stage-1] <= t).
function visibleTypesAt(
  map: GameMap,
  schedule: Schedule,
  k: number,
  t: number,
): Set<ShapeType> {
  const types = new Set<ShapeType>();
  for (const s of map.visibleAt(k)) {
    if (schedule.revealTimes[s.stage - 1] <= t) types.add(s.type);
  }
  return types;
}

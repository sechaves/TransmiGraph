// core/reference.incomplete.property.test.ts — Prueba de propiedad de la
// detección exacta de una Red_Referencia incompleta (Task 1.2).
//
// **Feature: optimo-referencia, Property 7: Referencia incompleta se detecta**
// **Validates: Requirements 4.1, 4.2**
//
// ENUNCIADO (Property 7)
// ----------------------
// Para toda Red_Referencia y todo conjunto de Pasajeros P,
// `unreachablePassengers(reference, map, P)` SHALL contar EXACTAMENTE los
// Pasajeros `p` para los que `playerDistToType(reference, map, p.origin, p.type)`
// es `Infinity`.
//
// GENERACIÓN DE LÍNEAS DE REFERENCIA
// ----------------------------------
// Se parte de un MapData de `arbitraryValidMap`, se carga con `loadMap` (siempre
// `ok: true`) y cada Línea de referencia es un CAMINO que recorre Avenidas
// EXISTENTES, construido como caminata aleatoria por `map.adjacency` sin volver a
// la Estación anterior ni revisitar Estaciones (mismo enfoque que
// `step.movement.property.test.ts` / `step.omega.property.test.ts`). Así todo par
// consecutivo es una Avenida real.
//
// Los Pasajeros se generan como pares `(origin, type)` con `origin` tomado del
// conjunto COMPLETO de Estaciones del mapa (no solo de las que cubre la
// referencia) y `type` cualquier Tipo, de modo que MUCHOS Pasajeros quedan sin
// ruta (origin fuera de la referencia) y otros sí la tienen: la prueba no es
// vacuamente cierta en ninguno de los dos extremos.
//
// fast-check corre numRuns ≥ 100.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type MapData, type ShapeType } from './map';
import type { Line } from './expanded';
import { playerDistToType } from './expanded';
import { unreachablePassengers } from './reference';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;
const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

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

// Generador de un escenario: mapa válido, 1..3 Líneas de referencia (caminos) y
// una lista de Pasajeros (origin del conjunto COMPLETO de Estaciones, type libre).
const scenarioArb = arbitraryValidMap({ minStations: 6, maxStations: 16, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      lineSpecs: fc.array(
        fc.record({
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 10 }),
        }),
        { minLength: 1, maxLength: 3 },
      ),
      passengerSpecs: fc.array(
        fc.record({
          originSeed: fc.nat({ max: 100_000 }),
          typeSeed: fc.nat({ max: SHAPE_TYPES.length - 1 }),
        }),
        { minLength: 0, maxLength: 12 },
      ),
    }),
);

describe('Feature: optimo-referencia, Property 7: Referencia incompleta se detecta — Validates: Requirements 4.1, 4.2', () => {
  it('unreachablePassengers cuenta exactamente los Pasajeros con d_ref = Infinity', () => {
    fc.assert(
      fc.property(scenarioArb, ({ data, lineSpecs, passengerSpecs }) => {
        const map = loadOrThrow(data);
        const ids = [...map.stations.keys()];

        const reference: Line[] = lineSpecs
          .map((spec, i) => buildPath(map, i, spec.startSeed, spec.stepSeeds))
          .filter((l) => l.stations.length >= 1);
        fc.pre(reference.length >= 1);

        const passengers = passengerSpecs.map((spec) => ({
          origin: ids[spec.originSeed % ids.length],
          type: SHAPE_TYPES[spec.typeSeed % SHAPE_TYPES.length],
        }));

        // Verdad calculada directamente con playerDistToType.
        const expected = passengers.filter(
          (p) => playerDistToType(reference, map, p.origin, p.type) === Infinity,
        ).length;

        expect(unreachablePassengers(reference, map, passengers)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

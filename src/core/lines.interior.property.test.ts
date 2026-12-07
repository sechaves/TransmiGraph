// core/lines.interior.property.test.ts — Pruebas de propiedad de la edición
// interior del Line_Edit_Module (Task 11.2 y 11.3).
//
// Feature: transmigraph-ux
// **Property 16: Insertar una estación interior la coloca en su posición y
//   alarga la línea en uno** — **Validates: Requirements 11.1**
// **Property 17: Quitar una estación interior la elimina y acorta la línea en
//   uno** — **Validates: Requirements 11.2**
//
// Property 16 (Req 11.1). Para una Línea con n ≥ 2 Estaciones, un índice
// interior válido (0 < index < n) y una Estación nueva, `editLines` con
// `{ type: 'insert', line, index, station }`:
//   - no devuelve Aviso de error (Modo_Evaluación, grafo completo → sin
//     NO_AVENUE ni BUS_ON_SEGMENT);
//   - deja la Línea con n + 1 Estaciones;
//   - coloca `station` EXACTAMENTE en la posición `index`;
//   - conserva el orden relativo del resto (las Estaciones previas al `index`
//     quedan igual y las posteriores se desplazan una posición a la derecha);
//   - no muta el estado original (pureza).
//
// Property 17 (Req 11.2). Para una Línea con n ≥ 3 Estaciones y un índice
// interior (0 < index < n − 1), `editLines` con `{ type: 'removeAt', line,
// index }`:
//   - no devuelve Aviso de error;
//   - deja la Línea con n − 1 Estaciones;
//   - la Estación que estaba en `index` ya no ocupa esa posición y el resto
//     conserva su orden relativo (concatenación de los tramos izquierdo y
//     derecho sin la Estación quitada);
//   - no muta el estado original.
//   Borde n = 2: un `removeAt` interior NO aplica (no hay Estación interior) y
//   se rechaza con `SHORTEN_MIN` sin tocar el estado.
//
// GENERACIÓN DE LÍNEAS VÁLIDAS. Igual patrón que `lines.property.test.ts` y
// `expanded.property.test.ts`: se parte de un MapData de `arbitraryValidMap`,
// se carga con `loadMap` (siempre `ok: true`) y cada Línea es un CAMINO que
// recorre Avenidas EXISTENTES mediante una caminata aleatoria por
// `map.adjacency` que nunca retrocede (dos Estaciones consecutivas nunca
// coinciden). Modo_Evaluación: sin `buses` y con `retiring` vacío.
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeout holgado.
//
// _Requirements: 11.1, 11.2_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { editLines, type EditableState } from './lines';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES, sin
// retroceder (igual que en lines.property.test.ts). Siempre `closed: false`.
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
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

function hasNotice(result: { notice?: unknown }): boolean {
  return result.notice !== undefined;
}

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Elige un id de Estación NUEVO (que no está en el camino) si existe; si todas
// las Estaciones del mapa ya están en el camino, devuelve una repetida (el
// modelo permite repetir Estaciones en una Línea). Para la propiedad solo
// importa su POSICIÓN tras insertar, no su unicidad.
function pickStation(map: GameMap, seq: readonly number[], seed: number): number {
  const ids = [...map.stations.keys()];
  const fresh = ids.filter((id) => !seq.includes(id));
  const pool = fresh.length > 0 ? fresh : ids;
  return pool[seed % pool.length];
}

// =====================================================================
// Property 16: Insertar una estación interior (Validates: Req 11.1)
// =====================================================================

const insertCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      startSeed: fc.nat({ max: 10_000 }),
      // Al menos 1 paso → n ≥ 2, condición de una posición interior (0<idx<n).
      stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 1, maxLength: 9 }),
      indexSeed: fc.nat({ max: 10_000 }),
      stationSeed: fc.nat({ max: 10_000 }),
    }),
);

describe('Property 16: Insertar una estación interior (Task 11.2) — Validates: Requirements 11.1', () => {
  it('insert coloca la estación en el índice y alarga la línea en uno, sin mutar el original', () => {
    fc.assert(
      fc.property(insertCaseArb, ({ data, startSeed, stepSeeds, indexSeed, stationSeed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);

        const before = line.stations;
        // Necesitamos al menos una posición interior: 0 < index < n ⇒ n ≥ 2.
        fc.pre(before.length >= 2);

        // Índice interior estricto: 1..n-1.
        const index = 1 + (indexSeed % (before.length - 1));
        const station = pickStation(map, before, stationSeed);

        const snapshot = [...before];
        const state: EditableState = { lines: [line], map, retiring: [] };

        const result = editLines(state, { type: 'insert', line: 0, index, station });

        // (1) Operación válida: sin Aviso.
        expect(hasNotice(result)).toBe(false);

        const after = result.state.lines.find((l) => l.id === 0);
        expect(after).toBeDefined();
        if (after === undefined) return;

        // (2) n + 1 Estaciones.
        expect(after.stations.length).toBe(before.length + 1);

        // (3) `station` quedó EXACTAMENTE en `index`.
        expect(after.stations[index]).toBe(station);

        // (4) El resto conserva su orden relativo: prefijo intacto y sufijo
        //     desplazado una posición a la derecha.
        expect(after.stations.slice(0, index)).toEqual(before.slice(0, index));
        expect(after.stations.slice(index + 1)).toEqual(before.slice(index));

        // (5) Reconstrucción completa esperada.
        expect(after.stations).toEqual([
          ...before.slice(0, index),
          station,
          ...before.slice(index),
        ]);

        // (6) Pureza: el estado original no se mutó.
        expect(line.stations).toEqual(snapshot);
        expect(line.stations.length).toBe(before.length);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// =====================================================================
// Property 17: Quitar una estación interior (Validates: Req 11.2)
// =====================================================================

const removeCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      startSeed: fc.nat({ max: 10_000 }),
      // Hasta 9 pasos → caminos de 1..10 Estaciones; filtramos n ≥ 3.
      stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 2, maxLength: 9 }),
      indexSeed: fc.nat({ max: 10_000 }),
    }),
);

describe('Property 17: Quitar una estación interior (Task 11.3) — Validates: Requirements 11.2', () => {
  it('removeAt elimina la estación interior y acorta la línea en uno, sin mutar el original', () => {
    fc.assert(
      fc.property(removeCaseArb, ({ data, startSeed, stepSeeds, indexSeed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);

        const before = line.stations;
        // Interior requiere 0 < index < n-1 ⇒ n ≥ 3.
        fc.pre(before.length >= 3);

        // Índice interior estricto: 1..n-2.
        const index = 1 + (indexSeed % (before.length - 2));

        const snapshot = [...before];
        const state: EditableState = { lines: [line], map, retiring: [] };

        const result = editLines(state, { type: 'removeAt', line: 0, index });

        // (1) Operación válida: sin Aviso.
        expect(hasNotice(result)).toBe(false);

        const after = result.state.lines.find((l) => l.id === 0);
        expect(after).toBeDefined();
        if (after === undefined) return;

        // (2) n − 1 Estaciones.
        expect(after.stations.length).toBe(before.length - 1);

        // (3) La Estación de ese `index` ya no ocupa esa posición y el resto
        //     conserva su orden: concatenación de izquierda y derecha.
        expect(after.stations).toEqual([...before.slice(0, index), ...before.slice(index + 1)]);

        // (4) Pureza: el estado original no se mutó.
        expect(line.stations).toEqual(snapshot);
        expect(line.stations.length).toBe(before.length);
      }),
      { numRuns: 200 },
    );
  }, 30_000);

  it('borde n = 2: removeAt interior no aplica (no hay estación interior) y se rechaza sin tocar el estado', () => {
    const edgeCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          startSeed: fc.nat({ max: 10_000 }),
          // Exactamente un paso → camino de 2 Estaciones (si hay vecino).
          stepSeed: fc.nat({ max: 10_000 }),
          // Índice que se probará (interior o no): el borde debe rechazar.
          indexSeed: fc.nat({ max: 10_000 }),
        }),
    );

    fc.assert(
      fc.property(edgeCaseArb, ({ data, startSeed, stepSeed, indexSeed }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, [stepSeed]);

        const before = line.stations;
        // Solo el borde n = 2.
        fc.pre(before.length === 2);

        const snapshot = [...before];
        const state: EditableState = { lines: [line], map, retiring: [] };

        // Con n = 2 el rango interior 0 < index < n-1 = 1 es vacío: NINGÚN
        // índice (0, 1 o 2) es una Estación interior quitable. `removeAt` debe
        // rechazar con un Aviso y dejar el estado intacto, sin acortar jamás la
        // Línea (no se puede quitar una Punta por aquí; para eso está `shorten`,
        // y acortar una Línea de 2 daría SHORTEN_MIN).
        const index = indexSeed % 3; // 0, 1 o 2
        const result = editLines(state, { type: 'removeAt', line: 0, index });

        // (1) Hay Aviso (no hay Estación interior que quitar en una Línea de 2).
        expect(hasNotice(result)).toBe(true);

        // (2) El estado no cambió: la Línea sigue con sus 2 Estaciones.
        const after = result.state.lines.find((l) => l.id === 0);
        expect(after?.stations).toEqual(snapshot);

        // (3) Pureza del original.
        expect(line.stations).toEqual(snapshot);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

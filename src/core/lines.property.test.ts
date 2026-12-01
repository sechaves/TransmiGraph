// core/lines.property.test.ts — Pruebas de propiedad del Line_Edit_Module (Task 10.4).
//
// **Property 19: Acortar un camino desde una Punta** — **Validates: Requirements 15.4**
// **Property 27: Nunca más de 12 Líneas** — **Validates: Requirements 15.7, 16.22**
//
// Property 19 (Req 15.4). Un `shorten` VÁLIDO desde una Punta de un camino con
// n ≥ 3 Estaciones (no ciclo, n > 2, Modo_Evaluación sin Buses) debe:
//   - no devolver Aviso de error (la operación es válida);
//   - dejar la Línea con n − 1 Estaciones;
//   - quitar EXACTAMENTE la Estación de la Punta elegida ('head' → la primera,
//     'tail' → la última) junto con su Avenida (el nuevo extremo es la antigua
//     penúltima Estación de esa Punta);
//   - conservar el orden y el contenido del resto de la Línea;
//   - no mutar el estado original (función pura, Req 15 cabecera).
//
// Property 27 (Req 15.7, 16.22). `editLines` NUNCA deja el estado con más de 12
// Líneas contando las Líneas_en_Retirada:
//   - partiendo de 12 ocupadas (activas + en retirada), un `create` se rechaza,
//     NO modifica `state.lines` y devuelve `MAX_LINES` (ninguna en retirada) o
//     `MAX_LINES_RETIRING` (alguna en retirada);
//   - partiendo de < 12 ocupadas, un `create` VÁLIDO sí agrega una Línea y el
//     total (activas + retirada) nunca supera 12.
//
// GENERACIÓN DE LÍNEAS VÁLIDAS. Igual que en `expanded.property.test.ts`: se
// parte de un MapData de `arbitraryValidMap`, se carga con `loadMap` (siempre
// `ok: true`) y cada Línea es un CAMINO que recorre Avenidas EXISTENTES. Se
// elige una Estación inicial y se hace una caminata aleatoria siguiendo
// `map.adjacency` (cada paso salta a un vecino real), evitando volver a la
// Estación inmediatamente anterior, de modo que todo par consecutivo de la
// Línea es una Avenida real (Req 15) y, al no retroceder, dos Estaciones
// consecutivas nunca coinciden. Las Líneas se construyen en Modo_Evaluación:
// sin `buses` y con `retiring` vacío salvo donde la propiedad lo requiera.
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeout holgado.
//
// _Requirements: 15.4, 15.7, 16.22_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { editLines, MAX_LINES, type EditableState } from './lines';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES.
//
//   - `startSeed` elige la Estación inicial entre todas las del mapa.
//   - En cada paso se mira a los vecinos reales y se elige uno con `stepSeeds`,
//     evitando la Estación inmediata anterior (la caminata avanza, por lo que
//     dos Estaciones consecutivas nunca coinciden).
//   - Siempre devuelve `closed: false`: Property 19 solo trata caminos.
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
    if (candidates.length === 0) break; // callejón sin salida: termina el camino.
    const next = candidates[seed % candidates.length];
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

// ¿El resultado de `editLines` trae un Aviso de error? En Property 19 un
// `shorten` válido no debe producir NINGÚN Aviso.
function hasNotice(result: { notice?: unknown }): boolean {
  return result.notice !== undefined;
}

// =====================================================================
// Property 19: Acortar un camino desde una Punta (Validates: Req 15.4)
// =====================================================================

// Caso: un MapData válido + especificación de UN camino + la Punta a acortar.
const shortenCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      startSeed: fc.nat({ max: 10_000 }),
      // Hasta 9 pasos: caminos de 1 a 10 Estaciones aprox. (filtramos n ≥ 3).
      stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 2, maxLength: 9 }),
      end: fc.constantFrom<'head' | 'tail'>('head', 'tail'),
    }),
);

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

describe('Property 19: Acortar un camino desde una Punta (Task 10.4) — Validates: Requirements 15.4', () => {
  it('un shorten válido quita exactamente la Estación de la Punta y conserva el resto', () => {
    fc.assert(
      fc.property(shortenCaseArb, ({ data, startSeed, stepSeeds, end }) => {
        const map = loadOrThrow(data);
        const line = buildPath(map, 0, startSeed, stepSeeds);

        // Sólo caminos con n ≥ 3 ejercitan la propiedad (n = 2 → SHORTEN_MIN,
        // n < 2 no es Línea). Descarta el resto sin volverlo trivial.
        fc.pre(line.stations.length >= 3);

        const before = line.stations;
        // Modo_Evaluación: sin buses, sin Líneas_en_Retirada.
        const state: EditableState = { lines: [line], map, retiring: [] };
        // Copia profunda del estado original para detectar mutaciones.
        const snapshotStations = [...before];

        const result = editLines(state, { type: 'shorten', line: 0, end });

        // (1) Operación válida: NO hay Aviso.
        expect(hasNotice(result)).toBe(false);

        const after = result.state.lines.find((l) => l.id === 0);
        expect(after).toBeDefined();
        if (after === undefined) return;

        // (2) La Línea quedó con n − 1 Estaciones.
        expect(after.stations.length).toBe(before.length - 1);

        // (3) Se quitó EXACTAMENTE la Estación de la Punta elegida y el resto
        //     conserva su orden y contenido.
        if (end === 'tail') {
          expect(after.stations).toEqual(before.slice(0, -1));
        } else {
          expect(after.stations).toEqual(before.slice(1));
        }

        // (4) El estado original NO se mutó (pureza).
        expect(line.stations).toEqual(snapshotStations);
        expect(line.stations.length).toBe(before.length);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// =====================================================================
// Property 27: Nunca más de 12 Líneas (Validates: Req 15.7, 16.22)
// =====================================================================

// Materializa `count` caminos NO vacíos sobre el mapa. Cada camino usa su
// propia semilla de inicio/pasos. Se garantizan ids 0..count-1 distintos.
function buildLines(
  map: GameMap,
  count: number,
  startSeeds: readonly number[],
  stepSeedsList: readonly number[][],
): Line[] {
  const lines: Line[] = [];
  for (let i = 0; i < count; i++) {
    lines.push(buildPath(map, i, startSeeds[i] ?? i, stepSeedsList[i] ?? []));
  }
  return lines;
}

// Caso con EXACTAMENTE 12 ocupadas: `active` Líneas activas + `retiring` ids en
// retirada, con active + retiring.length === 12. Para que el `create` sea por
// lo demás válido (y la única razón de rechazo sea el cupo), las Estaciones del
// nuevo tramo se toman de una Avenida real del mapa.
const fullCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) => {
    const map = loadOrThrow(data);
    const stationIds = [...map.stations.keys()];
    // Número de Líneas activas de las 12 ocupadas: 0..12. El resto van a
    // `retiring` como ids que NO chocan con los activos (usamos ids altos).
    return fc.record({
      data: fc.constant(data),
      activeCount: fc.integer({ min: 0, max: MAX_LINES }),
      startSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: MAX_LINES, maxLength: MAX_LINES }),
      stepSeedsList: fc.array(
        fc.array(fc.nat({ max: 10_000 }), { minLength: 1, maxLength: 5 }),
        { minLength: MAX_LINES, maxLength: MAX_LINES },
      ),
      // Avenida real para el nuevo `create`: índice en map.avenues.
      avenueIdx: fc.nat({ max: 10_000 }),
      stationIds: fc.constant(stationIds),
    });
  },
);

describe('Property 27: Nunca más de 12 Líneas (Task 10.4) — Validates: Requirements 15.7, 16.22', () => {
  it('con 12 ocupadas, create se rechaza con MAX_LINES / MAX_LINES_RETIRING y no toca state.lines', () => {
    fc.assert(
      fc.property(fullCaseArb, ({ data, activeCount, startSeeds, stepSeedsList, avenueIdx }) => {
        const map = loadOrThrow(data);

        const retiringCount = MAX_LINES - activeCount;
        const activeLines = buildLines(map, activeCount, startSeeds, stepSeedsList);
        // ids en retirada: altos (1000+) para no colisionar con los activos 0..11.
        const retiring: number[] = [];
        for (let i = 0; i < retiringCount; i++) retiring.push(1000 + i);

        // Verifica el presupuesto: exactamente 12 ocupadas.
        expect(activeLines.length + retiring.length).toBe(MAX_LINES);

        // Avenida real: proporciona un par de Estaciones unido por Avenida, de
        // modo que el único motivo de rechazo sea el cupo, no NO_AVENUE.
        const av = map.avenues[avenueIdx % map.avenues.length];

        const state: EditableState = { lines: activeLines, map, retiring };
        const linesBefore = state.lines; // misma referencia para el chequeo.

        const result = editLines(state, { type: 'create', stations: [av.u, av.v] });

        // (1) El create se rechazó con el Aviso correcto.
        expect(result.notice).toBeDefined();
        const code = result.notice?.code;
        if (retiring.length > 0) {
          expect(code).toBe('MAX_LINES_RETIRING');
        } else {
          expect(code).toBe('MAX_LINES');
        }

        // (2) state.lines quedó IGUAL (mismo contenido; la función es pura).
        expect(result.state.lines).toEqual(linesBefore);
        expect(result.state.lines.length).toBe(activeCount);

        // (3) El total ocupado sigue sin superar 12.
        const occupied = result.state.lines.length + (result.state.retiring ?? []).length;
        expect(occupied).toBeLessThanOrEqual(MAX_LINES);
      }),
      { numRuns: 200 },
    );
  }, 30_000);

  it('con < 12 ocupadas, un create válido agrega una Línea y nunca supera 12', () => {
    const underCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
      (data) =>
        fc.record({
          data: fc.constant(data),
          // 0..11 ocupadas (< 12), repartidas entre activas y retirada.
          activeCount: fc.integer({ min: 0, max: MAX_LINES - 1 }),
          retiringExtra: fc.nat({ max: MAX_LINES - 1 }),
          startSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: MAX_LINES, maxLength: MAX_LINES }),
          stepSeedsList: fc.array(
            fc.array(fc.nat({ max: 10_000 }), { minLength: 1, maxLength: 5 }),
            { minLength: MAX_LINES, maxLength: MAX_LINES },
          ),
          avenueIdx: fc.nat({ max: 10_000 }),
        }),
    );

    fc.assert(
      fc.property(underCaseArb, ({ data, activeCount, retiringExtra, startSeeds, stepSeedsList, avenueIdx }) => {
        const map = loadOrThrow(data);

        const activeLines = buildLines(map, activeCount, startSeeds, stepSeedsList);
        // Nº en retirada tal que el total ocupado quede estrictamente < 12.
        const maxRetiring = MAX_LINES - 1 - activeCount; // >= 0 porque activeCount <= 11
        const retiringCount = maxRetiring <= 0 ? 0 : retiringExtra % (maxRetiring + 1);
        const retiring: number[] = [];
        for (let i = 0; i < retiringCount; i++) retiring.push(1000 + i);

        const occupiedBefore = activeLines.length + retiring.length;
        fc.pre(occupiedBefore < MAX_LINES);

        // Avenida real: create válido (par unido por Avenida, cupo disponible).
        const av = map.avenues[avenueIdx % map.avenues.length];

        const state: EditableState = { lines: activeLines, map, retiring };
        const result = editLines(state, { type: 'create', stations: [av.u, av.v] });

        // (1) Sin Aviso: el create válido se aceptó.
        expect(hasNotice(result)).toBe(false);

        // (2) Se agregó exactamente una Línea.
        expect(result.state.lines.length).toBe(activeCount + 1);

        // (3) El total ocupado (activas + retirada) subió en 1 y nunca pasa de 12.
        const occupiedAfter = result.state.lines.length + (result.state.retiring ?? []).length;
        expect(occupiedAfter).toBe(occupiedBefore + 1);
        expect(occupiedAfter).toBeLessThanOrEqual(MAX_LINES);

        // (4) La nueva Línea recorre la Avenida pedida.
        const created = result.state.lines[result.state.lines.length - 1];
        expect(created.stations).toEqual([av.u, av.v]);
        expect(created.closed).toBe(false);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

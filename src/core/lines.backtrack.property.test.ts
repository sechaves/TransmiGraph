// core/lines.backtrack.property.test.ts — Pruebas de K1 (BACKTRACK) del
// Line_Edit_Module (feature mejoras-core, Tareas 1.1–1.4).
//
// K1 impide el rebote inmediato A-B-A tanto al EXTENDER una Línea existente
// como al CREAR una Línea nueva. Como el grafo del Mapa es COMPLETO (cualquier
// par de Estaciones es una Avenida), la única razón de rechazo que estas
// pruebas ejercitan es el Backtrack, no NO_AVENUE.
//
// **Property 1: Backtrack en extend siempre rechazado** — **Validates: Requirements 1.1, 1.3**
// **Property 2: Backtrack en create siempre rechazado** — **Validates: Requirements 1.2**
// **Property 3: Extensiones sin retroceso son aceptadas** — **Validates: Requirements 1.4**
//
// fast-check corre numRuns ≥ 100 en cada propiedad.
//
// _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { editLines, NOTICE_MESSAGES, type EditableState } from './lines';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Camino de Estaciones DISTINTAS (sin repetir) tomado del Mapa. Como el grafo
// es completo, cualquier secuencia de Estaciones distintas recorre Avenidas.
function pathOfDistinct(map: GameMap, picks: readonly number[], length: number): number[] {
  const ids = [...map.stations.keys()];
  const chosen: number[] = [];
  const used = new Set<number>();
  let cursor = 0;
  for (let i = 0; i < ids.length && chosen.length < length; i++) {
    const id = ids[(picks[cursor] ?? cursor) % ids.length];
    cursor++;
    if (used.has(id)) {
      // Avanza linealmente hasta hallar uno no usado.
      for (const alt of ids) {
        if (!used.has(alt)) {
          chosen.push(alt);
          used.add(alt);
          break;
        }
      }
    } else {
      chosen.push(id);
      used.add(id);
    }
  }
  return chosen;
}

// =====================================================================
// Property 1: Backtrack en extend siempre rechazado (Req 1.1, 1.3)
// =====================================================================

const extendCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      picks: fc.array(fc.nat({ max: 10_000 }), { minLength: 2, maxLength: 8 }),
      length: fc.integer({ min: 2, max: 6 }),
    }),
);

// NOTA: `applyExtend` elige la COLA de forma determinista cuando la Estación es
// adyacente a ambas Puntas (siempre, porque el grafo del Mapa es completo). Por
// eso la propiedad ejercita el retroceso por la cola: extender con `seq[n-2]`
// siempre ejecuta la rama tail y debe producir BACKTRACK.
describe('Property 1: Backtrack en extend siempre rechazado (mejoras-core) — Validates: Requirements 1.1, 1.3', () => {
  it('extender con la Estación penúltima (cola) devuelve BACKTRACK y no cambia el estado', () => {
    fc.assert(
      fc.property(extendCaseArb, ({ data, picks, length }) => {
        const map = loadOrThrow(data);
        const stations = pathOfDistinct(map, picks, length);
        fc.pre(stations.length >= 2);

        const line: Line = { id: 0, color: COLORS[0], stations, closed: false };
        const state: EditableState = { lines: [line], map, retiring: [] };

        // Penúltima de la cola: seq[n-2]. Es la Estación a la que la Línea
        // retrocedería al extender por la cola.
        const penultimate = stations[stations.length - 2];

        const result = editLines(state, { type: 'extend', line: 0, station: penultimate });

        expect(result.notice?.code).toBe('BACKTRACK');
        expect(result.notice?.message).toBe(NOTICE_MESSAGES.BACKTRACK);
        // Estado sin cambios.
        expect(result.state.lines).toEqual(state.lines);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// =====================================================================
// Property 2: Backtrack en create siempre rechazado (Req 1.2)
// =====================================================================

const createCaseArb = arbitraryValidMap({ minStations: 4, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      picks: fc.array(fc.nat({ max: 10_000 }), { minLength: 2, maxLength: 6 }),
      prefixLen: fc.integer({ min: 0, max: 3 }),
      suffixLen: fc.integer({ min: 0, max: 2 }),
    }),
);

describe('Property 2: Backtrack en create siempre rechazado (mejoras-core) — Validates: Requirements 1.2', () => {
  it('crear con un patrón A-B-A incrustado devuelve BACKTRACK y no añade ninguna Línea', () => {
    fc.assert(
      fc.property(createCaseArb, ({ data, picks, prefixLen, suffixLen }) => {
        const map = loadOrThrow(data);
        // Necesitamos al menos 2 Estaciones distintas para A y B.
        const distinct = pathOfDistinct(map, picks, prefixLen + suffixLen + 2);
        fc.pre(distinct.length >= 2);

        // Construye [...prefijo, A, B, A, ...sufijo] garantizando el patrón A-B-A.
        const prefix = distinct.slice(0, Math.min(prefixLen, Math.max(0, distinct.length - 2)));
        const rest = distinct.slice(prefix.length);
        const a = rest[0];
        const b = rest[1];
        const suffix = rest.slice(2, 2 + suffixLen);
        const stations = [...prefix, a, b, a, ...suffix];

        const state: EditableState = { lines: [], map, retiring: [] };
        const result = editLines(state, { type: 'create', stations });

        expect(result.notice?.code).toBe('BACKTRACK');
        expect(result.state.lines.length).toBe(0);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// =====================================================================
// Property 3: Extensiones sin retroceso son aceptadas (Req 1.4)
// =====================================================================

const validExtendArb = arbitraryValidMap({ minStations: 5, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      picks: fc.array(fc.nat({ max: 10_000 }), { minLength: 3, maxLength: 8 }),
      length: fc.integer({ min: 2, max: 5 }),
    }),
);

describe('Property 3: Extensiones sin retroceso son aceptadas (mejoras-core) — Validates: Requirements 1.4', () => {
  it('extender por la cola con una Estación nueva (no penúltima) no emite BACKTRACK', () => {
    fc.assert(
      fc.property(validExtendArb, ({ data, picks, length }) => {
        const map = loadOrThrow(data);
        const ids = [...map.stations.keys()];
        const stations = pathOfDistinct(map, picks, length);
        fc.pre(stations.length >= 2);

        // Estación candidata: una que no esté ya en la Línea (por tanto distinta
        // de la penúltima). El grafo es completo → forma Avenida con la punta.
        const fresh = ids.find((id) => !stations.includes(id));
        fc.pre(fresh !== undefined);

        const line: Line = { id: 0, color: COLORS[0], stations, closed: false };
        const state: EditableState = { lines: [line], map, retiring: [] };

        const result = editLines(state, { type: 'extend', line: 0, station: fresh! });

        expect(result.notice).toBeUndefined();
        const after = result.state.lines[0];
        expect(after.stations[after.stations.length - 1]).toBe(fresh);
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// =====================================================================
// Tarea 1.4: Unit tests de ejemplo para BACKTRACK (Req 1.1–1.5)
// =====================================================================

describe('BACKTRACK — ejemplos (mejoras-core, Tarea 1.4)', () => {
  // Mapa completo de 4 Estaciones A=0, B=1, C=2, D=3.
  const data: MapData = {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 20, y: 0, type: 'triangle', stage: 1 },
      { id: 3, x: 30, y: 0, type: 'star', stage: 2 },
    ],
  };
  const map = loadOrThrow(data);
  const A = 0;
  const B = 1;
  const C = 2;

  it('línea [A, B] extendida con A → BACKTRACK', () => {
    const line: Line = { id: 0, color: COLORS[0], stations: [A, B], closed: false };
    const state: EditableState = { lines: [line], map, retiring: [] };
    const result = editLines(state, { type: 'extend', line: 0, station: A });
    expect(result.notice?.code).toBe('BACKTRACK');
    expect(result.state.lines[0].stations).toEqual([A, B]);
  });

  it('línea [A, B, C] extendida con B → BACKTRACK', () => {
    const line: Line = { id: 0, color: COLORS[0], stations: [A, B, C], closed: false };
    const state: EditableState = { lines: [line], map, retiring: [] };
    const result = editLines(state, { type: 'extend', line: 0, station: B });
    expect(result.notice?.code).toBe('BACKTRACK');
    expect(result.state.lines[0].stations).toEqual([A, B, C]);
  });

  it('create [A, B, A, C] → BACKTRACK', () => {
    const state: EditableState = { lines: [], map, retiring: [] };
    const result = editLines(state, { type: 'create', stations: [A, B, A, C] });
    expect(result.notice?.code).toBe('BACKTRACK');
    expect(result.state.lines.length).toBe(0);
  });

  it('bucle largo [A, B, C] extendido con A (cierre) está permitido', () => {
    const line: Line = { id: 0, color: COLORS[0], stations: [A, B, C], closed: false };
    const state: EditableState = { lines: [line], map, retiring: [] };
    const result = editLines(state, { type: 'extend', line: 0, station: A });
    expect(result.notice).toBeUndefined();
    expect(result.state.lines[0].stations).toEqual([A, B, C, A]);
  });
});

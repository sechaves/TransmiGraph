// editorReducer.property.test.tsx — Propiedades del reducer del editor (grafo completo).
//
// **Property 17: Estaciones del editor en Cuadritos enteros** (Req 13.1, 13.2)
//   Para toda secuencia de acciones desde `initialEditorState`, TODAS las
//   Estaciones del estado resultante tienen `x` e `y` ENTEROS (el reducer
//   redondea ADD_STATION y MOVE_STATION con Math.round).
//
// **Property 18: Borrar una Estación** (Req 13.3)
//   DELETE_STATION quita la Estación elegida y conserva el resto. (El modelo de
//   grafo completo ya no tiene aristas que eliminar.)
//
// Auxiliares: pureza (no muta el input congelado) e ids únicos.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { MapData, ShapeType } from '../../core/map.ts';
import {
  editorReducer,
  initialEditorState,
  type EditorAction,
} from './editorReducer.ts';

const SHAPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

const coordArb = fc.double({ min: -500, max: 500, noNaN: true, noDefaultInfinity: true });
const idArb = fc.integer({ min: 0, max: 10 });

const actionArb: fc.Arbitrary<EditorAction> = fc.oneof(
  fc.record({ type: fc.constant('ADD_STATION' as const), x: coordArb, y: coordArb }),
  fc.record({ type: fc.constant('MOVE_STATION' as const), id: idArb, x: coordArb, y: coordArb }),
  fc.record({ type: fc.constant('DELETE_STATION' as const), id: idArb }),
  fc.record({ type: fc.constant('SET_TYPE' as const), id: idArb, shape: fc.constantFrom(...SHAPES) }),
  fc.record({
    type: fc.constant('SET_STAGE' as const),
    id: idArb,
    stage: fc.oneof(
      fc.integer({ min: -3, max: 8 }),
      fc.double({ min: -3, max: 8, noNaN: true, noDefaultInfinity: true }),
    ),
  }),
);

const actionsArb = fc.array(actionArb, { minLength: 0, maxLength: 40 });

function run(actions: readonly EditorAction[]): MapData {
  return actions.reduce<MapData>(
    (state, action) => editorReducer(state, action),
    initialEditorState,
  );
}

function deepFreeze(data: MapData): MapData {
  for (const s of data.stations) Object.freeze(s);
  Object.freeze(data.stations);
  Object.freeze(data);
  return data;
}

describe('Property 17: Estaciones del editor en Cuadritos enteros (Task 8.3)', () => {
  it('toda Estación del estado resultante tiene x e y enteros (>= 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, (actions) => {
        const state = run(actions);
        for (const s of state.stations) {
          expect(Number.isInteger(s.x)).toBe(true);
          expect(Number.isInteger(s.y)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('Property 18: Borrar una Estación (Task 8.3)', () => {
  it('DELETE_STATION quita la Estación elegida y conserva el resto (>= 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, fc.nat({ max: 10_000 }), (actions, pick) => {
        const before = run(actions);
        fc.pre(before.stations.length > 0);

        const index = pick % before.stations.length;
        const id = before.stations[index].id;

        const after = editorReducer(before, { type: 'DELETE_STATION', id });

        // (a) La Estación borrada ya no está.
        expect(after.stations.some((s) => s.id === id)).toBe(false);

        // (b) Toda Estación distinta de `id` sigue presente con el mismo contenido.
        for (const s of before.stations) {
          if (s.id === id) continue;
          const kept = after.stations.find((t) => t.id === s.id);
          expect(kept).toBeDefined();
          expect(kept).toEqual(s);
        }

        // (c) El conteo baja exactamente en 1.
        expect(after.stations.length).toBe(before.stations.length - 1);
      }),
      { numRuns: 300 },
    );
  });
});

describe('Invariantes auxiliares del reducer (Task 8.3)', () => {
  it('es puro: no muta el estado de entrada aunque esté congelado (>= 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, actionArb, (actions, action) => {
        const state = deepFreeze(run(actions));
        const snapshot = JSON.stringify(state.stations);
        expect(() => editorReducer(state, action)).not.toThrow();
        expect(JSON.stringify(state.stations)).toBe(snapshot);
      }),
      { numRuns: 150 },
    );
  });

  it('mantiene ids únicos tras cualquier secuencia (>= 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, (actions) => {
        const state = run(actions);
        const ids = state.stations.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: 150 },
    );
  });
});
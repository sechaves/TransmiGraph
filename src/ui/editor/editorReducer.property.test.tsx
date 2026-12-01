// ui/editor/editorReducer.property.test.ts — Pruebas de propiedad del reducer
// del editor con fast-check (Task 8.3).
//
// **Property 17: Estaciones del editor en Cuadritos enteros**
// **Validates: Requirements 13.1, 13.2**
//   Para toda secuencia de acciones aplicada desde `initialEditorState`, TODAS
//   las Estaciones del estado resultante tienen `x` e `y` ENTEROS. Esto cubre
//   `ADD_STATION` y `MOVE_STATION` con coordenadas reales (el reducer redondea
//   con `Math.round`).
//
// **Property 18: Borrar una Estación elimina sus Avenidas**
// **Validates: Requirements 13.3**
//   Para todo estado alcanzable con ≥ 1 Estación y todo id presente, aplicar
//   `DELETE_STATION {id}` produce un estado donde:
//     (a) la Estación `id` ya no está;
//     (b) NO queda ninguna Avenida con `u === id` o `v === id`;
//     (c) todas las Estaciones distintas de `id` siguen presentes;
//     (d) toda Avenida que no tocaba `id` sigue presente.
//
// Propiedades auxiliares baratas que refuerzan los invariantes del reducer:
//   - Pureza: el reducer no muta el estado de entrada (se congela en profundidad
//     con `Object.freeze` y se comprueba que no lanza ni cambia el input).
//   - Ids únicos tras cualquier secuencia de acciones.
//
// Enfoque: un arbitrary de SECUENCIAS de acciones aleatorias (coords reales
// para ADD/MOVE, ids que pueden existir o no, los 5 Tipos, stages variados,
// pares para ADD_EDGE) aplicadas con `reduce` desde `initialEditorState`.
// fast-check corre numRuns = 300 (≥ 100).
//
// _Requirements: 13.1, 13.2, 13.3_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { MapData, ShapeType } from '../../core/map.ts';
import {
  editorReducer,
  initialEditorState,
  type EditorAction,
} from './editorReducer.ts';

const SHAPES: readonly ShapeType[] = [
  'circle',
  'square',
  'triangle',
  'star',
  'diamond',
];

// Coordenadas REALES (no necesariamente enteras) dentro de un rango acotado.
// Incluyen decimales y negativos para forzar el redondeo del reducer.
const coordArb = fc.double({
  min: -500,
  max: 500,
  noNaN: true,
  noDefaultInfinity: true,
});

// Ids candidatos: enteros pequeños que PUEDEN o NO existir en el estado. El
// rango pequeño aumenta la probabilidad de aciertos (acciones efectivas sobre
// Estaciones reales) y de fallos (no-op sobre ids inexistentes).
const idArb = fc.integer({ min: 0, max: 10 });

// Un arbitrary de acción individual. No depende del estado: los ids pueden o no
// existir; el reducer ya define el comportamiento no-op para ids inexistentes.
const actionArb: fc.Arbitrary<EditorAction> = fc.oneof(
  fc.record({
    type: fc.constant('ADD_STATION' as const),
    x: coordArb,
    y: coordArb,
  }),
  fc.record({
    type: fc.constant('MOVE_STATION' as const),
    id: idArb,
    x: coordArb,
    y: coordArb,
  }),
  fc.record({ type: fc.constant('DELETE_STATION' as const), id: idArb }),
  fc.record({
    type: fc.constant('SET_TYPE' as const),
    id: idArb,
    shape: fc.constantFrom(...SHAPES),
  }),
  fc.record({
    type: fc.constant('SET_STAGE' as const),
    id: idArb,
    // Stages variados: incluye valores inválidos (0, negativos, no enteros)
    // para ejercitar el clamp del reducer.
    stage: fc.oneof(
      fc.integer({ min: -3, max: 8 }),
      fc.double({ min: -3, max: 8, noNaN: true, noDefaultInfinity: true }),
    ),
  }),
  fc.record({
    type: fc.constant('ADD_EDGE' as const),
    u: idArb,
    v: idArb,
  }),
);

// Secuencia de acciones aplicada desde el estado inicial vacío.
const actionsArb = fc.array(actionArb, { minLength: 0, maxLength: 40 });

/** Aplica una secuencia de acciones con `reduce` desde `initialEditorState`. */
function run(actions: readonly EditorAction[]): MapData {
  return actions.reduce<MapData>(
    (state, action) => editorReducer(state, action),
    initialEditorState,
  );
}

/** Congela en profundidad un MapData (estaciones, aristas y sus objetos). */
function deepFreeze(data: MapData): MapData {
  for (const s of data.stations) Object.freeze(s);
  for (const e of data.edges) Object.freeze(e);
  Object.freeze(data.stations);
  Object.freeze(data.edges);
  Object.freeze(data);
  return data;
}

describe('Property 17: Estaciones del editor en Cuadritos enteros (Task 8.3)', () => {
  it('toda Estación del estado resultante tiene x e y enteros (≥ 100 casos)', () => {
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

describe('Property 18: Borrar una Estación elimina sus Avenidas (Task 8.3)', () => {
  it('DELETE_STATION quita la Estación y toda Avenida incidente, conservando el resto (≥ 100 casos)', () => {
    fc.assert(
      fc.property(
        actionsArb,
        fc.nat({ max: 10_000 }),
        (actions, pick) => {
          const before = run(actions);
          // Solo tiene sentido borrar si existe al menos una Estación.
          fc.pre(before.stations.length > 0);

          // Elige un id EXISTENTE de forma determinista a partir de `pick`.
          const index = pick % before.stations.length;
          const id = before.stations[index].id;

          const after = editorReducer(before, { type: 'DELETE_STATION', id });

          // (a) La Estación borrada ya no está.
          expect(after.stations.some((s) => s.id === id)).toBe(false);

          // (b) Ninguna Avenida incide ya en `id`.
          expect(after.edges.some((e) => e.u === id || e.v === id)).toBe(false);

          // (c) Toda Estación distinta de `id` sigue presente (mismo contenido).
          for (const s of before.stations) {
            if (s.id === id) continue;
            const kept = after.stations.find((t) => t.id === s.id);
            expect(kept).toBeDefined();
            expect(kept).toEqual(s);
          }

          // (d) Toda Avenida que no tocaba `id` sigue presente.
          const survivors = before.edges.filter(
            (e) => e.u !== id && e.v !== id,
          );
          for (const e of survivors) {
            expect(
              after.edges.some((f) => f.u === e.u && f.v === e.v),
            ).toBe(true);
          }
          // No aparecen Avenidas nuevas: los supervivientes son exactamente las
          // aristas restantes.
          expect(after.edges.length).toBe(survivors.length);
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('Invariantes auxiliares del reducer (Task 8.3)', () => {
  it('es puro: no muta el estado de entrada aunque esté congelado (≥ 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, actionArb, (actions, action) => {
        const state = deepFreeze(run(actions));
        const snapshotStations = JSON.stringify(state.stations);
        const snapshotEdges = JSON.stringify(state.edges);

        // Aplicar una acción más sobre un estado congelado no debe lanzar ni
        // alterar el input (el reducer construye siempre arrays/objetos nuevos).
        expect(() => editorReducer(state, action)).not.toThrow();

        expect(JSON.stringify(state.stations)).toBe(snapshotStations);
        expect(JSON.stringify(state.edges)).toBe(snapshotEdges);
      }),
      { numRuns: 300 },
    );
  });

  it('mantiene ids de Estación únicos tras cualquier secuencia (≥ 100 casos)', () => {
    fc.assert(
      fc.property(actionsArb, (actions) => {
        const state = run(actions);
        const ids = state.stations.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: 300 },
    );
  });
});

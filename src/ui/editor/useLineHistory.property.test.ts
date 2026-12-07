// ui/editor/useLineHistory.property.test.ts — Pruebas de propiedad del historial
// deshacer/rehacer (Task 8.2) sobre el REDUCER PURO `historyReducer`, SIN montar
// React.
//
// **Property 13: Rehacer tras deshacer restaura el estado deshecho**
//   **Validates: Requirements 8.1, 8.2**
// **Property 14: Una edición nueva tras deshacer descarta la pila de rehacer**
//   **Validates: Requirements 8.5**
//
// Property 13 (Req 8.1, 8.2). Para toda secuencia de pushes que deja al menos un
// estado en la pila de pasado (canUndo), hacer `undo` y luego `redo` devuelve el
// `present` que había ANTES del `undo` (round-trip de deshacer/rehacer).
//
// Property 14 (Req 8.5). Tras un `undo` que sí tiene efecto (había pasado), un
// `push(x)` deja la pila de rehacer vacía: `future.length === 0`, es decir
// `canRedo === false`.
//
// Además se verifican invariantes generales sobre secuencias ALEATORIAS de
// operaciones (push con valores arbitrarios, undo, redo):
//   - `present` siempre está definido (patrón past/present/future sano);
//   - undo/redo son INVERSOS cuando ambos aplican (undo seguido de redo, y redo
//     seguido de undo, dejan el estado idéntico por igualdad profunda);
//   - undo y redo son NO-OP en los límites (devuelven el estado por identidad).
//
// Se modela `T` como `number` por simplicidad (Property 13/14 no dependen del
// tipo). fast-check corre numRuns ≥ 100 en cada propiedad.
//
// _Requirements: 8.1, 8.2, 8.5_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  historyReducer,
  initHistory,
  type HistoryAction,
  type HistoryState,
} from './useLineHistory';

const RUNS = { numRuns: 200 } as const;

/** Operaciones aleatorias aplicables al reducer (T = number). */
type Op =
  | { type: 'push'; value: number }
  | { type: 'undo' }
  | { type: 'redo' };

const arbOp: fc.Arbitrary<Op> = fc.oneof(
  fc.integer({ min: -1000, max: 1000 }).map((value) => ({ type: 'push', value }) as Op),
  fc.constant({ type: 'undo' } as Op),
  fc.constant({ type: 'redo' } as Op),
);

/** Aplica una secuencia de operaciones al reducer desde `initHistory(seed)`. */
function run(seed: number, ops: readonly Op[]): HistoryState<number> {
  return ops.reduce<HistoryState<number>>(
    (state, op) => historyReducer(state, op as HistoryAction<number>),
    initHistory(seed),
  );
}

describe('historyReducer (reducer puro de deshacer/rehacer)', () => {
  // Invariante: present SIEMPRE está definido tras cualquier secuencia de ops.
  it('present siempre está definido tras cualquier secuencia de operaciones', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.array(arbOp, { maxLength: 40 }),
        (seed, ops) => {
          const state = run(seed, ops);
          expect(typeof state.present).toBe('number');
          expect(Number.isNaN(state.present)).toBe(false);
        },
      ),
      RUNS,
    );
  });

  // Invariante: undo y redo son NO-OP en los límites (sin pasado / sin futuro).
  it('undo sin pasado y redo sin futuro son no-op (misma identidad de estado)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.array(arbOp, { maxLength: 40 }),
        (seed, ops) => {
          const state = run(seed, ops);
          if (state.past.length === 0) {
            // Sin pasado: undo devuelve el MISMO objeto (no-op, Req 8.3).
            expect(historyReducer(state, { type: 'undo' })).toBe(state);
          }
          if (state.future.length === 0) {
            // Sin futuro: redo devuelve el MISMO objeto (no-op, Req 8.4).
            expect(historyReducer(state, { type: 'redo' })).toBe(state);
          }
        },
      ),
      RUNS,
    );
  });

  // Invariante: undo/redo son inversos cuando ambos aplican.
  it('undo y redo son inversos cuando ambos aplican (ida y vuelta)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.array(arbOp, { maxLength: 40 }),
        (seed, ops) => {
          const state = run(seed, ops);
          // undo → redo vuelve al estado original cuando había pasado.
          if (state.past.length > 0) {
            const undone = historyReducer(state, { type: 'undo' });
            const redone = historyReducer(undone, { type: 'redo' });
            expect(redone).toEqual(state);
          }
          // redo → undo vuelve al estado original cuando había futuro.
          if (state.future.length > 0) {
            const redone = historyReducer(state, { type: 'redo' });
            const undone = historyReducer(redone, { type: 'undo' });
            expect(undone).toEqual(state);
          }
        },
      ),
      RUNS,
    );
  });

  // Feature: transmigraph-ux, Property 13: Rehacer tras deshacer restaura el
  // estado deshecho. **Validates: Requirements 8.1, 8.2**
  it('Property 13: redo tras undo restaura el present deshecho', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        // Al menos un push garantiza que exista pasado (canUndo) antes del undo.
        fc.array(fc.integer({ min: -1000, max: 1000 }), { minLength: 1, maxLength: 30 }),
        (seed, values) => {
          // Secuencia de pushes: deja un present bien definido con pasado no vacío.
          const pushed = values.reduce<HistoryState<number>>(
            (state, value) => historyReducer(state, { type: 'push', value }),
            initHistory(seed),
          );
          expect(pushed.past.length).toBeGreaterThan(0); // canUndo

          const before = pushed.present; // present ANTES del undo
          const undone = historyReducer(pushed, { type: 'undo' });
          const redone = historyReducer(undone, { type: 'redo' });

          // redo tras undo restaura exactamente el present deshecho (Req 8.1, 8.2).
          expect(redone.present).toBe(before);
        },
      ),
      RUNS,
    );
  });

  // Feature: transmigraph-ux, Property 14: Una edición nueva tras deshacer
  // descarta la pila de rehacer. **Validates: Requirements 8.5**
  it('Property 14: un push tras undo deja future vacío (canRedo === false)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.array(fc.integer({ min: -1000, max: 1000 }), { minLength: 1, maxLength: 30 }),
        fc.integer({ min: -1000, max: 1000 }),
        (seed, values, newValue) => {
          const pushed = values.reduce<HistoryState<number>>(
            (state, value) => historyReducer(state, { type: 'push', value }),
            initHistory(seed),
          );
          const undone = historyReducer(pushed, { type: 'undo' });
          // Tras el undo con pasado, hay algo en future (canRedo === true).
          expect(undone.future.length).toBeGreaterThan(0);

          // Una edición nueva DESCARTA la pila de rehacer por completo (Req 8.5).
          const afterPush = historyReducer(undone, { type: 'push', value: newValue });
          expect(afterPush.future.length).toBe(0); // canRedo === false
          expect(afterPush.present).toBe(newValue);
        },
      ),
      RUNS,
    );
  });
});

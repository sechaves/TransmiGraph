// ui/editor/useLineHistory.ts — Historial genérico de deshacer/rehacer (Req 8).
//
// Hook de estado de UI (NO toca el core) para soportar Deshacer (Ctrl+Z) y
// Rehacer (Ctrl+Y) sobre un estado arbitrario `T` (p. ej. el conjunto de
// Líneas del jugador). El Line_Editor integrará este hook en Task 8.3; aquí
// solo vive la mecánica del historial.
//
// MODELO: un `HistoryState<T>` guarda tres piezas (patrón past/present/future):
//   - `past`:    pila de estados anteriores (el tope es el inmediatamente previo).
//   - `present`: estado actual, SIEMPRE definido.
//   - `future`:  pila de estados deshechos disponibles para rehacer (el tope es
//                el siguiente a rehacer).
//
// SEMÁNTICA de las acciones (sobre el reducer puro, probable sin montar React):
//   - PUSH(next):  mueve `present` a `past`, pone `next` como `present` y DESCARTA
//                  `future` por completo (Req 8.5: una edición nueva tras deshacer
//                  descarta la pila de rehacer).
//   - UNDO:        si hay pasado, mueve `present` a `future` y saca el tope de
//                  `past` como nuevo `present`; no-op en el límite (Req 8.1, 8.3).
//   - REDO:        simétrico: si hay futuro, mueve `present` a `past` y saca el
//                  tope de `future` como nuevo `present`; no-op en el límite
//                  (Req 8.2, 8.4).
//   - RESET(value): reinicia el historial a `{ past:[], present:value, future:[] }`.
//
// El reducer `historyReducer` y los tipos `HistoryState<T>` / `HistoryAction<T>`
// se EXPORTAN para poder probar la mecánica como función pura con fast-check
// (sin montar React). El hook `useLineHistory` es un envoltorio fino con
// `useReducer` + `useMemo`/`useCallback` que expone la API de conveniencia.
//
// _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

import { useCallback, useMemo, useReducer } from 'react';

/** Estado del historial: pila de pasado, presente y pila de futuro (Req 8). */
export interface HistoryState<T> {
  /** Estados anteriores; el ÚLTIMO elemento es el inmediatamente previo. */
  readonly past: readonly T[];
  /** Estado actual; siempre definido. */
  readonly present: T;
  /** Estados deshechos para rehacer; el ÚLTIMO es el siguiente a rehacer. */
  readonly future: readonly T[];
}

/** Acciones que el reducer de historial entiende (Req 8). */
export type HistoryAction<T> =
  | { type: 'push'; value: T } // edición nueva; descarta la pila de redo (Req 8.5)
  | { type: 'undo' } //            deshacer (Req 8.1); no-op sin pasado (Req 8.3)
  | { type: 'redo' } //            rehacer (Req 8.2); no-op sin futuro (Req 8.4)
  | { type: 'reset'; value: T }; // reinicia el historial a `value`

/**
 * Construye el estado inicial del historial a partir de `present`.
 * `past` y `future` arrancan vacíos (no hay nada que deshacer ni rehacer).
 */
export function initHistory<T>(present: T): HistoryState<T> {
  return { past: [], present, future: [] };
}

/**
 * Reducer PURO del historial. No muta la entrada: devuelve siempre un estado
 * nuevo (o el mismo por identidad cuando la acción es un no-op en el límite).
 *
 * Invariante clave: `present` SIEMPRE está definido tras cualquier acción.
 */
export function historyReducer<T>(
  state: HistoryState<T>,
  action: HistoryAction<T>,
): HistoryState<T> {
  switch (action.type) {
    case 'push': {
      // Mover present → past, poner value como present y DESCARTAR future (Req 8.5).
      return {
        past: [...state.past, state.present],
        present: action.value,
        future: [],
      };
    }
    case 'undo': {
      // No-op si no hay pasado (Req 8.3): el estado no cambia.
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        // El present actual pasa a lo alto de la pila de rehacer.
        future: [...state.future, state.present],
      };
    }
    case 'redo': {
      // No-op si no hay futuro (Req 8.4): el estado no cambia.
      if (state.future.length === 0) return state;
      const next = state.future[state.future.length - 1]!;
      return {
        past: [...state.past, state.present],
        present: next,
        future: state.future.slice(0, -1),
      };
    }
    case 'reset': {
      return initHistory(action.value);
    }
  }
}

/** API pública del hook de historial (Req 8). */
export interface LineHistory<T> {
  /** Estado actual del historial. */
  readonly present: T;
  /** `true` si hay al menos un estado al que deshacer. */
  readonly canUndo: boolean;
  /** `true` si hay al menos un estado al que rehacer. */
  readonly canRedo: boolean;
  /** Aplica una edición nueva; descarta la pila de rehacer (Req 8.5). */
  push(next: T): void;
  /** Deshace la última edición; no-op en el límite (Req 8.1, 8.3). */
  undo(): void;
  /** Rehace la última edición deshecha; no-op en el límite (Req 8.2, 8.4). */
  redo(): void;
  /** Reinicia el historial con `value` como presente y pilas vacías. */
  reset(value: T): void;
}

/**
 * Hook de historial de deshacer/rehacer sobre un estado genérico `T`.
 *
 * Internamente usa `useReducer(historyReducer, initHistory(initial))`. Las
 * funciones `push`/`undo`/`redo`/`reset` son estables (memorizadas) y
 * `canUndo`/`canRedo` se derivan del tamaño de las pilas.
 */
export function useLineHistory<T>(initial: T): LineHistory<T> {
  const [state, dispatch] = useReducer(
    historyReducer as (s: HistoryState<T>, a: HistoryAction<T>) => HistoryState<T>,
    initial,
    initHistory,
  );

  const push = useCallback((next: T) => dispatch({ type: 'push', value: next }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback((value: T) => dispatch({ type: 'reset', value }), []);

  return useMemo<LineHistory<T>>(
    () => ({
      present: state.present,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      push,
      undo,
      redo,
      reset,
    }),
    [state, push, undo, redo, reset],
  );
}

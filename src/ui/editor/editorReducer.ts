// ui/editor/editorReducer.ts — Reductor PURO del editor de mapas (lienzo en blanco).
//
// Modelo de grafo COMPLETO (opción A): el editor solo coloca Estaciones en un
// lienzo. No hay avenidas que trazar: cualquier par de Estaciones queda
// conectado por el modelo. Por eso este reducer ya no maneja `edges` ni la
// acción ADD_EDGE.
//
// Lógica PURA: no importa React, no muta `state`, sin efectos, siempre devuelve
// un `MapData` nuevo. No llama a `loadMap` (la validación en vivo es del
// componente MapEditor).
//
// Orden determinista: `stations` queda SIEMPRE ordenado ascendente por `id`.
//
// Ids (ADD_STATION): menor entero >= 0 no usado (reusa huecos tras un borrado).
// Acciones dirigidas a un id inexistente devuelven el estado sin cambios.

import type { MapData, ShapeType, StationData } from '../../core/map.ts';

export type EditorAction =
  | { type: 'ADD_STATION'; x: number; y: number }
  | { type: 'MOVE_STATION'; id: number; x: number; y: number }
  | { type: 'DELETE_STATION'; id: number }
  | { type: 'SET_TYPE'; id: number; shape: ShapeType }
  | { type: 'SET_STAGE'; id: number; stage: number }
  | { type: 'LOAD'; data: MapData };

/** Estado inicial vacío (lienzo en blanco) para el componente MapEditor. */
export const initialEditorState: MapData = { stations: [] };

const DEFAULT_TYPE: ShapeType = 'circle';
const DEFAULT_STAGE = 1;

/** Menor entero >= 0 que no aparece como id de ninguna Estación. */
function nextStationId(stations: readonly StationData[]): number {
  const used = new Set<number>();
  for (const s of stations) used.add(s.id);
  let id = 0;
  while (used.has(id)) id++;
  return id;
}

/** Devuelve `stations` ordenado ascendentemente por id (copia nueva). */
function sortedById(stations: readonly StationData[]): StationData[] {
  return [...stations].sort((a, b) => a.id - b.id);
}

export function editorReducer(state: MapData, action: EditorAction): MapData {
  switch (action.type) {
    case 'ADD_STATION': {
      // Nueva Estación con id único, coords redondeadas a entero y Tipo/Etapa
      // por defecto.
      const station: StationData = {
        id: nextStationId(state.stations),
        x: Math.round(action.x),
        y: Math.round(action.y),
        type: DEFAULT_TYPE,
        stage: DEFAULT_STAGE,
      };
      return { stations: sortedById([...state.stations, station]) };
    }

    case 'MOVE_STATION': {
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id
            ? { ...s, x: Math.round(action.x), y: Math.round(action.y) }
            : { ...s },
        ),
      };
    }

    case 'DELETE_STATION': {
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations
          .filter((s) => s.id !== action.id)
          .map((s) => ({ ...s })),
      };
    }

    case 'SET_TYPE': {
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id ? { ...s, type: action.shape } : { ...s },
        ),
      };
    }

    case 'SET_STAGE': {
      if (!state.stations.some((s) => s.id === action.id)) return state;
      const stage = Number.isFinite(action.stage)
        ? Math.max(1, Math.trunc(action.stage))
        : DEFAULT_STAGE;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id ? { ...s, stage } : { ...s },
        ),
      };
    }

    case 'LOAD': {
      return { stations: sortedById(action.data.stations.map((s) => ({ ...s }))) };
    }
  }
}
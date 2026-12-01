// ui/editor/editorReducer.ts — Reductor PURO del editor de mapas (Req 13.1-13.3, 13.8).
//
// Esta es lógica PURA: no importa React, no muta `state`, no tiene efectos
// secundarios y siempre devuelve un `MapData` nuevo. Por eso vive en
// `ui/editor/` pero puede probarse en node/jsdom sin montar componentes.
//
// NO llama a `loadMap`: la validación en vivo es responsabilidad del
// componente `MapEditor` (tarea 8.2). Aquí solo editamos la estructura.
//
// Invariantes de orden (deterministas, para snapshots y comparaciones):
//   - `stations` queda SIEMPRE ordenado de forma ascendente por `id`.
//   - `edges` conserva el orden de inserción; cada arista nueva se añade al
//     final. Borrar una Estación elimina sus Avenidas preservando el orden
//     relativo de las restantes.
//
// Criterio de ids (ADD_STATION): se asigna el MENOR entero >= 0 que no esté
// en uso. Esto es reproducible y, al reusar huecos tras un borrado, mantiene
// los ids compactos y predecibles en tests.
//
// Ids inexistentes / entradas inválidas: toda acción dirigida a un `id` que no
// existe (MOVE_STATION, DELETE_STATION, SET_TYPE, SET_STAGE) devuelve el estado
// SIN cambios, sin lanzar. ADD_EDGE ignora bucles (u === v), extremos
// inexistentes y duplicados (en cualquier orden {u,v} o {v,u}).

import type { MapData, ShapeType, StationData, EdgeData } from '../../core/map.ts';

export type EditorAction =
  | { type: 'ADD_STATION'; x: number; y: number }
  | { type: 'MOVE_STATION'; id: number; x: number; y: number }
  | { type: 'DELETE_STATION'; id: number }
  | { type: 'SET_TYPE'; id: number; shape: ShapeType }
  | { type: 'SET_STAGE'; id: number; stage: number }
  | { type: 'ADD_EDGE'; u: number; v: number }
  | { type: 'LOAD'; data: MapData };

/** Estado inicial vacío para el componente `MapEditor` (tarea 8.2). */
export const initialEditorState: MapData = { stations: [], edges: [] };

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

/** Copia defensiva de un MapData: nuevos arrays y objetos. */
function cloneMap(data: MapData): MapData {
  return {
    stations: data.stations.map((s) => ({ ...s })),
    edges: data.edges.map((e) => ({ ...e })),
  };
}

export function editorReducer(state: MapData, action: EditorAction): MapData {
  switch (action.type) {
    case 'ADD_STATION': {
      // Req 13.1: nueva Estación con id único, coords redondeadas a Cuadrito
      // entero y Tipo/Etapa por defecto.
      const station: StationData = {
        id: nextStationId(state.stations),
        x: Math.round(action.x),
        y: Math.round(action.y),
        type: DEFAULT_TYPE,
        stage: DEFAULT_STAGE,
      };
      return {
        stations: sortedById([...state.stations, station]),
        edges: state.edges.map((e) => ({ ...e })),
      };
    }

    case 'MOVE_STATION': {
      // Req 13.2: reubica una Estación a coords enteras. Id inexistente => no-op.
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id
            ? { ...s, x: Math.round(action.x), y: Math.round(action.y) }
            : { ...s },
        ),
        edges: state.edges.map((e) => ({ ...e })),
      };
    }

    case 'DELETE_STATION': {
      // Req 13.3: elimina la Estación y toda Avenida con ella como extremo.
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations
          .filter((s) => s.id !== action.id)
          .map((s) => ({ ...s })),
        edges: state.edges
          .filter((e) => e.u !== action.id && e.v !== action.id)
          .map((e) => ({ ...e })),
      };
    }

    case 'SET_TYPE': {
      if (!state.stations.some((s) => s.id === action.id)) return state;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id ? { ...s, type: action.shape } : { ...s },
        ),
        edges: state.edges.map((e) => ({ ...e })),
      };
    }

    case 'SET_STAGE': {
      // Etapa entera >= 1. Un valor inválido se corrige (clamp a 1 y truncado
      // a entero) para no dejar el estado en forma no serializable por loadMap.
      if (!state.stations.some((s) => s.id === action.id)) return state;
      const stage = Number.isFinite(action.stage)
        ? Math.max(1, Math.trunc(action.stage))
        : DEFAULT_STAGE;
      return {
        stations: state.stations.map((s) =>
          s.id === action.id ? { ...s, stage } : { ...s },
        ),
        edges: state.edges.map((e) => ({ ...e })),
      };
    }

    case 'ADD_EDGE': {
      // Agrega {u,v} solo si ambos existen, no es bucle y no está duplicada
      // (en cualquier orden). En otro caso, no-op.
      const { u, v } = action;
      if (u === v) return state;
      const ids = new Set(state.stations.map((s) => s.id));
      if (!ids.has(u) || !ids.has(v)) return state;
      const exists = state.edges.some(
        (e) => (e.u === u && e.v === v) || (e.u === v && e.v === u),
      );
      if (exists) return state;
      const edge: EdgeData = { u, v };
      return {
        stations: state.stations.map((s) => ({ ...s })),
        edges: [...state.edges.map((e) => ({ ...e })), edge],
      };
    }

    case 'LOAD': {
      // Reemplaza el estado por una copia defensiva, respetando el orden por id.
      const copy = cloneMap(action.data);
      return { stations: sortedById(copy.stations), edges: copy.edges };
    }
  }
}

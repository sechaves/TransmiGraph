// core/lines.ts — Line_Edit_Module (Req 15, 16.17-16.22).
//
// `editLines` es la ÚNICA función que aplica una edición de Líneas. Es PURA:
// no muta el estado recibido y devuelve `{ state, notice? }` con el estado
// nuevo y un Aviso opcional (Req 15.15). La comparten el Line_Editor
// (Modo_Evaluación, Task 10) y la simulación (Modo_Partida, Task 11 / `step`).
//
// CONTRATO DEL ESTADO `S`
// -----------------------
// `editLines<S extends EditableState>` exige lo mínimo que la función necesita
// leer y reescribir:
//
//   - `lines: Line[]`      las Líneas vigentes (se lee y se reemplaza por una
//                          copia nueva; nunca se muta la recibida).
//   - `map: GameMap`       para resolver qué pares de Estaciones son Avenidas y
//                          con qué Peso (determina NO_AVENUE y el Tramo_Eliminado).
//   - `retiring?: number[]` ids de las Líneas_en_Retirada (Req 16.17, 16.28).
//                          En Modo_Evaluación es `undefined` o `[]`: no hay
//                          ninguna Línea_en_Retirada (Req 15.3). Es la marca
//                          autoritativa de retirada; NO existe un campo
//                          `retiring` en `Line`, para que `GameState` (que ya
//                          lleva `retiring: number[]`) satisfaga el contrato sin
//                          duplicar la información.
//   - `buses?: BusLike[]`  Buses de la partida (Modo_Partida). En Modo_Evaluación
//                          es `undefined`: no hay Buses, de modo que `shorten`
//                          nunca produce BUS_ON_SEGMENT y `delete` elimina la
//                          Línea de inmediato sin Aviso.
//
// `GameState` de `core/game.ts` (Task 11) incluye exactamente estos campos
// (`lines`, `map`, `retiring`, `buses`), así que satisface `EditableState` y
// puede llamar a `editLines` sin adaptadores.
//
// SEMÁNTICA de `extend` y `close` (decisiones documentadas)
// ---------------------------------------------------------
//   - `extend({ line, station })`: añade `station` por la Punta a la que es
//     adyacente por Avenida. Si es adyacente solo a la cola (tail) se añade al
//     final; si solo a la cabeza (head) se añade al principio; si es adyacente a
//     AMBAS Puntas se elige la cola (tail) de forma determinista. Si no es
//     adyacente por Avenida a ninguna de las dos Puntas → `NO_AVENUE`.
//   - `close({ line })`: cierra en ciclo (`closed = true`) si la última y la
//     primera Estación están unidas por una Avenida y la Línea tiene n ≥ 3. Si
//     no hay Avenida última-primera → `NO_AVENUE`; si n < 3 o la Línea ya está
//     cerrada, se rechaza sin cambios con `CYCLE_NO_SHORTEN` (no es un ciclo
//     válido / nada que cerrar). `CYCLE_NO_SHORTEN` se reutiliza como Aviso de
//     "operación de ciclo inválida" porque su mensaje ("debe borrar la Línea
//     completa") es el consejo correcto también aquí.

import type { GameMap } from './map';
import type { Line } from './expanded';

export type LineEdit =
  | { type: 'create'; stations: number[] } // trazar (primer tramo)
  | { type: 'extend'; line: number; station: number } // extender por una Punta
  | { type: 'shorten'; line: number; end: 'head' | 'tail' } // acortar desde una Punta
  | { type: 'close'; line: number } // cerrar en ciclo
  | { type: 'delete'; line: number }; // borrar

export type NoticeCode =
  | 'NO_AVENUE' // 15.2  unir Estaciones sin Avenida
  | 'NOT_FROM_END' // 15.5  acortar fuera de una Punta
  | 'SHORTEN_MIN' // 15.6  acortar camino con n = 2
  | 'CYCLE_NO_SHORTEN' // acortar/cerrar un ciclo inválido
  | 'MAX_LINES' // 15.7  crear la 13.ª Línea
  | 'MAX_LINES_RETIRING' // 16.22 13.ª contando Líneas_en_Retirada
  | 'BUS_ON_SEGMENT' // 16.20 acortar con un Bus en el tramo o sus extremos
  | 'RETIRING' // 16.21 editar una Línea_en_Retirada (máxima prioridad)
  | 'DELETE_DEFERRED'; // 16.19 borrar con Buses en tránsito

export interface Notice {
  code: NoticeCode;
  message: string; // en español
}

// Textos de cada Aviso en español. Los consumen el Line_Editor (Req 15.16) y el
// HUD (Req 18.9). Exportado para que la UI no duplique las cadenas.
export const NOTICE_MESSAGES: Readonly<Record<NoticeCode, string>> = {
  NO_AVENUE: 'Las líneas solo recorren avenidas: esas estaciones no están unidas por una avenida.',
  NOT_FROM_END: 'Las líneas solo se acortan desde una punta; no se parten por el medio.',
  SHORTEN_MIN: 'No se puede acortar más: debe borrar la línea completa.',
  CYCLE_NO_SHORTEN: 'No se puede acortar un ciclo: debe borrar la línea completa.',
  MAX_LINES: 'Máximo de 12 líneas.',
  MAX_LINES_RETIRING:
    'Máximo de 12 líneas; el cupo se libera cuando los buses de la línea en retirada lleguen a la siguiente estación.',
  BUS_ON_SEGMENT: 'No se puede acortar ahora: hay un bus en ese tramo. Inténtalo en unos segundos.',
  RETIRING: 'Esta línea se está retirando.',
  DELETE_DEFERRED: 'La línea se eliminará cuando sus buses lleguen a la siguiente estación.',
};

// Paleta fija de 12 colores distinguibles, uno por cupo de Línea (Req 15.7).
// El color de una Línea se deriva de su id: `LINE_COLORS[id % 12]`.
export const LINE_COLORS: readonly string[] = [
  '#e6194b', // rojo
  '#3cb44b', // verde
  '#4363d8', // azul
  '#f58231', // naranja
  '#911eb4', // morado
  '#42d4f4', // cian
  '#f032e6', // magenta
  '#bfef45', // lima
  '#fabed4', // rosa
  '#469990', // teal
  '#9a6324', // marrón
  '#808000', // oliva
];

export const MAX_LINES = 12;

// Tipo mínimo que `editLines` necesita leer de un Bus (Req 16.20). `SimBus` de
// `core/game.ts` lo satisface estructuralmente (tiene `line`, `from`, `to`,
// `progress`). Un Bus "circula por una Avenida" cuando avanza entre `from` y
// `to`; su posición extrema relevante para `shorten` es `from`/`to`.
export interface BusLike {
  line: number; // id de la Línea del Bus
  from: number; // id de la Estación de origen de la Avenida actual
  to: number; // id de la Estación de destino de la Avenida actual
  progress: number; // distancia recorrida en la Avenida actual (0 = en `from`)
}

// Contrato mínimo del estado que `editLines` lee y reescribe. Ver cabecera.
export interface EditableState {
  lines: Line[];
  map: GameMap;
  retiring?: number[];
  buses?: BusLike[];
}

function notice(code: NoticeCode): Notice {
  return { code, message: NOTICE_MESSAGES[code] };
}

// ¿Existe una Avenida (no dirigida) entre `u` y `v` en el mapa? La adyacencia es
// simétrica, basta consultar desde `u`.
function isAvenue(map: GameMap, u: number, v: number): boolean {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return false;
  for (const edge of neighbors) {
    if (edge.to === v) return true;
  }
  return false;
}

// Menor id entero >= 0 no usado por ninguna Línea vigente ni en retirada.
function nextLineId(lines: readonly Line[], retiring: readonly number[]): number {
  const used = new Set<number>();
  for (const line of lines) used.add(line.id);
  for (const id of retiring) used.add(id);
  let id = 0;
  while (used.has(id)) id++;
  return id;
}

function colorForId(id: number): string {
  return LINE_COLORS[id % LINE_COLORS.length];
}

function findLine(lines: readonly Line[], id: number): Line | undefined {
  return lines.find((l) => l.id === id);
}

function isRetiring(state: EditableState, id: number): boolean {
  return (state.retiring ?? []).includes(id);
}

// Reemplaza (inmutablemente) la Línea con id `line.id` por `line`.
function replaceLine(lines: readonly Line[], line: Line): Line[] {
  return lines.map((l) => (l.id === line.id ? line : l));
}

// Resultado sin cambios: devuelve el mismo estado y, si se indica, un Aviso.
function unchanged<S extends EditableState>(state: S, code?: NoticeCode): { state: S; notice?: Notice } {
  return code === undefined ? { state } : { state, notice: notice(code) };
}

// editLines — aplica UNA edición de Líneas. Pura: `state` no se muta.
//
// Reglas en ORDEN DE PRIORIDAD (Req 15.1-15.7, 16.19-16.22):
//   1. RETIRING           (extend/shorten/close sobre Línea_en_Retirada)
//   2. MAX_LINES / MAX_LINES_RETIRING (create con 12 Líneas)
//   3. NO_AVENUE          (create/extend por par sin Avenida)
//   4. shorten            (NOT_FROM_END / SHORTEN_MIN / CYCLE_NO_SHORTEN / BUS_ON_SEGMENT)
//   5. delete             (inmediato en Evaluación; diferido/retirada en Partida)
export function editLines<S extends EditableState>(state: S, edit: LineEdit): { state: S; notice?: Notice } {
  // --- Regla 1: Línea_en_Retirada (máxima prioridad, Req 16.21) ---
  if (edit.type === 'extend' || edit.type === 'shorten' || edit.type === 'close') {
    if (isRetiring(state, edit.line)) return unchanged(state, 'RETIRING');
  }

  switch (edit.type) {
    case 'create':
      return applyCreate(state, edit.stations);
    case 'extend':
      return applyExtend(state, edit.line, edit.station);
    case 'shorten':
      return applyShorten(state, edit.line, edit.end);
    case 'close':
      return applyClose(state, edit.line);
    case 'delete':
      return applyDelete(state, edit.line);
  }
}

// --- create ---------------------------------------------------------------
function applyCreate<S extends EditableState>(state: S, stations: number[]): { state: S; notice?: Notice } {
  // Regla 2: cupo de 12 contando las Líneas_en_Retirada (Req 15.7, 16.22).
  const retiring = state.retiring ?? [];
  const occupied = state.lines.length + retiring.length;
  if (occupied >= MAX_LINES) {
    return unchanged(state, retiring.length > 0 ? 'MAX_LINES_RETIRING' : 'MAX_LINES');
  }

  // Regla 3: cada par consecutivo debe ser una Avenida (Req 15.1, 15.2).
  if (stations.length < 2) return unchanged(state, 'NO_AVENUE');
  for (let i = 0; i + 1 < stations.length; i++) {
    if (!isAvenue(state.map, stations[i], stations[i + 1])) return unchanged(state, 'NO_AVENUE');
  }

  const id = nextLineId(state.lines, retiring);
  const line: Line = { id, color: colorForId(id), stations: [...stations], closed: false };
  return { state: { ...state, lines: [...state.lines, line] } };
}

// --- extend ---------------------------------------------------------------
function applyExtend<S extends EditableState>(
  state: S,
  lineId: number,
  station: number,
): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'NO_AVENUE');

  const seq = line.stations;
  const head = seq[0];
  const tail = seq[seq.length - 1];
  const adjTail = isAvenue(state.map, tail, station);
  const adjHead = isAvenue(state.map, head, station);

  // Regla 3: sin Avenida a ninguna Punta → NO_AVENUE (Req 15.2).
  if (!adjTail && !adjHead) return unchanged(state, 'NO_AVENUE');

  // Adyacente a ambas Puntas → se elige la cola (tail) de forma determinista.
  const next: Line = adjTail
    ? { ...line, stations: [...seq, station] }
    : { ...line, stations: [station, ...seq] };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

// --- shorten --------------------------------------------------------------
function applyShorten<S extends EditableState>(
  state: S,
  lineId: number,
  end: 'head' | 'tail',
): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'NOT_FROM_END');

  // Acortar un ciclo no está permitido (debe borrarse, Req 15: ciclo).
  if (line.closed) return unchanged(state, 'CYCLE_NO_SHORTEN');

  const seq = line.stations;
  // Camino con n = 2: no se puede acortar, hay que borrar (Req 15.6).
  if (seq.length <= 2) return unchanged(state, 'SHORTEN_MIN');

  // La Estación a quitar y la Avenida (Tramo_Eliminado) que la une a la Línea.
  const removed = end === 'tail' ? seq[seq.length - 1] : seq[0];
  const neighbor = end === 'tail' ? seq[seq.length - 2] : seq[1];

  // Regla 4 (Modo_Partida, Req 16.20): algún Bus de esta Línea (activo o en
  // retirada) circula por la Avenida que se quitaría o está en una de sus dos
  // Estaciones extremas → BUS_ON_SEGMENT.
  if (busOnSegment(state.buses, lineId, removed, neighbor)) {
    return unchanged(state, 'BUS_ON_SEGMENT');
  }

  // shorten válido: quita la Estación y la Avenida de la Punta; n_j baja 1 (Req 15.4).
  const nextStations = end === 'tail' ? seq.slice(0, -1) : seq.slice(1);
  const next: Line = { ...line, stations: nextStations };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

// ¿Hay un Bus de la Línea `lineId` sobre la Avenida `a`-`b` o en una de sus
// Estaciones extremas? Una Avenida `{from,to}` coincide con `a`-`b` sin importar
// el sentido. "En una Estación extrema" = la posición actual del Bus (la
// Estación donde está, o una de las dos de la Avenida que recorre) es `a` o `b`.
function busOnSegment(buses: BusLike[] | undefined, lineId: number, a: number, b: number): boolean {
  if (buses === undefined) return false;
  for (const bus of buses) {
    if (bus.line !== lineId) continue;
    const onRemovedAvenue =
      (bus.from === a && bus.to === b) || (bus.from === b && bus.to === a);
    if (onRemovedAvenue) return true;
    // En reposo o en tránsito, `from`/`to` son las dos Estaciones de contacto.
    if (bus.from === a || bus.to === a || bus.from === b || bus.to === b) return true;
  }
  return false;
}

// --- close ----------------------------------------------------------------
function applyClose<S extends EditableState>(state: S, lineId: number): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'CYCLE_NO_SHORTEN');

  const seq = line.stations;
  // Ya cerrada, o menos de 3 Estaciones: no es un cierre de ciclo válido.
  if (line.closed || seq.length < 3) return unchanged(state, 'CYCLE_NO_SHORTEN');

  // Regla 3: última y primera deben estar unidas por una Avenida (Req 15.2).
  if (!isAvenue(state.map, seq[seq.length - 1], seq[0])) return unchanged(state, 'NO_AVENUE');

  const next: Line = { ...line, closed: true };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

// --- delete ---------------------------------------------------------------
function applyDelete<S extends EditableState>(state: S, lineId: number): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state);

  // Modo_Evaluación (sin Buses): elimina la Línea de inmediato, sin Aviso (Req 15.3).
  if (state.buses === undefined) {
    return { state: { ...state, lines: state.lines.filter((l) => l.id !== lineId) } };
  }

  // Modo_Partida (Req 16.17-16.19): la Línea sale de H de inmediato y pasa a
  // Línea_en_Retirada; `step` (Task 11) completa la eliminación de sus Buses.
  const retiring = state.retiring ?? [];
  const nextState = {
    ...state,
    lines: state.lines.filter((l) => l.id !== lineId),
    retiring: retiring.includes(lineId) ? retiring : [...retiring, lineId],
  };

  // Si algún Bus de la Línea circula por una Avenida (en tránsito), Aviso diferido.
  const busTravelling = state.buses.some((b) => b.line === lineId && b.progress > 0);
  return busTravelling ? { state: nextState, notice: notice('DELETE_DEFERRED') } : { state: nextState };
}

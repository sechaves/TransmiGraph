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
//   - `extend({ line, station, end? })`: añade `station` por una Punta. Si viene
//     `end` ('head'|'tail') y esa Punta es adyacente por Avenida, crece SIEMPRE
//     por ella (la Punta que el jugador agarró; evita el bug "borde opuesto" en
//     el grafo completo del Modo_Partida). Si no viene `end` (o la Punta pedida
//     no es adyacente), se decide por adyacencia: adyacente solo a la cola (tail)
//     → al final; solo a la cabeza (head) → al principio; a AMBAS → cola (tail)
//     determinista. Si no es adyacente por Avenida a ninguna Punta → `NO_AVENUE`.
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
  // `end` es ADITIVO (feature edicion-partida, Fase 1): fija POR QUÉ Punta
  // crece la extensión (la que el jugador agarró). Si no viene, `applyExtend`
  // cae al comportamiento previo por adyacencia (prefiere la cola), de modo que
  // el Modo_Evaluación y las pruebas existentes no cambian.
  | { type: 'extend'; line: number; station: number; end?: 'head' | 'tail' } // extender por una Punta
  | { type: 'shorten'; line: number; end: 'head' | 'tail' } // acortar desde una Punta
  | { type: 'close'; line: number } // cerrar en ciclo
  | { type: 'delete'; line: number } // borrar
  // --- Edición interior (Req 11, Task 11.1): ramas ADITIVAS. No alteran la
  //     semántica de las cinco ramas anteriores ni sus pruebas. Como el grafo
  //     del mapa es COMPLETO (ver core/map.ts), cualquier par de Estaciones es
  //     una Avenida, de modo que insertar o reordenar Estaciones NUNCA produce
  //     NO_AVENUE; por eso estas ramas no consultan el mapa para validar
  //     adyacencia (sí respetan RETIRING y BUS_ON_SEGMENT como `shorten`).
  | { type: 'insert'; line: number; index: number; station: number } // insertar en posición interior
  | { type: 'removeAt'; line: number; index: number } // quitar una Estación interior
  | { type: 'move'; line: number; from: number; to: number }; // reordenar dentro de la Línea

export type NoticeCode =
  | 'NO_AVENUE' // 15.2  unir Estaciones sin Avenida
  | 'NOT_FROM_END' // 15.5  acortar fuera de una Punta
  | 'SHORTEN_MIN' // 15.6  acortar camino con n = 2
  | 'CYCLE_NO_SHORTEN' // acortar/cerrar un ciclo inválido
  | 'MAX_LINES' // 15.7  crear la 11.ª Línea
  | 'MAX_LINES_RETIRING' // 16.22 11.ª contando Líneas_en_Retirada
  | 'BUS_ON_SEGMENT' // 16.20 acortar con un Bus en el tramo o sus extremos
  | 'RETIRING' // 16.21 editar una Línea_en_Retirada (máxima prioridad)
  | 'DELETE_DEFERRED' // 16.19 borrar con Buses en tránsito
  | 'BACKTRACK'; // K1    volver directamente a la Estación anterior (A-B-A)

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
  MAX_LINES: 'Máximo de 10 líneas.',
  MAX_LINES_RETIRING:
    'Máximo de 10 líneas; el cupo se libera cuando los buses de la línea en retirada lleguen a la siguiente estación.',
  BUS_ON_SEGMENT: 'No se puede acortar ahora: hay un bus en ese tramo. Inténtalo en unos segundos.',
  RETIRING: 'Esta línea se está retirando.',
  DELETE_DEFERRED: 'La línea se eliminará cuando sus buses lleguen a la siguiente estación.',
  BACKTRACK: 'Una troncal no puede volver directamente a la estación anterior.',
};

// Paleta fija de 12 colores distinguibles (Req 15.7).
// Paleta con más colores que cupos: los ids 0-9 de las 10 Líneas posibles usan
// 10 colores distintos de los 12 disponibles.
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

export const MAX_LINES = 10;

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
//   2. MAX_LINES / MAX_LINES_RETIRING (create con 10 Líneas)
//   3. NO_AVENUE          (create/extend por par sin Avenida)
//   4. shorten            (NOT_FROM_END / SHORTEN_MIN / CYCLE_NO_SHORTEN / BUS_ON_SEGMENT)
//   5. delete             (inmediato en Evaluación; diferido/retirada en Partida)
export function editLines<S extends EditableState>(state: S, edit: LineEdit): { state: S; notice?: Notice } {
  // --- Regla 1: Línea_en_Retirada (máxima prioridad, Req 16.21) ---
  // Las ediciones interiores (`insert`/`removeAt`/`move`) también mutan una
  // Línea existente, así que respetan la misma prioridad de retirada que
  // `extend`/`shorten`/`close` (Req 11.2 / 16.21).
  if (
    edit.type === 'extend' ||
    edit.type === 'shorten' ||
    edit.type === 'close' ||
    edit.type === 'insert' ||
    edit.type === 'removeAt' ||
    edit.type === 'move'
  ) {
    if (isRetiring(state, edit.line)) return unchanged(state, 'RETIRING');
  }

  switch (edit.type) {
    case 'create':
      return applyCreate(state, edit.stations);
    case 'extend':
      return applyExtend(state, edit.line, edit.station, edit.end);
    case 'shorten':
      return applyShorten(state, edit.line, edit.end);
    case 'close':
      return applyClose(state, edit.line);
    case 'delete':
      return applyDelete(state, edit.line);
    case 'insert':
      return applyInsert(state, edit.line, edit.index, edit.station);
    case 'removeAt':
      return applyRemoveAt(state, edit.line, edit.index);
    case 'move':
      return applyMove(state, edit.line, edit.from, edit.to);
  }
}

// --- create ---------------------------------------------------------------
function applyCreate<S extends EditableState>(state: S, stations: number[]): { state: S; notice?: Notice } {
  // Regla 2: cupo de 10 contando las Líneas_en_Retirada (Req 15.7, 16.22).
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

  // K1 (Req 1.2): no permitir Backtrack. Si existe un patrón A-B-A incrustado
  // (`stations[i] === stations[i + 2]`), la Línea rebotaría a la Estación
  // anterior → BACKTRACK.
  for (let i = 0; i + 2 < stations.length; i++) {
    if (stations[i] === stations[i + 2]) return unchanged(state, 'BACKTRACK');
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
  end?: 'head' | 'tail',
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

  // Elección de la Punta por la que crecer (feature edicion-partida, Fase 1):
  //   - Si viene `end` (la Punta que el jugador AGARRÓ) y esa Punta es
  //     adyacente por Avenida a `station`, se respeta: la conexión crece SIEMPRE
  //     desde la estación seleccionada, no desde el extremo opuesto (bug "borde
  //     opuesto" en el grafo completo del Modo_Partida).
  //   - Si no viene `end`, o la Punta pedida NO es adyacente por Avenida, se cae
  //     al comportamiento previo por adyacencia: adyacente a ambas Puntas →
  //     cola (tail) determinista; solo a una → esa. Así el Modo_Evaluación y las
  //     pruebas existentes (que no pasan `end`) no cambian.
  let useTail: boolean;
  if (end === 'tail' && adjTail) {
    useTail = true;
  } else if (end === 'head' && adjHead) {
    useTail = false;
  } else {
    useTail = adjTail;
  }

  // K1 (Req 1.1, 1.3): no permitir Backtrack (rebote inmediato A-B-A). La
  // Estación nueva se añade siempre por el extremo elegido; si coincide con la
  // penúltima de ese extremo (cola: `seq[n-2]`; cabeza: `seq[1]`), la Línea
  // volvería directamente a la Estación anterior → BACKTRACK.
  const penultimate = useTail ? seq[seq.length - 2] : seq[1];
  if (penultimate === station) return unchanged(state, 'BACKTRACK');

  const next: Line = useTail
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

// --- insert (Req 11.1) ----------------------------------------------------
// Inserta `station` en la posición INTERIOR `index` de la Línea. "Interior"
// significa estrictamente entre dos Estaciones consecutivas: 0 < index < n.
// Insertar en una Punta (index 0 o index n) NO es tarea de `insert`: para las
// Puntas ya existe `extend`; un index fuera del rango interior se rechaza con
// `NOT_FROM_END` (reutilizado: "no se edita por una Punta con esta operación").
//
// Como el grafo del mapa es COMPLETO, los dos nuevos pares consecutivos que la
// inserción crea (vecino-izq → station y station → vecino-der) son Avenidas
// válidas, así que no hay NO_AVENUE que comprobar. En Modo_Partida, si un Bus
// de la Línea ocupa el tramo afectado (la Avenida vecino-izq ↔ vecino-der que
// se parte en dos, o sus Estaciones extremas), se rechaza con BUS_ON_SEGMENT,
// reusando el mismo criterio que `shorten`.
function applyInsert<S extends EditableState>(
  state: S,
  lineId: number,
  index: number,
  station: number,
): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'NOT_FROM_END');

  const seq = line.stations;
  // index interior estricto: 0 < index < n (ni cabeza ni cola; para eso, extend).
  if (!Number.isInteger(index) || index <= 0 || index >= seq.length) {
    return unchanged(state, 'NOT_FROM_END');
  }

  // Tramo afectado: la Avenida entre las Estaciones que rodean el punto de
  // inserción (la que se "parte" al meter `station` en medio).
  const left = seq[index - 1];
  const right = seq[index];
  if (busOnSegment(state.buses, lineId, left, right)) {
    return unchanged(state, 'BUS_ON_SEGMENT');
  }

  const nextStations = [...seq.slice(0, index), station, ...seq.slice(index)];
  const next: Line = { ...line, stations: nextStations };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

// --- removeAt (Req 11.2) --------------------------------------------------
// Quita la Estación INTERIOR en `index`: 0 < index < n-1 (ni la cabeza ni la
// cola; para quitar una Punta existe `shorten`). Un index fuera del rango
// interior se rechaza con `NOT_FROM_END`. Si quitar dejaría la Línea con menos
// de 2 Estaciones, se rechaza con `SHORTEN_MIN` (igual que `shorten`: habría
// que borrar la Línea completa). Respeta RETIRING (arriba) y BUS_ON_SEGMENT con
// la misma prioridad y criterio que `shorten`.
function applyRemoveAt<S extends EditableState>(
  state: S,
  lineId: number,
  index: number,
): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'NOT_FROM_END');

  const seq = line.stations;
  // index interior estricto: 0 < index < n-1.
  if (!Number.isInteger(index) || index <= 0 || index >= seq.length - 1) {
    return unchanged(state, 'NOT_FROM_END');
  }

  // Quitar no puede dejar la Línea con < 2 Estaciones (hay que borrarla).
  if (seq.length - 1 < 2) return unchanged(state, 'SHORTEN_MIN');

  // Tramo afectado: la Estación a quitar y sus dos vecinas (sus dos Avenidas se
  // fusionan en una). Reusa el criterio de `shorten` para BUS_ON_SEGMENT.
  const removed = seq[index];
  const prevNeighbor = seq[index - 1];
  const nextNeighbor = seq[index + 1];
  if (
    busOnSegment(state.buses, lineId, prevNeighbor, removed) ||
    busOnSegment(state.buses, lineId, removed, nextNeighbor)
  ) {
    return unchanged(state, 'BUS_ON_SEGMENT');
  }

  const nextStations = [...seq.slice(0, index), ...seq.slice(index + 1)];
  const next: Line = { ...line, stations: nextStations };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

// --- move (Req 11, reordenar) ---------------------------------------------
// Mueve la Estación en el índice `from` a la posición `to` dentro de la misma
// Línea, conservando el resto del orden relativo. Es la edición de menor
// prioridad: implementación simple y correcta. Valida que ambos índices estén
// dentro del rango [0, n). Como el grafo es COMPLETO, cualquier orden resultante
// recorre Avenidas válidas. `from === to` es un no-op aceptado (sin cambios).
function applyMove<S extends EditableState>(
  state: S,
  lineId: number,
  from: number,
  to: number,
): { state: S; notice?: Notice } {
  const line = findLine(state.lines, lineId);
  if (line === undefined) return unchanged(state, 'NOT_FROM_END');

  const seq = line.stations;
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < seq.length;
  if (!inRange(from) || !inRange(to)) return unchanged(state, 'NOT_FROM_END');
  if (from === to) return { state };

  const nextStations = [...seq];
  const [moved] = nextStations.splice(from, 1);
  nextStations.splice(to, 0, moved);
  const next: Line = { ...line, stations: nextStations };
  return { state: { ...state, lines: replaceLine(state.lines, next) } };
}

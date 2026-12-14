// core/sim/step.ts — Simulation_Engine (Req 16, 17).
//
// `step(state, dt)` es la ÚNICA función que avanza una partida. Es PURA (Req 16.1):
// no muta `state` ni produce efectos y avanza el Tiempo_de_Juego solo con `dt`
// (Req 16.2). Subdivide `dt` en subpasos de a lo sumo `MAX_SUBSTEP = 0.1 s` para
// que un `dt` grande (pestaña en segundo plano) no salte Estaciones, y en cada
// subpaso aplica los eventos en un ORDEN FIJO y determinista (Req 16.42):
//
//   1) revelado de Etapas          (Req 16.3)            — Task 11.1 (implementado)
//   2) apariciones de Pasajeros    (Req 16.4)            — Task 11.1 (implementado)
//   3) movimiento de Buses         (Req 16.10, 12, 13)   — Task 11.1 (implementado)
//   4) descensos y entregas        (Req 16.34-39)        — Task 11.2
//   5) abordajes                   (Req 16.38)           — Task 11.2
//   6) recálculo de Rutas          (Req 16.15-16, 34)    — Task 11.2
//   7) incremento de ω             (Req 17)              — Task 12
//   8) chequeo de derrota/victoria (Req 17, 18)          — Task 12
//
// ALCANCE DE TASK 11.1
// --------------------
// Esta tarea implementa SÓLIDAMENTE los pasos 1, 2 y 3 y deja el estado y los
// ganchos listos para 11.2 y Task 12. Los pasos 4-8 están marcados con
// comentarios "// Task 11.2" / "// Task 12" y, de momento, son no-ops puras que
// devuelven el estado sin cambios. El siguiente subagente los rellena sin tocar
// la estructura de `step`.
//
// MODELO DE SENTIDO_DE_MARCHA (Req 16.5, 16.6, 16.11-16.13)
// ---------------------------------------------------------
// `direction = +1` significa recorrer `line.stations` en el orden del arreglo
// (índice creciente: stations[i] -> stations[i+1]); `direction = -1` significa
// recorrerlo en orden decreciente. `from`/`to` son las dos Estaciones de la
// Avenida que el Bus recorre ahora y `progress` la distancia ya recorrida
// (0 = en `from`). El tiempo de recorrer una Avenida de Peso w es w s, porque
// BUS_SPEED = 1 Cuadrito/s (Req 16.10).
//
//   - Línea en CAMINO: el i-ésimo Bus activo (1-based) sale de la primera
//     Estación si i es impar y de la última si i es par (Req 16.5). Al llegar a
//     una Punta invierte `direction` y REBOTA (Req 16.11).
//   - Línea en CICLO: todos los Buses salen de la primera Estación con
//     `direction = +1` (Req 16.6) y nunca invierten el sentido; al llegar a la
//     última Estación cruzan la Avenida de cierre última->primera (Req 16.12).
//     Un ciclo cerrado en partida conserva el `direction` de cada Bus (Req 16.13).

import type { GameMap, ShapeType } from '../map';
import type { Line, ExpandedNode } from '../expanded';
import { buildExpanded } from '../expanded';
import type { LineEdit, Notice } from '../lines';
import { editLines } from '../lines';
import type { Graph } from '../dijkstra';
import { dijkstra, pathTo } from '../dijkstra';
import type { Passenger, Schedule } from '../passengers';
import { generatePassengers, buildSchedule } from '../passengers';
import { buildStationRevealTimes } from '../revealOrder';
import type { EvalResult } from '../evaluate';
import { evaluate } from '../evaluate';

// --- Constantes del motor (del diseño) ------------------------------------

export const BUS_SPEED = 100; // 100 Cuadritos/s (K2 mejoras-core: Buses mucho más rápidos)
export const MAX_SUBSTEP = 0.1; // s de Tiempo_de_Juego por subpaso
export const WAIT_LIMIT = 60; // s de espera antes de la derrota (Req 17.4, Task 12)
export const GAME_DURATION = 420; // Duración_de_Partida en s (7:00): estaciones aparecen hasta ~390 s (Req 17.6) y +30 s finales sin nuevas estaciones para ver si la red sobrevive.
const STAGE_INTERVAL = 7; // s entre revelados de Etapa (Req 16.3)

// Cantidad de Buses activos de una Línea de n Estaciones: 1 + ⌊n/5⌋ (Req 16.7).
// n = 4 -> 1, n = 5 -> 2, n = 12 -> 3.
export function busesFor(n: number): number {
  return 1 + Math.floor(n / 5);
}

// --- Tipos del estado de partida (del diseño) -----------------------------

export type BusStatus = 'active' | 'retiring'; // 'retiring' = Bus_en_Retirada (Req 16, Task 11.2)
export type PassengerStatus = 'waiting' | 'onboard' | 'delivered';

export interface SimBus {
  id: number;
  index: number; // orden de creación global (desempate determinista)
  line: number; // id de la Línea
  status: BusStatus;
  from: number; // Estación de origen de la Avenida actual
  to: number; // Estación de destino de la Avenida actual
  progress: number; // distancia recorrida en la Avenida actual (0 = en `from`)
  direction: 1 | -1; // Sentido_de_Marcha; se conserva al cerrar ciclo (Req 16.13)
  onboard: number[]; // ids de Pasajeros a bordo (se llena en Task 11.2)
}

export interface RouteHint {
  nextStation: number;
  line: number;
}

export interface SimPassenger {
  id: number;
  origin: number;
  type: ShapeType;
  // Instante de aparición (de `Passenger`); permite reconstruir P para `evaluate`
  // (Task 12.2). OPCIONAL de forma ADITIVA: `spawnPassengers` siempre lo fija al
  // copiar `Passenger.appearsAt`, y `finalize` lo pasa a `evaluate` (que de hecho
  // solo usa id/origin/type). Es opcional para no exigirlo en Pasajeros creados a
  // mano en pruebas; un valor ausente se trata como 0 al construir P.
  appearsAt?: number;
  status: PassengerStatus;
  at: number | null; // Estación donde espera (null si a bordo o entregado)
  bus: number | null; // id del Bus donde viaja (null si no está a bordo)
  omega: number; // ω(p): tiempo esperando (Req 17.1)
  route: RouteHint | null; // Ruta vigente hacia su Tipo (Task 11.2)
}

export interface GameState {
  time: number; // Tiempo_de_Juego acumulado
  map: GameMap;
  seed: number;
  stage: number; // Etapa vigente (Etapa 1 visible al empezar)
  lines: Line[];
  buses: SimBus[];
  retiring: number[]; // ids de Líneas_en_Retirada (ocupan cupo y color, Req 16.17, 16.28)
  passengers: SimPassenger[]; // aparecidos (waiting/onboard/delivered)
  pending: Passenger[]; // futuros, ordenados por appearsAt
  delivered: number;
  outcome: 'playing' | 'win' | 'lose';
  pendingEdits: LineEdit[]; // ediciones de Líneas por aplicar con editLines (Task 11.2)
  lastNotices: Notice[]; // Avisos producidos por la última aplicación de `pendingEdits` (HUD, Task 13)
  // Resultado de la evaluación final, fijado UNA vez al declararse win/lose
  // (Task 12.2, Req 17.5-17.7, 16.43). `undefined` mientras `outcome === 'playing'`.
  // Lo rellena `checkOutcome` llamando a `evaluate(P, map, k, lines)` con la Etapa
  // vigente k = stage y P = Pasajeros aparecidos en [0, time]. La Task 13 lo lee
  // para las pantallas finales; en derrota la UI fija 0★ (Req 18.6) aunque aquí se
  // guarde tal cual lo da `evaluate`.
  result?: EvalResult;
  // Red_Referencia FACTIBLE (optimo-referencia, Req 7.1, 7.4). Si está presente,
  // la evaluación final (`finalize`) usa `S_ref` en vez del óptimo clásico
  // `Σ d*_k`: se pasa a `evaluate` como `{ reference }`, de modo que el cociente
  // sea `r = S_H / S_ref` y las Estrellas comparen dos redes factibles. Es un
  // dato de entrada del Core (parseado fuera por la capa de datos), NO un
  // acoplamiento Core→UI, con el MISMO patrón aditivo que `stationRevealTimes`.
  // `undefined` preserva el comportamiento clásico de la partida.
  reference?: Line[];
}

// =============================================================================
// createGame — estado inicial de una partida (Req 16.1).
// =============================================================================
//
// `pending` contiene TODOS los Pasajeros futuros de la partida completa. Se
// generan con `evalStage = map.stageCount` (la última Etapa m), cuyo horizonte
// es el cerrado [0, 420] (Duración_de_Partida). Así `pending` cubre los 420 s
// de juego y `step` solo tiene que mover a `passengers` los que su `appearsAt`
// ya alcanzó el Tiempo_de_Juego. La generación es independiente de las Líneas
// del jugador (Req 8.3), de modo que fijar el horizonte a m aquí es correcto.
export function createGame(
  seed: number,
  map: GameMap,
  lines: Line[],
  options?: { reference?: Line[] },
): GameState {
  // Calendario de revelado estación-por-estación: sincroniza la aparición de
  // Pasajeros con lo que el jugador ve, de modo que ningún Pasajero nazca con
  // un Tipo destino cuya Estación aún no apareció (evita pérdidas imposibles).
  // NO cambia V_k ni la evaluación (siguen por Etapa).
  const stationRevealTimes = buildStationRevealTimes(map);
  const schedule: Schedule = buildSchedule(map, map.stageCount, stationRevealTimes);
  const pending = generatePassengers(seed, map, schedule); // ya ordenado por appearsAt

  const buses: SimBus[] = [];
  let index = 0;
  // Buses iniciales de cada Línea, en orden de id de Línea (determinista).
  for (const line of sortedById(lines)) {
    for (const bus of createBusesForLine(line, map, index)) {
      buses.push(bus);
    }
    index += busesFor(line.stations.length);
  }

  return {
    time: 0,
    map,
    seed,
    stage: 1, // Etapa 1 visible al comenzar (Req 16.3: la Etapa 1 se revela en t = 0)
    lines: lines.map(cloneLine),
    buses,
    retiring: [],
    passengers: [],
    pending,
    delivered: 0,
    outcome: 'playing',
    pendingEdits: [],
    lastNotices: [],
    // Red_Referencia opcional (optimo-referencia, Req 7.1, 7.4), inyectada como
    // dato de entrada igual que `stationRevealTimes`. Si `options?.reference` es
    // `undefined`, el estado no lleva referencia y la partida evalúa en modo
    // clásico. El 4.º parámetro es opcional: las llamadas `createGame(seed, map,
    // lines)` existentes siguen compilando sin cambios.
    reference: options?.reference,
  };
}

// =============================================================================
// queueEdit — encola una edición de Líneas para que `step` la aplique (Req 16.15).
// =============================================================================
//
// La UI (Line_Editor en Modo_Partida) NO llama a `editLines` directamente: las
// ediciones deben aplicarse dentro del Tiempo_de_Juego, en el ORDEN FIJO de un
// subpaso y con H reconstruido de forma determinista. `queueEdit` es PURA y
// devuelve un estado nuevo con `edit` añadida a `pendingEdits`; el siguiente
// `step` la consume (ver `applyPendingEdits`). Así la UI solo necesita
// `step(state, dt)` y `queueEdit(state, edit)`, ambas puras.
export function queueEdit(state: GameState, edit: LineEdit): GameState {
  return { ...state, pendingEdits: [...state.pendingEdits, edit] };
}

// Copia superficial-pero-segura de una Línea (el arreglo `stations` se clona).
function cloneLine(line: Line): Line {
  return { id: line.id, color: line.color, stations: [...line.stations], closed: line.closed };
}

// Líneas ordenadas por id ascendente (iteración determinista).
function sortedById(lines: readonly Line[]): Line[] {
  return [...lines].sort((a, b) => a.id - b.id);
}

// =============================================================================
// Creación de Buses de una Línea (Req 16.5, 16.6, 16.7).
// =============================================================================
//
// Devuelve los `busesFor(n)` Buses activos de `line`, con `index` global
// empezando en `startIndex`. En CAMINO alterna Puntas: el i-ésimo Bus (1-based)
// sale de la primera Estación si i es impar y de la última si i es par. En
// CICLO todos salen de la primera Estación con `direction = +1`.
//
// Delega la construcción de CADA Bus en `makeBusForLine` (refactor aditivo del
// bugfix `partida-buses-en-vivo`), que recibe el `ordinal` 0-based. El mapeo es
// idéntico al histórico: antes el bucle era `i = 1..count` con `id = busId(.., i-1)`
// y `globalIndex = startIndex + (i-1)`, y la paridad `fromFirst = i % 2 === 1`.
// Con `ordinal = i - 1`, eso equivale a `globalIndex = startIndex + ordinal`,
// `id = busId(.., ordinal)` y `fromFirst = ordinal % 2 === 0` (ver `makeBusForLine`).
function createBusesForLine(line: Line, map: GameMap, startIndex: number): SimBus[] {
  const count = busesFor(line.stations.length);
  const result: SimBus[] = [];
  for (let ordinal = 0; ordinal < count; ordinal++) {
    result.push(makeBusForLine(line, map, ordinal, startIndex + ordinal));
  }
  return result;
}

// Construye UN Bus de `line` dado su `ordinal` 0-based dentro de la Línea y su
// `globalIndex` (orden de creación global, desempate determinista). Centraliza
// la geometría CAMINO/CICLO y la alternancia de Puntas para que tanto la
// creación inicial (`createBusesForLine`) como la reconciliación en vivo
// (`reconcileBuses`) usen EXACTAMENTE la misma lógica e ids deterministas.
//
//   - CICLO: todos los Buses salen de la primera Estación (idx 0) con dir +1 (Req 16.6).
//   - CAMINO: ordinal PAR (equivale al "impar" 1-based) sale de la primera
//     Estación (idx 0, dir +1); ordinal IMPAR sale de la última (idx n-1, dir -1)
//     (Req 16.5).
//
// El id es siempre `busId(line.id, ordinal)`, de modo que dos Buses con el mismo
// ordinal nunca colisionan y la reconciliación puede crear solo los faltantes.
function makeBusForLine(line: Line, map: GameMap, ordinal: number, globalIndex: number): SimBus {
  const n = line.stations.length;
  const id = busId(line.id, ordinal);

  if (line.closed) {
    // CICLO: todos desde la primera Estación, sentido directo (+1) (Req 16.6).
    return spawnBus(id, globalIndex, line, map, 0, 1);
  }
  // CAMINO: ordinal par -> primera Estación (+1); impar -> última Estación (-1)
  // (Req 16.5). Equivale al criterio 1-based `i % 2 === 1` con `i = ordinal + 1`.
  const fromFirst = ordinal % 2 === 0;
  const startIdx = fromFirst ? 0 : n - 1;
  const dir: 1 | -1 = fromFirst ? 1 : -1;
  return spawnBus(id, globalIndex, line, map, startIdx, dir);
}

// Id determinista de un Bus a partir de (lineId, ordinal dentro de la Línea).
// Separa por Línea con una zancada amplia para evitar colisiones.
const BUS_ID_STRIDE = 1000;
function busId(lineId: number, ordinal: number): number {
  return lineId * BUS_ID_STRIDE + ordinal;
}

// Construye un Bus situado en la Estación `line.stations[stationIdx]` con el
// Sentido_de_Marcha `dir`, calculando su primera Avenida (from -> to). Si la
// Línea no tiene una Avenida siguiente (n < 2, o degenerada), el Bus queda en
// reposo con `from === to` y `progress = 0`.
function spawnBus(
  id: number,
  index: number,
  line: Line,
  map: GameMap,
  stationIdx: number,
  dir: 1 | -1,
): SimBus {
  const from = line.stations[stationIdx];
  const step = nextAvenue(line, map, stationIdx, dir);
  return {
    id,
    index,
    line: line.id,
    status: 'active',
    from,
    to: step.to,
    progress: 0,
    direction: step.direction,
    onboard: [],
  };
}

// =============================================================================
// reconcileBuses — reconciliación de Buses tras ediciones en vivo (bugfix
// `partida-buses-en-vivo`, paso 0.b de `subStep`).
// =============================================================================
//
// PROBLEMA: los Buses solo nacían en `createGame`. Una Línea creada o extendida
// EN VIVO (vía `queueEdit` -> `applyPendingEdits` -> `editLines`) reescribe
// `state.lines` pero nunca toca `state.buses`, de modo que la Línea viva queda
// con menos Buses que `busesFor(n)` (típicamente 0 en una partida arrancada sin
// Líneas) y ningún Pasajero puede abordar.
//
// ARREGLO (puro y mínimo, SOLO crea Buses): para cada Línea VIVA (en
// `state.lines`, EXCLUYENDO las ids en `state.retiring`), recorrida en orden
// ASCENDENTE de id, garantiza que tenga `busesFor(n)` Buses creando únicamente
// los faltantes con `makeBusForLine` (misma geometría e ids deterministas).
//
//   - `want = busesFor(line.stations.length)`; `have = nº de Buses con bus.line === line.id`.
//   - Si `have < want`, crea los Buses de ordinal en `[have, want)` (ids
//     `busId(line.id, ordinal)`, sin colisión con los existentes).
//   - El `index` global de los Buses nuevos continúa de forma creciente a partir
//     de `1 + max(index existente)` (o 0 si no hay ningún Bus), para preservar el
//     orden determinista de `moveBuses`/`processArrivals`.
//   - NO toca Buses existentes; NO crea Buses para Líneas en `retiring`; NO
//     elimina Buses si `have > want` (eso lo gestiona la retirada u otro flujo).
//
// Si ninguna Línea necesita Buses nuevos, devuelve `state` SIN cambios (misma
// referencia) para no perturbar la igualdad estructural que exige Preservation.
export function reconcileBuses(state: GameState): GameState {
  const retiringSet = new Set(state.retiring);

  // Conteo de Buses por id de Línea (incluye activos y en retirada: el cupo de
  // una Línea viva lo cubren sus Buses existentes de cualquier status).
  const haveByLine = new Map<number, number>();
  // Índice global siguiente: 1 + max(index existente), o 0 si no hay Buses.
  let maxIndex = -1;
  for (const bus of state.buses) {
    haveByLine.set(bus.line, (haveByLine.get(bus.line) ?? 0) + 1);
    if (bus.index > maxIndex) maxIndex = bus.index;
  }
  let nextIndex = maxIndex + 1;

  // Líneas vivas (no en retirada) en orden ascendente de id (determinista).
  const liveLines = sortedById(state.lines.filter((l) => !retiringSet.has(l.id)));

  const created: SimBus[] = [];
  for (const line of liveLines) {
    const want = busesFor(line.stations.length);
    const have = haveByLine.get(line.id) ?? 0;
    // Crea solo los Buses faltantes para los ordinales en [have, want).
    for (let ordinal = have; ordinal < want; ordinal++) {
      created.push(makeBusForLine(line, state.map, ordinal, nextIndex));
      nextIndex += 1;
    }
  }

  // Nada que crear: identidad (misma referencia) para Preservation.
  if (created.length === 0) return state;

  return { ...state, buses: [...state.buses, ...created] };
}

// =============================================================================
// Geometría del recorrido de una Línea (Req 16.11, 16.12, 16.13).
// =============================================================================
//
// Dada la posición de un Bus en el índice `stationIdx` de `line.stations` y su
// `direction`, calcula la siguiente Estación del trayecto (Siguiente_Parada) y
// el `direction` resultante tras un posible rebote:
//
//   - CAMINO: avanza al índice contiguo en el sentido `dir`. Si ya está en una
//     Punta (índice 0 con dir -1, o índice n-1 con dir +1), REBOTA: invierte el
//     sentido y toma el índice contiguo del otro lado (Req 16.11).
//   - CICLO: avanza circularmente en el sentido `dir`; al pasar de la última a
//     la primera Estación (o viceversa) usa la Avenida de cierre (Req 16.12). El
//     sentido nunca se invierte (Req 16.13).
//
// Devuelve el id de la Estación destino y el `direction` con el que el Bus la
// recorre (igual que `dir` salvo rebote en camino).
interface NextAvenue {
  to: number;
  toIdx: number;
  direction: 1 | -1;
}
function nextAvenue(line: Line, _map: GameMap, stationIdx: number, dir: 1 | -1): NextAvenue {
  const seq = line.stations;
  const n = seq.length;
  const from = seq[stationIdx];

  // Línea degenerada (una sola Estación o menos): el Bus queda en reposo.
  if (n <= 1) {
    return { to: from, toIdx: stationIdx, direction: dir };
  }

  if (line.closed) {
    // CICLO: avance circular, sin invertir el sentido (Req 16.12, 16.13).
    const toIdx = (stationIdx + dir + n) % n;
    return { to: seq[toIdx], toIdx, direction: dir };
  }

  // CAMINO: rebote en las Puntas (Req 16.11).
  let nextIdx = stationIdx + dir;
  let nextDir: 1 | -1 = dir;
  if (nextIdx < 0 || nextIdx >= n) {
    // En una Punta: invierte el sentido y toma la Estación contigua interior.
    nextDir = (dir === 1 ? -1 : 1) as 1 | -1;
    nextIdx = stationIdx + nextDir;
    // n === 2 cae aquí sin problema: desde cualquier Punta vuelve a la otra.
  }
  return { to: seq[nextIdx], toIdx: nextIdx, direction: nextDir };
}

// Peso de la Avenida u-v según el mapa (w s de recorrido). `undefined` si u-v no
// es una Avenida existente. Un Bus con `from === to` (reposo) no consulta esto.
function avenueWeight(map: GameMap, u: number, v: number): number | undefined {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return undefined;
  for (const edge of neighbors) {
    if (edge.to === v) return edge.w;
  }
  return undefined;
}

// Índice de una Estación dentro del arreglo de la Línea. -1 si no está.
function indexInLine(line: Line, station: number): number {
  return line.stations.indexOf(station);
}

// =============================================================================
// step — avance puro de la partida (Req 16.1, 16.2).
// =============================================================================
export function step(state: GameState, dt: number): GameState {
  // No se avanza el estado si la partida terminó, ni con `dt` no positivo.
  if (state.outcome !== 'playing' || !(dt > 0)) {
    return state;
  }

  // Subdivisión de `dt` en subpasos de a lo sumo MAX_SUBSTEP (Req 16.2 + diseño).
  // `step` es pura: partimos de una copia y la vamos reemplazando por subpaso.
  // `lastNotices` se reinicia UNA vez por llamada a `step` (no por subpaso) y se
  // va acumulando: así el HUD ve todos los Avisos de este `step` aunque las
  // ediciones se consuman en un subpaso y haya subpasos posteriores sin Avisos.
  let current = state.lastNotices.length === 0 ? state : { ...state, lastNotices: [] };
  let remaining = dt;
  while (remaining > 0) {
    const subdt = Math.min(MAX_SUBSTEP, remaining);
    current = subStep(current, subdt);
    remaining -= subdt;
    if (current.outcome !== 'playing') break; // Task 12: detenerse al terminar.
  }
  return current;
}

// Un subpaso: aplica los eventos en el ORDEN FIJO del diseño (Req 16.42).
//
// El orden es: 0) aplicar las ediciones encoladas (Req 16.15-16.17); 1) revelar
// Etapas; 2) aparecer Pasajeros; 3) mover Buses registrando a qué Estaciones
// llegan; 4-6) procesar cada llegada (entregas, descensos, recálculo de Rutas,
// abordajes) y completar la retirada de los Buses_en_Retirada; 7-8) ω y outcome
// (Task 12, no-ops aquí).
function subStep(state: GameState, subdt: number): GameState {
  // 0) Ediciones de Líneas encoladas (Req 16.15-16.17, 16.19-16.22). Se aplican
  //    ANTES de mover: los que esperan recalcularán Ruta con el H ya reconstruido
  //    (sin las Líneas_en_Retirada ni los Tramos_Eliminados) en el paso 6.
  const edited = applyPendingEdits(state);

  // 0.b) Reconciliación de Buses (bugfix `partida-buses-en-vivo`). Tras aplicar
  //      las ediciones, cada Línea VIVA (no en retirada) debe tener `busesFor(n)`
  //      Buses: `reconcileBuses` crea SOLO los faltantes de las Líneas nuevas o
  //      extendidas en vivo, antes de revelar Etapas, mover y procesar abordajes,
  //      para que los Pasajeros puedan subir en este mismo subpaso. Es identidad
  //      si no falta ningún Bus (no perturba inputs no afectados). El resto del
  //      subpaso parte de `reconciled` en lugar de `edited`.
  const reconciled = reconcileBuses(edited);

  const time = reconciled.time + subdt;

  // 1) Revelado de Etapas (Req 16.3).
  const stage = revealStages(reconciled.map, time);

  // 2) Apariciones de Pasajeros (Req 16.4).
  const { passengers, pending } = spawnPassengers(reconciled.passengers, reconciled.pending, time);

  // 2.b) Abordaje de los Buses POSADOS en una Estación (bugfix `partida-abordaje`,
  //      causa raíz H1). El abordaje de `processArrivals` es "disparado-por-llegada":
  //      solo corre para las Estaciones que un Bus CRUZA (registradas en `arrivals`
  //      por `moveBuses`). Un Bus activo recién nacido en la primera Estación de su
  //      Línea-camino (o cualquier Bus posado con `progress === 0`) NUNCA registra
  //      una llegada a esa Estación —ya "salió"— de modo que el Pasajero que espera
  //      allí no sube hasta que el Bus REBOTA y REGRESA (`2*w/BUS_SPEED` s), lo que
  //      con Pesos reales supera el límite de espera y el Pasajero pierde 'waiting'.
  //      `boardRestingBuses` sube a los Pasajeros elegibles de la Estación en la que
  //      un Bus activo está posado, ANTES de moverlo, de modo que el abordaje no
  //      dependa de la velocidad del Bus. Es identidad si ningún Bus activo está
  //      posado o ningún Pasajero elegible espera (no perturba inputs no afectados).
  const boarded = boardRestingBuses({
    ...reconciled,
    time,
    stage,
    passengers,
    pending,
  });

  // 3) Movimiento de Buses (Req 16.10-16.13, 16.23). Devuelve los Buses movidos y,
  //    por Bus, la secuencia de Estaciones a las que llegó en este subpaso.
  const { buses, arrivals } = moveBuses(boarded.buses, boarded.lines, boarded.map, subdt);

  let next: GameState = {
    ...boarded,
    time,
    stage,
    buses,
  };

  // 4-6) Procesar las llegadas: entregas, descensos por Transbordo/falta de Ruta,
  //      recálculo de Rutas de los de a bordo, abordajes de los que esperan, y la
  //      finalización de la retirada (Descenso_Forzado + eliminación del Bus).
  //      (Req 16.24-16.27, 16.32-16.39.)
  next = processArrivals(next, arrivals);

  // 6b) Recálculo de Rutas de TODOS los que esperan sobre el H vigente
  //     (Req 16.14, 16.16): tras aplicar ediciones y abordajes, todo Pasajero en
  //     'waiting' debe tener la Ruta coherente con H para poder abordar el próximo
  //     Bus correcto.
  next = refreshWaitingRoutes(next);

  // 7) Incremento de ω de los Pasajeros que esperan (Req 17.1, 17.2). Se hace
  //    ANTES del chequeo (paso 8) para que, dentro del MISMO subpaso, cruzar el
  //    límite de espera se detecte de inmediato.
  next = incrementOmega(next, subdt);

  // 8) Chequeo de derrota/victoria y evaluación final (Req 17.3-17.7, 16.43).
  next = checkOutcome(next);

  return next;
}

// =============================================================================
// Paso 0 — aplicación de las ediciones encoladas (Req 16.15-16.17, 16.19-16.22).
// =============================================================================
//
// Consume `pendingEdits` en orden, delegando cada una en `editLines` (lines.ts),
// que ya decide todos los Avisos (RETIRING, BUS_ON_SEGMENT, MAX_LINES, etc.) y
// el paso de una Línea borrada a `retiring`. Acumula los Avisos en `lastNotices`
// para que el HUD (Task 13) los muestre, y vacía `pendingEdits`.
//
// Tras aplicar las ediciones:
//   - Los Buses de una Línea recién borrada (ya movida a `retiring` por
//     editLines) pasan a `status: 'retiring'`: un Bus_en_Retirada no sube
//     Pasajeros nuevos y, al llegar a su Estación_de_Descenso, baja a todos y se
//     elimina (Req 16.17, 16.23-16.27).
//   - Una Línea en `retiring` sin Buses ya libera cupo/color (Req 16.28); se
//     depura aquí por si una edición dejó una Línea retirada sin Buses.
function applyPendingEdits(state: GameState): GameState {
  // Sin ediciones: nada que aplicar. `lastNotices` NO se toca aquí (lo reinicia
  // `step` una vez por llamada; ver nota en `step`).
  if (state.pendingEdits.length === 0) return state;

  let current: GameState = state;
  // Acumula sobre los Avisos ya presentes de este `step` (subpasos previos).
  const notices: Notice[] = [...state.lastNotices];

  for (const edit of state.pendingEdits) {
    const result = editLines(current, edit);
    current = result.state;
    if (result.notice !== undefined) notices.push(result.notice);
  }

  // Los Buses de las Líneas_en_Retirada pasan a 'retiring' (Req 16.17).
  const retiringSet = new Set(current.retiring);
  const buses = current.buses.map((bus) =>
    retiringSet.has(bus.line) && bus.status !== 'retiring'
      ? { ...bus, status: 'retiring' as BusStatus }
      : bus,
  );

  return pruneEmptyRetiring({ ...current, buses, pendingEdits: [], lastNotices: notices });
}

// Elimina de `retiring` las Líneas que ya no tienen ningún Bus, liberando su
// cupo y su color dentro del máximo de 12 Líneas (Req 16.28).
function pruneEmptyRetiring(state: GameState): GameState {
  if (state.retiring.length === 0) return state;
  const linesWithBus = new Set(state.buses.map((b) => b.line));
  const retiring = state.retiring.filter((id) => linesWithBus.has(id));
  if (retiring.length === state.retiring.length) return state;
  return { ...state, retiring };
}

// --- Paso 1: revelado de Etapas (Req 16.3) --------------------------------
//
// La Etapa j se revela en (j-1)*7 s. La Etapa vigente en el instante `time` es
// 1 + ⌊time / 7⌋, acotada a `map.stageCount` (no se revela más allá de m).
function revealStages(map: GameMap, time: number): number {
  const revealed = 1 + Math.floor(time / STAGE_INTERVAL);
  return Math.min(revealed, map.stageCount);
}

// --- Paso 2: apariciones de Pasajeros (Req 16.4) --------------------------
//
// `pending` está ordenado por `appearsAt`. Mueve a `passengers` (status
// 'waiting') todos los Pasajeros cuyo `appearsAt <= time` y los saca de
// `pending`. Puro: devuelve arreglos nuevos.
function spawnPassengers(
  passengers: readonly SimPassenger[],
  pending: readonly Passenger[],
  time: number,
): { passengers: SimPassenger[]; pending: Passenger[] } {
  let cut = 0;
  while (cut < pending.length && pending[cut].appearsAt <= time) cut++;
  if (cut === 0) {
    return { passengers: [...passengers], pending: [...pending] };
  }

  const appeared = pending.slice(0, cut).map(
    (p): SimPassenger => ({
      id: p.id,
      origin: p.origin,
      type: p.type,
      appearsAt: p.appearsAt,
      status: 'waiting',
      at: p.origin,
      bus: null,
      omega: 0,
      route: null,
    }),
  );
  return {
    passengers: [...passengers, ...appeared],
    pending: pending.slice(cut),
  };
}

// --- Paso 3: movimiento de Buses (Req 16.10-16.13) ------------------------
//
// Avanza cada Bus `subdt * BUS_SPEED` a lo largo de su Avenida actual. Si llega
// o pasa `to` (progress >= w) consume el excedente avanzando a la siguiente
// Avenida del trayecto (rebote en camino / cierre en ciclo), repitiendo mientras
// quede distancia. El consumo del excedente mantiene el movimiento continuo
// aunque un subpaso cubra varias Avenidas pequeñas.
//
// NOTA (gancho Task 11.2): este paso solo mueve geometría. La llegada a una
// Estación dispara descensos/entregas/abordajes/recálculo en los pasos 4-6, que
// detectan "Bus que acaba de llegar" comparando `progress === 0` tras la
// transición. Para 11.1 basta con dejar los Buses en la Avenida correcta.
interface MoveResult {
  buses: SimBus[];
  // arrivals[busId] = Estaciones a las que ese Bus llegó durante el subpaso, en
  // orden de llegada. Vacío si el Bus no cruzó ninguna Estación.
  arrivals: Map<number, number[]>;
}

function moveBuses(
  buses: readonly SimBus[],
  lines: readonly Line[],
  map: GameMap,
  subdt: number,
): MoveResult {
  const lineById = new Map<number, Line>();
  for (const line of lines) lineById.set(line.id, line);

  // Orden determinista por index de creación (Req 16.42).
  const ordered = [...buses].sort((a, b) => a.index - b.index);
  const movedBuses: SimBus[] = [];
  const arrivals = new Map<number, number[]>();
  for (const bus of ordered) {
    // Un Bus_en_Retirada que ya pasa por `retiring` conserva su Línea aunque ésta
    // ya no esté en `lines`: su geometría se calcula con la Línea retirada.
    const line = lineById.get(bus.line) ?? retiringLine(lines, bus);
    const { bus: moved, stations } = advanceBus(bus, line, map, subdt);
    movedBuses.push(moved);
    if (stations.length > 0) arrivals.set(bus.id, stations);
  }
  return { buses: movedBuses, arrivals };
}

// Una Línea_en_Retirada ya no está en `lines`; sus Buses necesitan su geometría
// para terminar la Avenida en curso. Como no la tenemos a mano, se reconstruye
// una Línea mínima de dos Estaciones con la Avenida actual del Bus, suficiente
// para que `advanceBus` lo lleve hasta `to` (su Estación_de_Descenso) y pare.
function retiringLine(_lines: readonly Line[], bus: SimBus): Line | undefined {
  if (bus.from === bus.to) return undefined;
  return { id: bus.line, color: '', stations: [bus.from, bus.to], closed: false };
}

interface AdvanceResult {
  bus: SimBus;
  stations: number[]; // Estaciones alcanzadas en orden de llegada
}

// Avanza UN Bus `subdt * BUS_SPEED` Cuadritos. Puro: devuelve un Bus nuevo y la
// lista de Estaciones a las que llegó (cada cruce de `to`). Un Bus_en_Retirada
// (`status === 'retiring'`) se detiene en la PRIMERA Estación a la que llega
// (su Estación_de_Descenso, Req 16.23, 16.56-def): no sigue consumiendo excedente.
function advanceBus(bus: SimBus, line: Line | undefined, map: GameMap, subdt: number): AdvanceResult {
  const stations: number[] = [];
  // Bus de una Línea ya inexistente y sin Avenida válida: no se mueve.
  if (line === undefined) return { bus: { ...bus }, stations };
  // Bus en reposo (Línea degenerada: from === to): no hay nada que recorrer.
  if (bus.from === bus.to) return { bus: { ...bus }, stations };

  let from = bus.from;
  let to = bus.to;
  let progress = bus.progress + subdt * BUS_SPEED;
  let direction = bus.direction;

  // Consume el avance cruzando tantas Estaciones como haga falta.
  // Cota de seguridad: a lo sumo una vuelta completa de la Línea por subpaso
  // (los Pesos son >= 1 y subdt <= 0.1, así que el bucle es breve en la práctica).
  let guard = line.stations.length * 2 + Math.ceil(MAX_SUBSTEP * BUS_SPEED) + 2;
  for (;;) {
    const w = avenueWeight(map, from, to);
    // Avenida inexistente (Línea con pareja sin Avenida): el Bus se queda en el
    // extremo `from` en reposo hasta que una edición corrija la Línea.
    if (w === undefined) {
      return { bus: { ...bus, from, to, progress: 0, direction }, stations };
    }
    if (progress < w) break; // sigue dentro de esta Avenida

    // Llegó a `to`: registra la llegada a esa Estación.
    progress -= w;
    stations.push(to);

    // Un Bus_en_Retirada se detiene en su Estación_de_Descenso (la primera a la
    // que llega): no consume el excedente ni cruza más Avenidas (Req 16.23-16.24).
    if (bus.status === 'retiring') {
      return { bus: { ...bus, from: to, to, progress: 0, direction }, stations };
    }

    const arrivedIdx = indexInLine(line, to);
    if (arrivedIdx < 0) {
      // `to` ya no pertenece a la Línea (edición concurrente): reposo defensivo.
      return { bus: { ...bus, from: to, to, progress: 0, direction }, stations };
    }
    const next = nextAvenue(line, map, arrivedIdx, direction);
    from = to;
    to = next.to;
    direction = next.direction;

    if (from === to) {
      // Línea degenerada tras edición: reposo.
      return { bus: { ...bus, from, to, progress: 0, direction }, stations };
    }
    if (--guard <= 0) {
      // Salvaguarda determinista ante Pesos degenerados: deja el Bus en `from`.
      return { bus: { ...bus, from, to, progress: 0, direction }, stations };
    }
  }

  return { bus: { ...bus, from, to, progress, direction }, stations };
}

// Siguiente_Parada de un Bus: la Estación a la que llegará (su `to`). Un Bus en
// reposo (from === to) no tiene Siguiente_Parada distinta.
function nextStopOf(bus: SimBus): number {
  return bus.to;
}

// =============================================================================
// RUTAS EN H — primer "hop" de viaje de un camino mínimo (Req 16.14, 16.34).
// =============================================================================
//
// Reutiliza `buildExpanded` (expanded.ts) + `dijkstra`/`pathTo` (dijkstra.ts):
// NO se reimplementa Dijkstra aquí. Para un Pasajero situado en la Estación `v`
// (esperando, o de a bordo tras llegar su Bus a `v`) y Tipo objetivo θ:
//
//   1. Se corre un Dijkstra sobre H desde CADA nodo (v, j) de las Líneas que
//      pasan por `v`, y se toma el camino al nodo objetivo (u, l) con τ(u) = θ
//      de MENOR distancia. Desempate determinista (igual distancia):
//        - menor id de Estación objetivo, luego menor id de Línea objetivo;
//        - y, para el origen, menor id de Línea de salida.
//      (`preferLine` permite, para un Pasajero a bordo, preferir el camino que
//      arranca en su Línea actual sin aumentar la distancia; Req 16.36.)
//   2. Del camino óptimo se toma la PRIMERA arista de VIAJE (peso > 0, dentro de
//      una misma Línea). Los Transbordos iniciales (peso 0) se saltan: el
//      `RouteHint` apunta a la primera Estación a la que el Pasajero debe viajar
//      y a la Línea por la que viaja.
//
// Devuelve `null` si no hay Ruta (ningún nodo objetivo alcanzable, Req 16.41).

// Nodo expandido con clave estable (idéntica a la de expanded.ts).
function keyOf(node: ExpandedNode): string {
  return `${node.station}:${node.line}`;
}

// Líneas (ids) que pasan por `station`, en orden ascendente de id (determinista).
function linesThrough(lines: readonly Line[], station: number): number[] {
  const ids: number[] = [];
  for (const line of lines) {
    if (line.stations.includes(station)) ids.push(line.id);
  }
  ids.sort((a, b) => a - b);
  return ids;
}

// Primera arista de VIAJE (cambio de Estación dentro de una misma Línea) de un
// camino expandido. Devuelve `{ nextStation, line }` o `null` si el camino no
// tiene ninguna arista de viaje (origen ya es del Tipo, o camino vacío).
function firstTravelHop(path: readonly ExpandedNode[]): RouteHint | null {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (a.station !== b.station && a.line === b.line) {
      return { nextStation: b.station, line: a.line };
    }
  }
  return null;
}

interface RouteResult {
  hint: RouteHint | null; // primer hop de viaje, o null si el origen ya es del Tipo
  dist: number; // distancia d_H del camino óptimo (Infinity si no hay Ruta)
  path: ExpandedNode[] | null; // camino óptimo (para firstTravelHop / permanencia)
}

// Camino óptimo en H desde `station` hacia el Tipo θ, con desempate determinista
// y preferencia opcional por `preferLine` (la Línea del Bus de un Pasajero a
// bordo). `station` puede no pertenecer a ninguna Línea: entonces no hay Ruta.
function routeFrom(
  graph: Graph<ExpandedNode>,
  lines: readonly Line[],
  map: GameMap,
  station: number,
  type: ShapeType,
  preferLine: number | null,
): RouteResult {
  const originLines = linesThrough(lines, station);
  if (originLines.length === 0) return { hint: null, dist: Infinity, path: null };

  // Nodos objetivo (u, l) con τ(u) = θ, deduplicados; orden determinista por
  // (id de Estación, id de Línea).
  const targets: ExpandedNode[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    for (const u of line.stations) {
      const data = map.stations.get(u);
      if (data === undefined || data.type !== type) continue;
      const node: ExpandedNode = { station: u, line: line.id };
      const k = keyOf(node);
      if (!seen.has(k)) {
        seen.add(k);
        targets.push(node);
      }
    }
  }
  if (targets.length === 0) return { hint: null, dist: Infinity, path: null };
  targets.sort((a, b) => (a.station !== b.station ? a.station - b.station : a.line - b.line));

  // Órdenes de origen: primero la Línea preferida (si pasa por `station`), luego
  // el resto por id ascendente. Así, ante empate de distancia, gana el camino que
  // arranca en la Línea actual del Pasajero (Req 16.36).
  const orderedOrigins: number[] = [];
  if (preferLine !== null && originLines.includes(preferLine)) orderedOrigins.push(preferLine);
  for (const j of originLines) if (j !== preferLine) orderedOrigins.push(j);

  let best: RouteResult = { hint: null, dist: Infinity, path: null };
  for (const j of orderedOrigins) {
    const source: ExpandedNode = { station, line: j };
    const result = dijkstra(graph, source);
    for (const target of targets) {
      const d = result.dist.get(keyOf(target));
      if (d === undefined) continue;
      // `<` estricto: conserva el primer origen (preferLine o menor id) y el
      // primer target (menor Estación/Línea) ante empate exacto de distancia.
      if (d < best.dist) {
        const path = pathTo(graph, result, target);
        if (path !== null) best = { hint: firstTravelHop(path), dist: d, path };
      }
    }
  }
  return best;
}

// =============================================================================
// Pasos 4-6 — procesamiento de las llegadas de Buses a Estaciones.
// =============================================================================
//
// Para cada Bus con llegadas en este subpaso, y por CADA Estación a la que llegó
// (en orden), se procesa en el ORDEN FIJO del diseño (Req 16.32), sin consumir
// Tiempo_de_Juego:
//
//   (a) entregas: Pasajeros a bordo cuyo θ es el Tipo de la Estación → delivered
//       (Req 16.33); un Bus_en_Retirada también entrega (Req 16.33).
//   (b) descensos: Pasajeros a bordo cuya Ruta recalculada indica Transbordo en
//       esa Estación o no existe → bajan a 'waiting' (Req 16.34-16.37); en un
//       Bus_en_Retirada, TODOS los no entregados bajan (Descenso_Forzado,
//       Req 16.25-16.26). ω se deja en 0 al bajar (Task 12 contará).
//   (c) abordajes: Pasajeros que esperan en la Estación cuya Ruta sigue por esta
//       Línea y cuya siguiente Estación es la Siguiente_Parada del Bus (camino)
//       o cualquier Pasajero cuya Ruta usa esta Línea (ciclo) → suben
//       (Req 16.38-16.39). Un Bus_en_Retirada NO sube Pasajeros (Req def).
//   (d) si el Bus es Bus_en_Retirada, se ELIMINA tras bajar a todos (Req 16.27).
//
// H se construye UNA vez por `processArrivals` con las Líneas vigentes (sin las
// Líneas_en_Retirada); se reutiliza para todos los recálculos de este subpaso.
function processArrivals(state: GameState, arrivals: Map<number, number[]>): GameState {
  if (arrivals.size === 0) return state;

  const graph = buildExpanded(state.lines, state.map);
  const lineById = new Map<number, Line>();
  for (const line of state.lines) lineById.set(line.id, line);

  // Copias mutables locales (la pureza se preserva: `state` no se toca).
  const passengers = state.passengers.map((p) => ({ ...p }));
  const byId = new Map<number, SimPassenger>();
  for (const p of passengers) byId.set(p.id, p);
  let buses = state.buses.map((b) => ({ ...b, onboard: [...b.onboard] }));
  const busById = new Map<number, SimBus>();
  for (const b of buses) busById.set(b.id, b);
  let delivered = state.delivered;
  const removedBuses = new Set<number>();

  // Orden determinista: por index de creación del Bus.
  const arrivalEntries = [...arrivals.entries()].sort((a, b) => {
    const ba = busById.get(a[0]);
    const bb = busById.get(b[0]);
    return (ba?.index ?? 0) - (bb?.index ?? 0);
  });

  for (const [busId, stations] of arrivalEntries) {
    const bus = busById.get(busId);
    if (bus === undefined) continue;

    for (const station of stations) {
      const stationType = state.map.stations.get(station)?.type;
      const retiring = bus.status === 'retiring';

      // (a) Entregas: θ == Tipo de la Estación (Req 16.33).
      const remaining: number[] = [];
      for (const pid of bus.onboard) {
        const p = byId.get(pid);
        if (p === undefined) continue;
        if (stationType !== undefined && p.type === stationType) {
          p.status = 'delivered';
          p.at = null;
          p.bus = null;
          delivered += 1;
        } else {
          remaining.push(pid);
        }
      }
      bus.onboard = remaining;

      // (b) Descensos por Transbordo / falta de Ruta (activo) o Descenso_Forzado
      //     (en retirada: TODOS los no entregados bajan, Req 16.25).
      const staying: number[] = [];
      for (const pid of bus.onboard) {
        const p = byId.get(pid);
        if (p === undefined) continue;
        if (retiring) {
          // Descenso_Forzado (Req 16.25-16.26): baja a esperar, ω = 0, Ruta nueva.
          alightToWait(p, station, graph, state.lines, state.map);
          continue;
        }
        // Activo: recalcula la Ruta desde (station, bus.line) prefiriendo seguir
        // en la Línea del Bus (Req 16.34, 16.36).
        const route = routeFrom(graph, state.lines, state.map, station, p.type, bus.line);
        if (route.hint === null || route.dist === Infinity) {
          // Sin Ruta por esta Línea: baja a esperar (Req 16.35, 16.37).
          alightToWait(p, station, graph, state.lines, state.map);
          continue;
        }
        if (route.hint.line === bus.line) {
          // La Ruta sigue usando la Línea del Bus: permanece a bordo (Req 16.36).
          p.route = route.hint;
          staying.push(pid);
        } else {
          // Transbordo en esta Estación: baja a esperar (Req 16.35).
          p.route = route.hint;
          alightToWait(p, station, graph, state.lines, state.map);
        }
      }
      bus.onboard = staying;

      // (c) Abordajes: solo Buses activos (un Bus_en_Retirada no sube, Req def).
      if (!retiring) {
        boardAtStation(bus, station, passengers, byId, graph, state.lines, state.map, lineById);
      }

      // (d) Un Bus_en_Retirada se elimina en su Estación_de_Descenso (Req 16.27).
      if (retiring) {
        removedBuses.add(bus.id);
        break; // no procesa más llegadas: ya se detuvo en la de descenso.
      }
    }
  }

  // Elimina los Buses retirados; ningún Pasajero quedó a bordo de ellos (los
  // bajamos arriba), de modo que no hay 'onboard' colgando (Property 22).
  if (removedBuses.size > 0) {
    buses = buses.filter((b) => !removedBuses.has(b.id));
  }

  const next: GameState = { ...state, passengers, buses, delivered };
  // Una Línea_en_Retirada que se quedó sin Buses libera cupo y color (Req 16.28).
  return pruneEmptyRetiring(next);
}

// =============================================================================
// Paso 2.b — abordaje de los Buses POSADOS en una Estación (bugfix
// `partida-abordaje`, causa raíz H1).
// =============================================================================
//
// `processArrivals` solo sube Pasajeros cuando un Bus CRUZA (llega a) una
// Estación. Un Bus activo posado en una Estación (`progress === 0`, caso típico
// del Bus recién nacido en la primera Estación de su Línea-camino, o de un Bus
// que inicia el subpaso justo en una Estación) nunca produce esa llegada a su
// Estación actual, de modo que el Pasajero que espera allí no sube hasta que el
// Bus da la vuelta. Este paso sube, ANTES de mover, a los Pasajeros elegibles de
// la Estación `from` de cada Bus ACTIVO posado (`progress === 0`, `from !== to`),
// reutilizando EXACTAMENTE la misma condición de abordaje de `boardAtStation`
// (Ruta por la Línea del Bus; en camino, `route.hint.nextStation === bus.to`; en
// ciclo, cualquier sentido), sin límite de capacidad.
//
// Es PURO (no muta `state`) y DETERMINISTA: recorre los Buses en orden de index
// y los Pasajeros por id ascendente (igual que `processArrivals`). Devuelve
// `state` SIN cambios (misma referencia) si ningún Bus activo posado recoge a
// nadie, para no perturbar la igualdad estructural que exige Preservation.
//
// NO sube a Buses_en_Retirada (igual que `processArrivals`: `if (!retiring)`),
// NO procesa entregas ni descensos (un Bus posado no ha cruzado una Estación de
// entrega), y NO toca el resto del estado.
function boardRestingBuses(state: GameState): GameState {
  // Buses activos posados en una Estación (con Siguiente_Parada distinta).
  const resting = state.buses.filter(
    (b) => b.status === 'active' && b.progress === 0 && b.from !== b.to,
  );
  if (resting.length === 0) return state;

  // ¿Hay algún Pasajero 'waiting' en la Estación de algún Bus posado? Si no,
  // identidad (no construye H ni copia nada).
  const restingStations = new Set(resting.map((b) => b.from));
  const anyWaiting = state.passengers.some(
    (p) => p.status === 'waiting' && p.at !== null && restingStations.has(p.at),
  );
  if (!anyWaiting) return state;

  const graph = buildExpanded(state.lines, state.map);
  const lineById = new Map<number, Line>();
  for (const line of state.lines) lineById.set(line.id, line);

  // Copias mutables locales (la pureza se preserva: `state` no se toca).
  const passengers = state.passengers.map((p) => ({ ...p }));
  const byId = new Map<number, SimPassenger>();
  for (const p of passengers) byId.set(p.id, p);
  const buses = state.buses.map((b) => ({ ...b, onboard: [...b.onboard] }));
  const busById = new Map<number, SimBus>();
  for (const b of buses) busById.set(b.id, b);

  // Orden determinista por index de creación del Bus (igual que processArrivals).
  const orderedResting = resting
    .map((b) => busById.get(b.id))
    .filter((b): b is SimBus => b !== undefined)
    .sort((a, b) => a.index - b.index);

  let boardedAny = false;
  for (const bus of orderedResting) {
    const before = bus.onboard.length;
    boardAtStation(bus, bus.from, passengers, byId, graph, state.lines, state.map, lineById);
    if (bus.onboard.length !== before) boardedAny = true;
  }

  // Nadie subió: identidad para no perturbar inputs no afectados (Preservation).
  if (!boardedAny) return state;

  return { ...state, passengers, buses };
}

// Baja a un Pasajero a esperar en `station`: 'waiting', ω = 0, Ruta recalculada
// sobre el H vigente (Req 16.26, 16.35, 16.37; reinicio de ω es Task 12).
function alightToWait(
  p: SimPassenger,
  station: number,
  graph: Graph<ExpandedNode>,
  lines: readonly Line[],
  map: GameMap,
): void {
  p.status = 'waiting';
  p.at = station;
  p.bus = null;
  p.omega = 0;
  const route = routeFrom(graph, lines, map, station, p.type, null);
  p.route = route.hint;
}

// (c) Abordajes en `station` para un Bus activo (Req 16.38-16.39).
//
// Sube a cada Pasajero que espera en `station` cuya Ruta sigue por la Línea del
// Bus. En una Línea en CAMINO, además, su siguiente Estación de la Ruta debe ser
// la Siguiente_Parada del Bus (`bus.to`); en un CICLO basta que la Ruta use esta
// Línea, en cualquier sentido (el ciclo pasa por todas las Estaciones).
// Los Pasajeros se evalúan en orden ascendente de id (determinista).
function boardAtStation(
  bus: SimBus,
  station: number,
  passengers: readonly SimPassenger[],
  byId: Map<number, SimPassenger>,
  graph: Graph<ExpandedNode>,
  lines: readonly Line[],
  map: GameMap,
  lineById: Map<number, Line>,
): void {
  const line = lineById.get(bus.line);
  if (line === undefined) return;
  const nextStop = nextStopOf(bus);

  const waitingHere = passengers
    .filter((p) => p.status === 'waiting' && p.at === station)
    .sort((a, b) => a.id - b.id);

  for (const p of waitingHere) {
    // Recalcula la Ruta del Pasajero desde esta Estación (asegura coherencia con
    // el H vigente antes de decidir el abordaje).
    const route = routeFrom(graph, lines, map, station, p.type, null);
    p.route = route.hint;
    if (route.hint === null) continue; // sin Ruta: sigue esperando (Req 16.41).
    if (route.hint.line !== bus.line) continue; // la Ruta no usa esta Línea.

    if (line.closed) {
      // CICLO: cualquier Bus de la Línea sirve (Req 16.39).
      board(bus, byId.get(p.id) as SimPassenger);
    } else {
      // CAMINO: la siguiente Estación de la Ruta debe ser la Siguiente_Parada
      // del Bus (sentido correcto, Req 16.38).
      if (route.hint.nextStation === nextStop) {
        board(bus, byId.get(p.id) as SimPassenger);
      }
    }
  }
}

// Sube al Pasajero al Bus: 'onboard', bus = id, at = null (Req 16.38).
function board(bus: SimBus, p: SimPassenger): void {
  p.status = 'onboard';
  p.bus = bus.id;
  p.at = null;
  if (!bus.onboard.includes(p.id)) bus.onboard.push(p.id);
}

// Paso 6b — recálculo de Rutas de TODOS los Pasajeros que esperan sobre el H
// vigente (Req 16.14, 16.16). Tras ediciones/abordajes deja cada 'waiting' con
// su Ruta coherente, para que el próximo Bus correcto los recoja.
function refreshWaitingRoutes(state: GameState): GameState {
  const hasWaiting = state.passengers.some((p) => p.status === 'waiting');
  if (!hasWaiting) return state;

  const graph = buildExpanded(state.lines, state.map);
  const passengers = state.passengers.map((p) => {
    if (p.status !== 'waiting' || p.at === null) return p;
    const route = routeFrom(graph, state.lines, state.map, p.at, p.type, null);
    return { ...p, route: route.hint };
  });
  return { ...state, passengers };
}

// =============================================================================
// Paso 7 — incremento de ω de los Pasajeros que esperan (Req 17.1, 17.2).
// =============================================================================
//
// ω(p) es el tiempo que el Pasajero p lleva esperando en una Estación. Avanza
// SOLO mientras p está 'waiting' (en Estación): por cada subpaso se suma `subdt`
// de Tiempo_de_Juego (Req 17.1). Un Pasajero 'onboard' (a bordo, incluido un
// Bus_en_Retirada) tiene ω CONGELADO: no se toca aquí (Req 17.2). Un 'delivered'
// tampoco. El reinicio de ω a 0 en toda bajada a 'waiting' (Transbordo, falta de
// Ruta, Descenso_Forzado) ya lo hace `alightToWait` (`p.omega = 0`), de modo que
// un Pasajero que acaba de bajar en ESTE subpaso entra aquí con ω = 0 y recién
// empieza a contar de nuevo (Req 17.3). Puro: devuelve Pasajeros nuevos.
function incrementOmega(state: GameState, subdt: number): GameState {
  const hasWaiting = state.passengers.some((p) => p.status === 'waiting');
  if (!hasWaiting) return state;
  const passengers = state.passengers.map((p) =>
    p.status === 'waiting' ? { ...p, omega: p.omega + subdt } : p,
  );
  return { ...state, passengers };
}

// =============================================================================
// Paso 8 — derrota/victoria y evaluación final (Req 17.3-17.7, 16.43).
// =============================================================================
//
// Orden de prioridad dentro de un subpaso (para el borde en que un mismo subpaso
// cruza ambos umbrales): la derrota se chequea ANTES que la victoria. Si en el
// mismo subpaso ω(p) supera el límite Y `time` llega a la Duración_de_Partida,
// lo que determina el desenlace es qué ocurrió ANTES en el Tiempo_de_Juego:
//   - ω supera 60 s en el instante t_lose = time - (ω - 60) (dentro de este
//     subpaso); la partida alcanza 390 s exactamente en t = 390. Como los
//     subpasos avanzan de a `subdt`, si al terminar el subpaso ω ya pasó de 60,
//     esa superación ocurrió en algún punto del subpaso <= time; y si time < 390,
//     la derrota precede siempre a la (aún no alcanzada) victoria. Solo cuando
//     time === 390 exacto coinciden en el mismo subpaso: ahí la derrota (si la
//     hay) ocurrió en un instante <= 390, y le damos prioridad. En la práctica,
//     declarar derrota primero cubre ambos casos de forma determinista.
//
// DERROTA (Req 17.3, 17.4): basta con que ALGÚN Pasajero 'waiting' tenga
// ω > WAIT_LIMIT (estrictamente mayor que 60). El borde se maneja con `>`:
//   - ω = 60.0 exacto NO pierde (Req 17.4, prueba 17.8).
//   - ω > 60 (p. ej. 60 + subdt tras otro subpaso, o 60.05 al cruzar 59.95→60.05
//     en un subpaso) SÍ pierde.
// Como `incrementOmega` corre antes, un subpaso que lleva ω de 59.95 a 60.05 ya
// deja ω = 60.05 > 60 al llegar aquí y la derrota se declara en ese subpaso.
//
// VICTORIA (Req 17.6): si no hubo derrota y `time` alcanzó la Duración_de_Partida
// (`time >= GAME_DURATION`), se declara la victoria.
//
// Al declararse win o lose se computa el resultado final con `evaluate` (Req
// 17.5-17.7, 16.43) y se guarda en `result`. `step` ya no vuelve a avanzar el
// estado una vez `outcome !== 'playing'` (guard al inicio de `step`), así que el
// desenlace y su `result` quedan fijados una sola vez.
function checkOutcome(state: GameState): GameState {
  // Ya terminada: no se re-evalúa (defensivo; `step` tampoco entra aquí).
  if (state.outcome !== 'playing') return state;

  // Derrota primero (prioridad en el borde del mismo subpaso).
  const lost = state.passengers.some((p) => p.status === 'waiting' && p.omega > WAIT_LIMIT);
  if (lost) {
    return finalize(state, 'lose');
  }

  // Victoria al cubrir la Duración_de_Partida sin derrota.
  if (state.time >= GAME_DURATION) {
    return finalize(state, 'win');
  }

  return state;
}

// Fija el desenlace y calcula la evaluación final (Req 17.5-17.7, 16.43).
//
// P = Pasajeros aparecidos en [0, time] = exactamente los de `state.passengers`
// (waiting/onboard/delivered), cuyo `appearsAt <= time` por construcción de
// `spawnPassengers`; NO se incluyen los de `pending` (aún no aparecidos). Se
// convierte cada `SimPassenger` a `Passenger` quedándose con (id, origin, type,
// appearsAt): `evaluate` solo usa `origin` y `type` para S*/S_H y `id` para los
// `optimalPaths`; `appearsAt` se conserva por fidelidad al tipo `Passenger`.
//
// k = `state.stage` es la Etapa vigente en el instante del desenlace; las Líneas
// activas son `state.lines` (sin las Líneas_en_Retirada, que no están ahí). Como
// `evaluate` depende SOLO de (P, map, k, lines), el resultado es idéntico con o
// sin haber simulado (Property 16 / Req 17.7).
function finalize(state: GameState, outcome: 'win' | 'lose'): GameState {
  const P: Passenger[] = state.passengers.map((p) => ({
    id: p.id,
    origin: p.origin,
    type: p.type,
    appearsAt: p.appearsAt ?? 0,
  }));
  // Evaluación final con la Red_Referencia si está cargada (optimo-referencia
  // Req 7.2, 7.3). Se pasa SIEMPRE `{ reference: state.reference }`:
  //   - `state.reference` definida ⇒ modo referencia (`sStar = S_ref`,
  //     `usedReference = true`).
  //   - `state.reference === undefined` ⇒ modo clásico idéntico al previo a esta
  //     feature (`options.reference === undefined` es exactamente el modo
  //     clásico por diseño de `evaluate`).
  // IMPORTANTE: `thresholds` se deja en `undefined` (no se fuerza
  // `DEFAULT_THRESHOLDS`) para que `evaluate` resuelva el default SEGÚN el modo:
  // `REFERENCE_THRESHOLDS` con referencia y `DEFAULT_THRESHOLDS` sin ella. Forzar
  // `DEFAULT_THRESHOLDS` aquí rompería los Umbrales del modo referencia.
  const result = evaluate(
    P,
    state.map,
    state.stage,
    state.lines,
    undefined,
    state.delivered,
    { reference: state.reference },
  );
  return { ...state, outcome, result };
}

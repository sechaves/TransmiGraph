// core/sim/step.retire.property.test.ts — Pruebas de propiedad de la retirada y
// la edición de Líneas en Modo_Partida (Task 11.5).
//
// **Property 22: Ningún Pasajero a bordo de un Bus inexistente, y plazo de
//   retirada** — **Validates: Requirements 16.29, 16.30, 16.49**
// **Property 25: Acortar se rechaza exactamente cuando hay un Bus en el tramo**
//   — **Validates: Requirements 16.20**
// **Property 26: Una Línea_en_Retirada no se puede editar** — **Validates:
//   Requirements 16.21**
//
// Property 22 (Req 16.29, 16.30, 16.49). Sobre una partida real creada con
// `createGame(seed, …)` (con Pasajeros que aparecen y abordan) y una secuencia
// aleatoria de valores de `dt` y de ediciones de Líneas (que incluye `delete`):
//   - INVARIANTE (16.30, 16.49): en TODO estado intermedio y final, todo
//     Pasajero con `status === 'onboard'` referencia un `bus` que EXISTE en
//     `state.buses`. Ningún Pasajero queda a bordo de un Bus inexistente.
//   - PLAZO (16.29): si una Línea se borra en el instante `t` (cuando se aplica
//     el `delete`), ninguno de sus Buses sigue existiendo en un estado con
//     `time ≥ t + W / BUS_SPEED`, donde `W` es el mayor Peso de las Avenidas de
//     esa Línea. La prueba rastrea `t` y `W`, avanza el Tiempo_de_Juego lo
//     suficiente y comprueba que los Buses de esa Línea desaparecieron.
//
// Property 25 (Req 16.20). Para un estado de Modo_Partida y un `shorten`
// ESTRUCTURALMENTE VÁLIDO (desde una Punta de un camino con n ≥ 3, Línea no en
// retirada), `editLines` rechaza con `BUS_ON_SEGMENT` y deja las Líneas sin
// cambios SI Y SOLO SI algún Bus de esa Línea (activo o en retirada) circula por
// la Avenida que se quitaría o está en una de sus dos Estaciones extremas. La
// prueba posiciona los Buses construyendo el estado y colocando un único Bus en
// una Avenida elegida de la Línea, y verifica las dos direcciones del "si y solo
// si": con Bus en el tramo → rechazo sin cambios; sin Bus en el tramo → se
// acorta.
//
// Property 26 (Req 16.21). Para toda Línea marcada en `state.retiring` y toda
// edición `extend` / `shorten` / `close` dirigida a ella, `editLines` devuelve
// `RETIRING` con prioridad sobre cualquier otro Aviso y deja el estado sin
// cambios (mismas Líneas, mismo `retiring`).
//
// GENERACIÓN. Igual criterio que `lines.property.test.ts`: se parte de un
// MapData de `arbitraryValidMap`, se carga con `loadMap` (siempre `ok: true`) y
// cada Línea es un CAMINO que recorre Avenidas EXISTENTES, construido como
// caminata aleatoria por `map.adjacency` sin retroceder (parejas consecutivas
// son Avenidas reales y nunca se repite la Estación inmediata anterior).
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeout holgado.
//
// _Requirements: 16.20, 16.21, 16.29, 16.30, 16.49_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  BUS_SPEED,
  createGame,
  queueEdit,
  step,
  type GameState,
  type SimBus,
} from './step';
import { editLines, type EditableState } from '../lines';
import type { Line } from '../expanded';
import { loadMap, type GameMap, type MapData } from '../map';
import { arbitraryValidMap } from '../testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// =====================================================================
// Helpers de construcción (compartidos por las tres propiedades)
// =====================================================================

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Construye un CAMINO como caminata aleatoria por Avenidas EXISTENTES, sin
// retroceder (dos Estaciones consecutivas nunca coinciden y cada pareja es una
// Avenida real del mapa). `closed: false` siempre.
function buildPath(
  map: GameMap,
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
): Line {
  const ids = [...map.stations.keys()];
  const start = ids[startSeed % ids.length];
  const stations: number[] = [start];
  let prev = -1;
  let current = start;

  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? [];
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev);
    if (candidates.length === 0) break;
    const next = candidates[seed % candidates.length];
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

// Peso de la Avenida u-v (undefined si no existe).
function avenueWeight(map: GameMap, u: number, v: number): number | undefined {
  for (const edge of map.adjacency.get(u) ?? []) {
    if (edge.to === v) return edge.w;
  }
  return undefined;
}

// Mayor Peso de las Avenidas consecutivas de una Línea en camino. 0 si no tiene
// ninguna Avenida (n < 2).
function maxAvenueWeight(map: GameMap, line: Line): number {
  let w = 0;
  for (let i = 0; i + 1 < line.stations.length; i++) {
    const wi = avenueWeight(map, line.stations[i], line.stations[i + 1]);
    if (wi !== undefined && wi > w) w = wi;
  }
  return w;
}

// =====================================================================
// Property 22: Ningún Pasajero a bordo de un Bus inexistente, y plazo de
// retirada (Validates: Requirements 16.29, 16.30, 16.49)
// =====================================================================
//
// Caso: un MapData válido (con varias Etapas para que aparezcan Pasajeros), una
// Semilla, hasta dos Líneas iniciales (caminos reales), una secuencia de `dt` y,
// para una de esas Líneas, el instante relativo (en nº de pasos) en que se la
// borra. El resto de los pasos solo avanzan el Tiempo_de_Juego.

const retireCaseArb = arbitraryValidMap({
  minStations: 6,
  maxStations: 12,
  minStages: 2,
  maxStages: 4,
}).chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: fc.integer({ min: 0, max: 1_000_000 }),
    // Dos caminos iniciales (semillas de inicio y de pasos para cada uno).
    startSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 2, maxLength: 2 }),
    stepSeedsList: fc.array(
      fc.array(fc.nat({ max: 10_000 }), { minLength: 3, maxLength: 7 }),
      { minLength: 2, maxLength: 2 },
    ),
    // Secuencia de dt (s) a aplicar paso a paso. Valores pequeños y medianos
    // para cruzar Estaciones varias veces.
    dts: fc.array(fc.double({ min: 0.05, max: 3, noNaN: true }), {
      minLength: 4,
      maxLength: 12,
    }),
    // En qué índice de la secuencia de dt se encola el delete de la Línea 0.
    deleteAt: fc.nat({ max: 20 }),
  }),
);

describe('Property 22: ningún Pasajero a bordo de un Bus inexistente y plazo de retirada (Task 11.5) — Validates: Requirements 16.29, 16.30, 16.49', () => {
  it('invariante onboard⇒bus existente en todo estado y buses de la Línea borrada desaparecen antes de t + W/BUS_SPEED', () => {
    fc.assert(
      fc.property(retireCaseArb, ({ data, seed, startSeeds, stepSeedsList, dts, deleteAt }) => {
        const map = loadOrThrow(data);

        const line0 = buildPath(map, 0, startSeeds[0], stepSeedsList[0]);
        const line1 = buildPath(map, 1, startSeeds[1], stepSeedsList[1]);
        // Solo ejercitamos la propiedad del plazo con una Línea 0 que tenga
        // alguna Avenida (n ≥ 2); si degenera a 1 Estación, no hay Buses que
        // seguir, pero la invariante global se sigue comprobando igual.
        const lines = line0.stations.length >= 2 ? [line0, line1] : [line1];

        let state = createGame(seed, map, lines);

        // Chequeo de la invariante (16.30, 16.49) sobre un estado dado.
        const assertOnboardInvariant = (s: GameState) => {
          const busIds = new Set(s.buses.map((b) => b.id));
          for (const p of s.passengers) {
            if (p.status === 'onboard') {
              expect(p.bus).not.toBeNull();
              expect(busIds.has(p.bus as number)).toBe(true);
            }
          }
        };

        assertOnboardInvariant(state);

        const W = maxAvenueWeight(map, line0);
        const deletingLine0 = lines.some((l) => l.id === 0) && W > 0;
        const deleteIndex = dts.length > 0 ? deleteAt % dts.length : 0;

        let deleteTime: number | null = null; // instante t del delete (Tiempo_de_Juego)

        for (let i = 0; i < dts.length; i++) {
          // En el índice elegido se encola el delete de la Línea 0 ANTES de ese
          // step; el instante t del borrado es el Tiempo_de_Juego previo a ese
          // step (el delete se aplica dentro del primer subpaso de ese step).
          if (deletingLine0 && deleteTime === null && i === deleteIndex) {
            state = queueEdit(state, { type: 'delete', line: 0 });
            deleteTime = state.time;
          }

          state = step(state, dts[i]);
          assertOnboardInvariant(state);
        }

        // Si borramos la Línea 0, avanza lo suficiente para superar el plazo y
        // comprueba que ninguno de sus Buses sobrevive (16.29).
        if (deletingLine0 && deleteTime !== null) {
          const deadline = deleteTime + W / BUS_SPEED;
          // Avanza hasta rebasar el plazo con holgura (un subpaso extra basta,
          // pero añadimos margen para absorber la subdivisión interna de `step`).
          let guard = 0;
          while (state.time < deadline + 1 && guard < 10_000) {
            state = step(state, 0.5);
            assertOnboardInvariant(state);
            guard++;
          }
          // En un estado con time ≥ deadline, ningún Bus pertenece a la Línea 0.
          expect(state.time).toBeGreaterThanOrEqual(deadline);
          const survivors = state.buses.filter((b) => b.line === 0);
          expect(survivors).toEqual([]);
          // La Línea 0 tampoco sigue en `retiring` (su último Bus ya se eliminó).
          expect(state.retiring.includes(0)).toBe(false);
        }
      }),
      { numRuns: 150 },
    );
  }, 120_000);
});

// =====================================================================
// Property 25: Acortar se rechaza exactamente cuando hay un Bus en el tramo
// (Validates: Requirements 16.20)
// =====================================================================
//
// Posicionamiento de Buses (sin `step`): construimos un GameState mínimo con UNA
// Línea en camino (n ≥ 3) y colocamos UN Bus de esa Línea sobre una Avenida
// elegida de la Línea (from/to son dos Estaciones consecutivas). El `shorten`
// se dirige a una Punta (head/tail). Según dónde esté el Bus respecto de la
// Avenida que se quitaría (la de esa Punta) y de sus dos Estaciones extremas,
// la operación debe rechazarse con BUS_ON_SEGMENT o acortarse.
//
// `busOnSegment` (lines.ts) define el rechazo: el Bus está "en el tramo" si
// recorre la Avenida removida (en cualquier sentido) o si alguna de sus dos
// Estaciones de contacto (`from`/`to`) coincide con una de las dos Estaciones
// extremas de esa Avenida (la Estación de la Punta o su vecina interior).

interface ShortenState extends EditableState {
  lines: Line[];
  map: GameMap;
  retiring: number[];
  buses: SimBus[];
}

// Replica la condición de rechazo del diseño para el ORÁCULO de la propiedad
// (independiente de la implementación de `editLines`): ¿el Bus `bus` está sobre
// la Avenida removed-neighbor o en una de esas dos Estaciones?
function busBlocks(bus: SimBus, removed: number, neighbor: number): boolean {
  const onAvenue =
    (bus.from === removed && bus.to === neighbor) ||
    (bus.from === neighbor && bus.to === removed);
  if (onAvenue) return true;
  return (
    bus.from === removed || bus.to === removed || bus.from === neighbor || bus.to === neighbor
  );
}

const shortenCaseArb = arbitraryValidMap({ minStations: 5, maxStations: 14, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      startSeed: fc.nat({ max: 10_000 }),
      stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 3, maxLength: 8 }),
      end: fc.constantFrom<'head' | 'tail'>('head', 'tail'),
      // Índice de la Avenida de la Línea sobre la que se coloca el único Bus.
      busAvenueSeed: fc.nat({ max: 10_000 }),
      // Estado del Bus: activo o en retirada (ambos bloquean, Req 16.20).
      retiringBus: fc.boolean(),
      // Progreso dentro de la Avenida (no afecta a la condición, pero varía el estado).
      progressSeed: fc.double({ min: 0, max: 0.99, noNaN: true }),
    }),
);

describe('Property 25: acortar se rechaza exactamente cuando hay un Bus en el tramo (Task 11.5) — Validates: Requirements 16.20', () => {
  it('BUS_ON_SEGMENT ⟺ el Bus de la Línea está sobre la Avenida removida o en sus extremos', () => {
    fc.assert(
      fc.property(
        shortenCaseArb,
        ({ data, startSeed, stepSeeds, end, busAvenueSeed, retiringBus, progressSeed }) => {
          const map = loadOrThrow(data);
          const line = buildPath(map, 0, startSeed, stepSeeds);

          // Solo caminos con n ≥ 3 admiten un shorten estructuralmente válido
          // (n = 2 → SHORTEN_MIN). Descarta el resto sin trivializar.
          fc.pre(line.stations.length >= 3);

          const seq = line.stations;
          const n = seq.length;

          // Avenida que se quitaría al acortar por la Punta `end` (Tramo_Eliminado).
          const removed = end === 'tail' ? seq[n - 1] : seq[0];
          const neighbor = end === 'tail' ? seq[n - 2] : seq[1];

          // Coloca UN Bus sobre una Avenida consecutiva de la Línea, elegida por
          // la semilla. from/to son dos Estaciones consecutivas de la Línea.
          const avIdx = busAvenueSeed % (n - 1);
          const busFrom = seq[avIdx];
          const busTo = seq[avIdx + 1];
          const w = avenueWeight(map, busFrom, busTo);
          // La Línea recorre Avenidas reales (buildPath), así que `w` existe.
          expect(w).toBeDefined();
          const progress = (w ?? 1) * progressSeed;

          const bus: SimBus = {
            id: 500,
            index: 0,
            line: 0,
            status: retiringBus ? 'retiring' : 'active',
            from: busFrom,
            to: busTo,
            progress,
            direction: 1,
            onboard: [],
          };

          const state: ShortenState = { lines: [line], map, retiring: [], buses: [bus] };
          const before = [...line.stations];

          const result = editLines(state, { type: 'shorten', line: 0, end });

          const blocks = busBlocks(bus, removed, neighbor);

          if (blocks) {
            // Bus en el tramo → rechazo con BUS_ON_SEGMENT y sin cambios.
            expect(result.notice?.code).toBe('BUS_ON_SEGMENT');
            const after = result.state.lines.find((l) => l.id === 0);
            expect(after?.stations).toEqual(before);
          } else {
            // Bus fuera del tramo → se acorta (sin Aviso) quitando la Punta.
            expect(result.notice).toBeUndefined();
            const after = result.state.lines.find((l) => l.id === 0);
            expect(after?.stations.length).toBe(n - 1);
            if (end === 'tail') {
              expect(after?.stations).toEqual(before.slice(0, -1));
            } else {
              expect(after?.stations).toEqual(before.slice(1));
            }
          }

          // Pureza: el estado de entrada no se mutó.
          expect(line.stations).toEqual(before);
        },
      ),
      { numRuns: 200 },
    );
  }, 60_000);
});

// =====================================================================
// Property 26: Una Línea_en_Retirada no se puede editar (Validates: Req 16.21)
// =====================================================================
//
// Una Línea cuyo id está en `state.retiring` no admite extend/shorten/close:
// `editLines` devuelve el Aviso `RETIRING` con prioridad sobre cualquier otro y
// deja el estado sin cambios. Para asegurar la PRIORIDAD, construimos ediciones
// que, de no estar en retirada, dispararían OTRO Aviso (p. ej. extend por un par
// sin Avenida → NO_AVENUE, o shorten de un camino con n = 2 → SHORTEN_MIN): aun
// así debe ganar RETIRING.

const retiringEditCaseArb = arbitraryValidMap({
  minStations: 5,
  maxStations: 14,
  maxStages: 3,
}).chain((data) =>
  fc.record({
    data: fc.constant(data),
    startSeed: fc.nat({ max: 10_000 }),
    stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 1, maxLength: 8 }),
    editKind: fc.constantFrom<'extend' | 'shorten' | 'close'>('extend', 'shorten', 'close'),
    end: fc.constantFrom<'head' | 'tail'>('head', 'tail'),
    // Estación a usar para el extend (cualquiera del mapa, pueda o no ser Avenida).
    extendStationSeed: fc.nat({ max: 10_000 }),
  }),
);

describe('Property 26: una Línea_en_Retirada no se puede editar (Task 11.5) — Validates: Requirements 16.21', () => {
  it('extend/shorten/close sobre una Línea en retirada devuelven RETIRING con prioridad y no cambian el estado', () => {
    fc.assert(
      fc.property(
        retiringEditCaseArb,
        ({ data, startSeed, stepSeeds, editKind, end, extendStationSeed }) => {
          const map = loadOrThrow(data);
          const line = buildPath(map, 0, startSeed, stepSeeds);

          const stationIds = [...map.stations.keys()];
          const extendStation = stationIds[extendStationSeed % stationIds.length];

          // La Línea 0 está en retirada; una segunda Línea activa (id 1) existe
          // para que el estado no sea trivial.
          const other = buildPath(map, 1, startSeed + 7, stepSeeds);
          const state: EditableState = {
            lines: [line, other],
            map,
            retiring: [0],
            buses: [],
          };
          const linesBefore = state.lines;
          const retiringBefore = [...(state.retiring ?? [])];

          let edit:
            | { type: 'extend'; line: number; station: number }
            | { type: 'shorten'; line: number; end: 'head' | 'tail' }
            | { type: 'close'; line: number };
          if (editKind === 'extend') {
            edit = { type: 'extend', line: 0, station: extendStation };
          } else if (editKind === 'shorten') {
            edit = { type: 'shorten', line: 0, end };
          } else {
            edit = { type: 'close', line: 0 };
          }

          const result = editLines(state, edit);

          // (1) RETIRING con prioridad sobre cualquier otro Aviso.
          expect(result.notice?.code).toBe('RETIRING');

          // (2) El estado no cambió: mismas Líneas y mismo `retiring`.
          expect(result.state.lines).toEqual(linesBefore);
          expect(result.state.retiring).toEqual(retiringBefore);

          // (3) La Línea 0 conserva sus Estaciones y su `closed`.
          const after = result.state.lines.find((l) => l.id === 0);
          expect(after?.stations).toEqual(line.stations);
          expect(after?.closed).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  }, 60_000);
});

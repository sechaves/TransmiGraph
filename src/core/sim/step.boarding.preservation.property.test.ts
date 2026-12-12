// core/sim/step.boarding.preservation.property.test.ts — Pruebas de
// PRESERVACIÓN del bugfix `partida-abordaje` (Task 2, property-based).
//
// **Property 2: Preservation — Comportamiento fuera de la condición del bug**
//   — **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
//
// METODOLOGÍA (observación primero)
// ---------------------------------
// El arreglo (que el Pasajero elegible suba cuando un Bus activo de su Línea YA
// ESTÁ en su Estación, sin exigir la ida y vuelta) NO debe cambiar nada de lo que
// ya funciona para entradas que NO cumplen la Bug_Condition. Estas pruebas FIJAN
// la línea base del código ACTUAL (sin arreglar) capturando ese comportamiento
// como aserciones concretas que el arreglo deberá seguir respetando:
//
//   1. Pasajero cuya Ruta NO usa la Línea del Bus que cruza su Estación → sigue
//      'waiting' (incluso tras una ida y vuelta completa del Bus). — Req 3.1
//   2. Bus_en_Retirada que cruza una Estación → NO sube Pasajeros nuevos. — Req 3.2
//   3. Entregas, descensos por Transbordo/falta de Ruta y retirada de Buses →
//      mismo estado resultante que hoy. — Req 3.3
//   4. Subpasos sin cruce de Estación → ω crece como hoy; desenlace (`evaluate`,
//      derrota/victoria) idéntico; determinismo del Core preservado (V_k,
//      Dijkstra, |V₁| = 3). — Req 3.4
//
// Como solo existe UNA versión de `step` (aún sin arreglar), la preservación no
// se verifica comparando `step_original` con `step_fixed`, sino capturando la
// línea base en aserciones deterministas sobre mapas generados. Estas pruebas
// DEBEN PASAR sobre el código ACTUAL y seguirán pasando tras el arreglo (son la
// garantía de NO regresión). Mismo criterio que
// `step.livebuses.preservation.property.test.ts`.
//
// GENERACIÓN DE MAPAS: se reutiliza `arbitraryValidMap` (grafo COMPLETO: cualquier
// par de Estaciones distintas es una Avenida válida). Las Estaciones 0 y 1 están
// SIEMPRE en V₁ (Etapa 1, |V₁| = 3) y tienen Tipos DISTINTOS por construcción del
// generador. No se duplican generadores.
//
// _Requirements: 3.1, 3.2, 3.3, 3.4_

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { loadMap, type GameMap, type MapData, type ShapeType } from '../map';
import type { Line } from '../expanded';
import { LINE_COLORS } from '../lines';
import { arbitraryValidMap } from '../testing/arbitraries';
import {
  createGame,
  queueEdit,
  step,
  BUS_SPEED,
  type GameState,
  type SimPassenger,
} from './step';

const SEED = 12345; // Semilla fija de `createGame` (determinismo del Core).
const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

// Carga un `GameMap` del `MapData` generado (el generador SIEMPRE produce `ok`).
function toGameMap(data: MapData): GameMap {
  const result = loadMap(data);
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
  return result.map;
}

// Línea-camino que recorre `stations` en orden (color derivado del id).
function pathLine(id: number, stations: number[]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations, closed: false };
}

// Avanza `seconds` s en subpasos de `dt` (determinista). Con `dt = 0.1` es el
// subpaso real del motor.
function run(state: GameState, seconds: number, dt = 0.1): GameState {
  let s = state;
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) s = step(s, dt);
  return s;
}

// Tiempo (s) de UNA travesía de la Avenida de Peso `w` a la velocidad vigente.
function oneTraversal(w: number): number {
  return w / BUS_SPEED;
}

// Un Tipo distinto de los Tipos de las Estaciones 0 y 1 (siempre existe: hay 5
// Tipos y solo 2 están excluidos). Un Pasajero de este Tipo en la Estación 0 NO
// tiene ninguna Estación objetivo en la Línea-camino [0, 1] → `routeFrom`
// devuelve hint = null (Ruta que NO usa la Línea del Bus).
function typeNotOnLine01(map: GameMap): ShapeType {
  const t0 = map.stations.get(0)!.type;
  const t1 = map.stations.get(1)!.type;
  return SHAPE_TYPES.find((t) => t !== t0 && t !== t1)!;
}

// Devuelve el Pasajero inyectado (por id) del estado resultante.
function findP(state: GameState, id: number): SimPassenger {
  return state.passengers.find((p) => p.id === id)!;
}

// =============================================================================
// Preservación 1 — Pasajero cuya Ruta NO usa la Línea del Bus sigue 'waiting'
// (Validates: Req 3.1).
// =============================================================================
//
// Línea-camino [0, 1] con su Bus. Pasajero inyectado en la Estación 0 con un
// Tipo que NO aparece en la Línea (ni la Estación 0 ni la 1 son de ese Tipo), de
// modo que su Ruta óptima NO usa la Línea del Bus (hint = null: no hay objetivo
// alcanzable por la Línea). El Bus cruza la Estación 0 (tras la ida y vuelta,
// ventana HOLGADA de 2.5 travesías) y aun así el Pasajero NO sube: sigue
// 'waiting'. Esta entrada NO cumple la Bug_Condition (la Ruta no usa la Línea),
// así que el arreglo no debe tocarla.
describe('Preservación — Pasajero sin Ruta por la Línea del Bus sigue waiting (Req 3.1)', () => {
  it('un Pasajero cuya Ruta no usa la Línea del Bus que cruza su Estación no sube', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        // |V₁| = 3 y Tipos distintos en 0 y 1 (garantía del generador).
        expect(map.stations.get(0)!.type).not.toBe(map.stations.get(1)!.type);

        const id = 500;
        const base = createGame(SEED, map, [pathLine(0, [0, 1])]);
        const passenger: SimPassenger = {
          id,
          origin: 0,
          type: typeNotOnLine01(map), // Tipo ausente en la Línea [0, 1].
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        };
        const state: GameState = { ...base, passengers: [passenger] };

        // Ventana HOLGADA (2.5 travesías): el Bus ya rebotó en la 1 y REGRESÓ a la
        // 0, es decir CRUZÓ la Estación del Pasajero. Pese al cruce, al no usar su
        // Ruta esta Línea, no puede subir.
        const w = map.weight(0, 1);
        const after = run(state, oneTraversal(w) * 2.5);
        const p = findP(after, id);

        expect(p.status).toBe('waiting');
        expect(p.bus).toBeNull();
        expect(p.at).toBe(0);
        // Su Ruta no usa la Línea del Bus (0): hint null o de otra Línea (aquí no
        // hay otra), nunca line = 0.
        if (p.route !== null) expect(p.route.line).not.toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Preservación 2 — Bus_en_Retirada que cruza NO sube Pasajeros nuevos
// (Validates: Req 3.2).
// =============================================================================
//
// Línea-camino [0, 1]; se borra con `delete` para que su Bus pase a 'retiring'.
// Un Bus_en_Retirada que CRUZA una Estación con un Pasajero elegible esperando
// NO lo sube (en `processArrivals` el abordaje es `if (!retiring)`); además, la
// Línea sale de `state.lines`, con lo que el Pasajero tampoco tiene Ruta por
// ella. En ambos sentidos el Pasajero sigue 'waiting'. Entrada que NO cumple la
// Bug_Condition (el Bus no está activo): el arreglo no debe hacerlo subir.
describe('Preservación — Bus_en_Retirada que cruza no sube Pasajeros nuevos (Req 3.2)', () => {
  it('un Pasajero elegible no sube a un Bus en retirada que cruza su Estación', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        const destType = map.stations.get(1)!.type;

        // Partida con la Línea [0, 1] (su Bus nace en la Estación 0, hacia la 1).
        let state = createGame(SEED, map, [pathLine(0, [0, 1])]);
        // Borra la Línea: en el próximo subpaso su Bus pasa a 'retiring'.
        state = queueEdit(state, { type: 'delete', line: 0 });
        // Un subpaso para aplicar el borrado y marcar el Bus como 'retiring' (el
        // Bus aún no ha cruzado ninguna Estación: w ≥ 1 ⇒ 1 travesía ≥ 1/BUS_SPEED
        // > MAX_SUBSTEP = 0.1 cuando w/BUS_SPEED > 0.1; para w pequeños puede ya
        // haber llegado, por eso luego solo exigimos "no subió", no "sigue").
        state = step(state, 0.01);

        // Inyecta un Pasajero elegible (Tipo del destino 1) esperando en la
        // Estación 0 DESPUÉS de que el Bus sea 'retiring'.
        const id = 600;
        const passenger: SimPassenger = {
          id,
          origin: 0,
          type: destType,
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        };
        state = { ...state, passengers: [passenger] };

        // Avanza lo suficiente para que el Bus_en_Retirada CRUCE la Estación 0
        // (ida y vuelta holgada) antes de eliminarse en su Estación_de_Descenso.
        const w = map.weight(0, 1);
        const after = run(state, oneTraversal(w) * 2.5);
        const p = findP(after, id);

        // Nunca sube a un Bus en retirada: sigue 'waiting', sin Bus asignado.
        expect(p.status).toBe('waiting');
        expect(p.bus).toBeNull();
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Preservación 3 — Entregas, Transbordos y retirada: mismo estado resultante
// (Validates: Req 3.3).
// =============================================================================
//
// Línea [0, 1] con un Pasajero 'onboard' inyectado a mano en el Bus que viaja
// hacia la Estación 1 (Tipo del Pasajero = Tipo de la 1): al LLEGAR el Bus a la 1
// el Pasajero se ENTREGA ('delivered', delivered++). Esto NO cumple la
// Bug_Condition (el Pasajero no está 'waiting'), y el arreglo no altera entregas.
describe('Preservación — Entregas siguen funcionando igual (Req 3.3)', () => {
  it('un Pasajero a bordo se entrega al llegar a una Estación de su Tipo', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        const destType = map.stations.get(1)!.type;

        const base = createGame(SEED, map, [pathLine(0, [0, 1])]);
        // El 1.er Bus de la Línea [0, 1] nace en la Estación 0 hacia la 1.
        const bus = base.buses.find((b) => b.line === 0)!;
        const id = 700;
        const passenger: SimPassenger = {
          id,
          origin: 0,
          type: destType, // se entregará al llegar a la Estación 1.
          status: 'onboard',
          at: null,
          bus: bus.id,
          omega: 0,
          route: { nextStation: 1, line: 0 },
        };
        const busWith: typeof bus = { ...bus, onboard: [...bus.onboard, id] };
        const deliveredBefore = base.delivered;
        const state: GameState = {
          ...base,
          buses: base.buses.map((b) => (b.id === bus.id ? busWith : b)),
          passengers: [passenger],
        };

        // Una travesía holgada lleva el Bus hasta la Estación 1 (su destino).
        const w = map.weight(0, 1);
        const after = run(state, oneTraversal(w) * 1.5);
        const p = findP(after, id);

        expect(p.status).toBe('delivered');
        expect(p.bus).toBeNull();
        expect(p.at).toBeNull();
        expect(after.delivered).toBe(deliveredBefore + 1);
        // Ya no viaja a bordo de ningún Bus.
        for (const b of after.buses) expect(b.onboard).not.toContain(id);
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Preservación 4a — Subpasos sin cruce de Estación: ω crece como hoy
// (Validates: Req 3.4).
// =============================================================================
//
// Sin ninguna Línea (por tanto sin Buses ni cruces), un Pasajero 'waiting' solo
// acumula ω: por cada subpaso suma `subdt`. Se avanza una ventana corta (varios
// subpasos exactos de 0.1 s) en la que NINGÚN Bus cruza una Estación y se verifica
// que ω = (nº de subpasos) · 0.1, sin cambiar de estado. Esto NO cumple la
// Bug_Condition (no hay Bus) y el arreglo no debe alterar el crecimiento de ω.
describe('Preservación — Subpasos sin cruce: ω crece igual (Req 3.4)', () => {
  it('ω de un Pasajero que espera crece subdt por subpaso cuando ningún Bus cruza', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), fc.integer({ min: 1, max: 20 }), (mapData, nSteps) => {
        const map = toGameMap(mapData);
        // Partida SIN Líneas: no hay Buses, por tanto ningún cruce de Estación.
        const base = createGame(SEED, map, []);
        expect(base.buses).toHaveLength(0);

        const id = 800;
        const passenger: SimPassenger = {
          id,
          origin: 0,
          type: map.stations.get(1)!.type,
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        };
        let state: GameState = { ...base, passengers: [passenger] };

        for (let i = 0; i < nSteps; i++) state = step(state, 0.1);

        const p = findP(state, id);
        // Sigue esperando y su ω es exactamente la suma de los subpasos.
        expect(p.status).toBe('waiting');
        expect(p.omega).toBeCloseTo(nSteps * 0.1, 9);
        // Sin Buses, no cambia el conjunto de Buses ni hay entregas.
        expect(state.buses).toHaveLength(0);
        expect(state.delivered).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Preservación 4b — Determinismo del Core y desenlace idéntico (Validates: Req 3.4).
// =============================================================================
//
// `step` es pura y determinista: el mismo estado avanzado el mismo `dt` produce
// SIEMPRE el mismo resultado (ω, entregas, Buses, outcome, result). Se avanza una
// partida reproducible (semilla fija + Líneas [0,1]) por DOS caminos idénticos y
// se comparan los estados resultantes. Determinismo del Core (V_k, Dijkstra,
// |V₁| = 3) y desenlace (`evaluate`) no cambian para partidas que no activan el
// bug. El arreglo debe mantener esta pureza/determinismo.
describe('Preservación — Determinismo del Core y desenlace idéntico (Req 3.4)', () => {
  it('dos avances idénticos del mismo estado producen el MISMO resultado', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap(),
        fc.array(fc.double({ min: 0.1, max: 3, noNaN: true }), { minLength: 1, maxLength: 8 }),
        (mapData, dts) => {
          const map = toGameMap(mapData);
          // |V₁| = 3 (invariante del Core que la preservación fija).
          const v1 = [...map.stations.values()].filter((s) => s.stage === 1);
          expect(v1).toHaveLength(3);

          const base = createGame(SEED, map, [pathLine(0, [0, 1])]);

          let a = base;
          let b = base;
          for (const dt of dts) {
            a = step(a, dt);
            b = step(b, dt);
          }

          // Igualdad estructural del estado completo (pureza + determinismo).
          expect(a.time).toBeCloseTo(b.time, 9);
          expect(a.outcome).toBe(b.outcome);
          expect(a.stage).toBe(b.stage);
          expect(a.delivered).toBe(b.delivered);
          expect(a.buses).toStrictEqual(b.buses);
          expect(a.passengers).toStrictEqual(b.passengers);
          expect(a.result).toStrictEqual(b.result);
        },
      ),
      { numRuns: 100 },
    );
  });
});

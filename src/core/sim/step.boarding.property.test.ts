// core/sim/step.boarding.property.test.ts — Prueba de EXPLORACIÓN de la bug
// condition del bugfix `partida-abordaje` (Task 1, property-based).
//
// Property 1 (Bug Condition) — Abordaje en el cruce del Bus:
// toda partida con el GRAFO COMPLETO en la que un Pasajero 'waiting' en una
// Estación `s` tiene una Ruta óptima en H que usa la Línea `L` (con primer hop
// coherente con el sentido del Bus en camino) y un Bus activo de `L` CRUZA `s`
// (dando tiempo suficiente de subpasos), DEBE dejar al Pasajero en 'onboard'
// (o 'delivered' si su destino está en el trayecto), subiendo a TODOS los
// Pasajeros elegibles de `s` sin límite de capacidad.
//
//   **Validates: Requirements 1.1, 1.2, 1.3**
//
// IMPORTANTE (flujo bugfix, metodología observación-primero): esta prueba DEBE
// FALLAR sobre el código ACTUAL (sin arreglar). La falla CONFIRMA el bug: los
// Pasajeros aparecen en las Estaciones pero NUNCA abordan aunque un Bus cruce su
// Estación. NO se debe arreglar ni el test ni el código cuando falle en esta
// fase: la prueba encoda el comportamiento esperado y validará el arreglo cuando
// pase tras la implementación (Task 3.2).
//
// Enfoque: se generan mapas válidos con `arbitraryValidMap` (grafo COMPLETO, así
// que cualquier par de Estaciones distintas es una Avenida válida). Las
// Estaciones 0 y 1 pertenecen SIEMPRE a la Etapa 1 (V₁, visible al arrancar) y
// tienen Tipos DISTINTOS por construcción del generador, de modo que:
//   - origen = Estación 0,
//   - destino = Estación 1 (una Estación del Tipo del Pasajero),
//   - Pasajero θ = τ(Estación 1), situado 'waiting' en la Estación 0,
//   - Línea-camino L = [0, 1] (la Ruta óptima del Pasajero DEBE ir por L), con
//     un Bus de L que pasa por la Estación del Pasajero.
// El Pasajero se inyecta a mano en `state.passengers` (igual que en
// `step.examples.test.ts`) para que el escenario sea determinista y no dependa
// de la generación aleatoria de Pasajeros. No se duplican generadores: se
// reutiliza `arbitraryValidMap` del módulo de testing.
//
// VENTANA INDEPENDIENTE DE LA VELOCIDAD (clave de la exploración)
// ---------------------------------------------------------------
// El Bus de la Línea [0, 1] NACE en la Estación 0 (origen del Pasajero) y arranca
// hacia la Estación 1. El abordaje actual es "disparado-por-llegada": SOLO sube a
// un Pasajero cuando el Bus LLEGA (cruza) su Estación. Como el Bus ya "salió" de
// la Estación 0 en t = 0, el Pasajero que espera allí NO sube al nacer el Bus:
// debe aguardar a que el Bus REBOTE en la Estación 1 y REGRESE a la 0, lo que
// tarda `2*w/BUS_SPEED` s (ida y vuelta), con `w` = Peso de la Avenida 0-1.
//
// La prueba asevera el abordaje dentro de UNA sola travesía (`~1.5*w/BUS_SPEED`
// s), ANTES de que el Bus pueda regresar. Esa ventana es INDEPENDIENTE de la
// velocidad y del tamaño del Peso: el comportamiento esperado (Req 2.2) es que el
// Pasajero suba cuando el Bus activo de su Línea ESTÁ en su Estación (incluido el
// Bus recién nacido allí), sin exigir una ida y vuelta completa. Sobre el código
// SIN arreglar el Pasajero sigue 'waiting' en esa ventana → FALLA. Con Pesos
// grandes (mapas reales) la ida y vuelta supera incluso el límite de espera de
// 60 s y el Pasajero pierde la partida 'waiting' (el bug reportado).

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { loadMap, type GameMap } from '../map';
import type { Line } from '../expanded';
import { LINE_COLORS } from '../lines';
import { arbitraryValidMap } from '../testing/arbitraries';
import { createGame, step, BUS_SPEED, type GameState, type SimPassenger } from './step';

const SEED = 12345; // Semilla fija de `createGame` (determinismo del Core).

// Carga un `GameMap` a partir del `MapData` generado. El generador produce, por
// construcción, mapas que SIEMPRE pasan `loadMap`.
function toGameMap(data: Parameters<typeof loadMap>[0]): GameMap {
  const result = loadMap(data);
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
  return result.map;
}

// Línea-camino que recorre `stations` en orden (color derivado del id).
function pathLine(id: number, stations: number[]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations, closed: false };
}

// Avanza `seconds` s en subpasos de `dt` (determinista). Con `dt = 0.1` se usa
// el subpaso real del motor.
function run(state: GameState, seconds: number, dt = 0.1): GameState {
  let s = state;
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) s = step(s, dt);
  return s;
}

// Tiempo (s) que tarda un Bus en recorrer UNA vez la Avenida de Peso `w` a la
// velocidad vigente: w / BUS_SPEED. El Bus de la Línea [0, 1] nace en la
// Estación 0 (origen del Pasajero) y llega a la Estación 1 en `w/BUS_SPEED` s;
// solo REGRESA a la Estación 0 tras el REBOTE, en `2*w/BUS_SPEED` s.
function oneTraversal(w: number): number {
  return w / BUS_SPEED;
}

// Construye el escenario mínimo determinista a partir de un mapa generado:
// Pasajero θ = τ(Estación 1) 'waiting' en la Estación 0, Línea-camino [0, 1] con
// su Bus. `ids` son los ids de los Pasajeros a inyectar en la Estación 0 (uno o
// varios, para el caso "sin tope de capacidad").
function buildScenario(map: GameMap, ids: number[]): GameState {
  const origin = 0;
  const dest = 1; // 0 y 1 están SIEMPRE en V₁ y tienen Tipos DISTINTOS.
  const destType = map.stations.get(dest)!.type;

  const base = createGame(SEED, map, [pathLine(0, [origin, dest])]);
  const passengers: SimPassenger[] = ids.map((id) => ({
    id,
    origin,
    type: destType, // destino = una Estación (la 1) de este Tipo en la Línea.
    status: 'waiting',
    at: origin,
    bus: null,
    omega: 0,
    route: null,
  }));
  return { ...base, passengers };
}

// Devuelve los Pasajeros inyectados (por id) del estado resultante.
function pick(state: GameState, ids: number[]): SimPassenger[] {
  return ids.map((id) => state.passengers.find((p) => p.id === id)!);
}

// =============================================================================
// Caso A — Abordaje en camino directo, en la ventana de UNA travesía (Req 1.1).
// =============================================================================
//
// Pasajero θ 'waiting' en la Estación 0, Línea-camino [0, 1] con su Bus (que
// nace en la Estación 0), destino en la Estación 1 (Tipo θ). El abordaje debe
// ocurrir cuando el Bus activo de su Línea está en su Estación, SIN exigir una
// ida y vuelta: dentro de `~1.5*w/BUS_SPEED` s, ANTES de que el Bus regrese a la
// Estación 0 (que sería en `2*w/BUS_SPEED` s). Sobre el código SIN arreglar el
// Pasajero sigue 'waiting' en esa ventana → la aserción FALLA (contraejemplo que
// prueba el bug). La ventana es INDEPENDIENTE de la velocidad y del Peso.
describe('Property 1 (Bug Condition) — Caso A: abordaje en la ventana de una travesía', () => {
  it('el Pasajero elegible sube (o se entrega) sin esperar la ida y vuelta del Bus', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        // Precondición: 0 y 1 existen y tienen Tipos distintos (garantía de V₁).
        expect(map.stations.has(0)).toBe(true);
        expect(map.stations.has(1)).toBe(true);
        expect(map.stations.get(0)!.type).not.toBe(map.stations.get(1)!.type);

        const ids = [999];
        const state = buildScenario(map, ids);

        // Ventana < ida y vuelta: 1.5 travesías. El Bus llega a la Estación 1 en
        // 1 travesía y solo regresa a la 0 en 2 travesías, de modo que el código
        // SIN arreglar NO puede haber abordado aún dentro de esta ventana.
        const w = map.weight(0, 1);
        const after = run(state, oneTraversal(w) * 1.5);
        const [p] = pick(after, ids);

        // Property 1: el Pasajero NO puede seguir 'waiting'; debe haber abordado
        // ('onboard') o llegado ('delivered').
        expect(p.status === 'onboard' || p.status === 'delivered').toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Caso B — Sin tope de capacidad: TODOS los elegibles suben (Req 1.1).
// =============================================================================
//
// Varios Pasajeros elegibles en la misma Estación 0; cuando el Bus los recoge
// deben subir TODOS (decisión del usuario: sin límite de capacidad), dentro de
// la misma ventana de una travesía. Sobre el código SIN arreglar ninguno sube
// en esa ventana → FALLA.
describe('Property 1 (Bug Condition) — Caso B: sin tope de capacidad', () => {
  it('todos los Pasajeros elegibles de la Estación suben sin ida y vuelta', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        const ids = [900, 901, 902, 903];
        const state = buildScenario(map, ids);

        const w = map.weight(0, 1);
        const after = run(state, oneTraversal(w) * 1.5);
        const ps = pick(after, ids);

        // Sin tope: ninguno queda 'waiting'; todos abordaron o se entregaron.
        for (const p of ps) {
          expect(p.status === 'onboard' || p.status === 'delivered').toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Caso C — Aislamiento de la causa raíz (H1 vs H2/H3).
// =============================================================================
//
// Repite el escenario comparando DOS ventanas, ambas medidas en travesías del
// Bus (independientes de la velocidad y del Peso):
//   - "ajustada": 1.5 travesías — el Bus aún NO ha podido regresar a la 0.
//   - "holgada": 2.5 travesías — el Bus YA rebotó en la 1 y regresó a la 0
//     (una llegada a la Estación 0 ocurre en 2 travesías).
//
// Lectura del aislamiento (se documenta al pie tras ejecutar):
//   - Si con la ventana HOLGADA el Pasajero SÍ aborda pero con la AJUSTADA NO,
//     la causa es de TEMPORIZACIÓN/VELOCIDAD (H1): el abordaje es correcto pero
//     exige que el Bus LLEGUE (cruce) la Estación, y el Bus recién nacido allí
//     no genera esa llegada hasta que da la vuelta. "Nunca llega el momento" si
//     la ida y vuelta supera el límite de espera (Pesos grandes → derrota).
//   - Si NO aborda NI con la ventana holgada, la causa sería LÓGICA (H2/H3).
//
// Este caso asevera la condición MÍNIMA del bug corregido: con la ventana
// AJUSTADA (sin ida y vuelta) el Pasajero DEBE abordar. Sobre el código SIN
// arreglar FALLA aquí (no aborda sin la ida y vuelta).
describe('Property 1 (Bug Condition) — Caso C: aislamiento H1 vs H2/H3', () => {
  it('el Pasajero aborda sin necesidad de la ida y vuelta del Bus', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        const ids = [777];
        const w = map.weight(0, 1);

        // Ventana AJUSTADA: 1.5 travesías (el Bus no ha regresado a la 0).
        const ajustado = run(buildScenario(map, ids), oneTraversal(w) * 1.5);
        const [p] = pick(ajustado, ids);

        // El abordaje DEBE ocurrir sin la ida y vuelta. Sobre el código SIN
        // arreglar esto FALLA; el pie del archivo documenta que con la ventana
        // holgada (2.5 travesías) SÍ aborda → causa = temporización/velocidad (H1).
        expect(p.status === 'onboard' || p.status === 'delivered').toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// CONTRAEJEMPLO Y CAUSA RAÍZ (documentados tras ejecutar sobre el código sin arreglar)
// =============================================================================
//
// Resultado CONFIRMADO: los TRES casos FALLAN sobre el código sin arreglar, lo
// que prueba el bug (el Pasajero NO aborda aunque un Bus activo de su Línea esté
// en su Estación, mientras el Bus no complete una ida y vuelta).
//
// Ejecución: `npx vitest --run src/core/sim/step.boarding.property.test.ts`
//   → Test Files 1 failed (1) · Tests 3 failed (3)
//
// Contraejemplo (idéntico en los tres casos, tras el shrink de fast-check):
//   fast-check seed Caso A: -1901649459  (shrunk 53 veces)
//   mapa mínimo:
//     stations: [
//       { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },   // origen del Pasajero
//       { id: 1, x: 3, y: 0, type: 'square', stage: 1 },    // destino (Tipo θ = square)
//       { id: 2, x: 0, y: 3, type: 'circle', stage: 1 },
//     ]
//   escenario: Pasajero θ = square 'waiting' en la Estación 0; Línea-camino
//     [0, 1]; un Bus que NACE en la Estación 0 (from=0, to=1, dir=+1, progress=0).
//   Peso de la Avenida 0-1: w = round(dist(0,1)) = 3; BUS_SPEED = 15.
//     1 travesía = w/BUS_SPEED = 0.200 s.
//   esperado: en la ventana AJUSTADA (1.5 travesías = 0.300 s) el Pasajero está
//     'onboard'/'delivered'.
//   obtenido: sigue 'waiting'   (AssertionError: expected false to be true).
//
// AISLAMIENTO DE LA CAUSA RAÍZ (Caso C, confirmado empíricamente):
//   - ventana AJUSTADA (1.5 travesías = 0.300 s): status = 'waiting'   → NO aborda
//   - ventana HOLGADA  (2.5 travesías = 0.500 s): status = 'onboard'   → SÍ aborda
//   Con holgura (tras la ida y vuelta) el abordaje SÍ ocurre; sin ella, NO.
//
// CAUSA RAÍZ CONFIRMADA = H1 (TEMPORIZACIÓN/VELOCIDAD).
//   El abordaje es "disparado-por-llegada": `processArrivals` → `boardAtStation`
//   solo corre para las Estaciones que un Bus CRUZA (registradas en `arrivals`
//   por `moveBuses`). La lógica de abordaje es CORRECTA (sube bien cuando llega),
//   pero un Bus que NACE en la Estación del Pasajero (el 1.er Bus de una Línea en
//   camino sale de la primera Estación en t = 0) NO registra una llegada a esa
//   Estación: ya "salió". El Pasajero que espera allí no sube hasta que el Bus
//   REBOTA en la otra Punta y REGRESA (una llegada a la Estación 0 ocurre a los
//   `2*w/BUS_SPEED` s). El abordaje depende, pues, del tiempo/velocidad: "nunca
//   llega el momento" dentro de la ventana de una travesía. Con Pesos grandes
//   (mapas reales) la ida y vuelta `2*w/BUS_SPEED` supera el límite de espera de
//   60 s y el Pasajero PIERDE la partida 'waiting' (el bug reportado: "el Bus
//   sigue derecho y el Pasajero se queda esperando hasta perder la partida").
//
//   NO es H2 (dirección en camino): la Ruta del Pasajero tiene
//   hint.nextStation = 1 = bus.to desde el primer subpaso (verificado), de modo
//   que el emparejamiento de sentido SÍ se cumpliría si hubiera llegada.
//   NO es H3 (Ruta no calculada a tiempo): `route` se fija a {nextStation:1,
//   line:0} ya en el primer subpaso; el Pasajero tiene Ruta válida todo el tiempo.
//
// GUÍA PARA LA TAREA 3 (arreglo, H1): hacer que el abordaje NO dependa de una
// llegada "de cruce" cuando el Bus activo de la Línea YA ESTÁ en la Estación del
// Pasajero (incluido el Bus recién nacido allí): evaluar el abordaje también para
// el Bus posado en su Estación de salida, de modo que el Pasajero suba sin
// esperar la ida y vuelta. Sin límite de capacidad; preservando pureza,
// determinismo, entregas/descensos/retirada y el resto del comportamiento.

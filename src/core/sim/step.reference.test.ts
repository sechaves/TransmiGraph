// core/sim/step.reference.test.ts — Pruebas de EJEMPLO del consumo de la
// Red_Referencia en la partida (optimo-referencia, Task 4.3).
// _Requirements: 7.2, 7.3_
//
// Verifica que `finalize`/`checkOutcome` pasa `state.reference` a `evaluate`:
//   - Con `createGame(seed, map, lines, { reference })`, el `state.result` usa
//     `S_ref` (modo referencia): `usedReference === true` y `sStar` coincide con
//     `Σ playerDistToType(reference, map, origin, type)` sobre los Pasajeros P
//     evaluados.
//   - Sin `reference`, el `state.result` es el clásico (`usedReference === false`).
//
// Escenario determinista: se arma un `GameState` con un único Pasajero que
// ESPERA en su origen con `omega` justo por debajo del límite (`WAIT_LIMIT`) y
// SIN Bus que lo recoja, de modo que un `step` pequeño cruce el límite y
// `checkOutcome` declare 'lose', fijando `state.result` UNA sola vez. Así el
// desenlace no depende de la geometría de los Buses ni de tiempos finos.

import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type StationData, type EdgeData } from '../map';
import type { Line } from '../expanded';
import { playerDistToType } from '../expanded';
import { LINE_COLORS } from '../lines';
import { createGame, step, WAIT_LIMIT, type GameState, type SimPassenger } from './step';

// --- helpers --------------------------------------------------------------

// Mapa en fila recta de 5 Estaciones 0-1-2-3-4 (Avenidas de Peso 1). La
// Estación 2 es 'square' y la 4 'triangle'; el resto 'circle'. Etapas: las 3
// primeras en la Etapa 1 y cada siguiente en una Etapa nueva (válido para
// loadMap).
function rowMap(): GameMap {
  const types: StationData['type'][] = ['circle', 'circle', 'square', 'circle', 'triangle'];
  const stations: StationData[] = [];
  for (let i = 0; i < 5; i++) {
    stations.push({ id: i, x: i, y: 0, type: types[i], stage: i <= 2 ? 1 : i - 1 });
  }
  const edges: EdgeData[] = [];
  for (let i = 0; i + 1 < 5; i++) edges.push({ u: i, v: i + 1 });
  const loaded = loadMap({ stations, edges });
  if (!loaded.ok) throw new Error('mapa inválido: ' + loaded.error.message);
  return loaded.map;
}

function pathLine(id: number, stations: number[]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations, closed: false };
}

// Un Pasajero que espera en `origin` con destino `type`, con `omega` a un paso
// de cruzar el límite de espera: el primer `step` lo lleva a la derrota y
// dispara la evaluación final.
function waitingPassenger(id: number, origin: number, type: SimPassenger['type']): SimPassenger {
  return {
    id,
    origin,
    type,
    appearsAt: 0,
    status: 'waiting',
    at: origin,
    bus: null,
    omega: WAIT_LIMIT, // un `step` de dt > 0 lo deja en omega > WAIT_LIMIT ⇒ 'lose'
    route: null,
  };
}

// Inyecta los Pasajeros y avanza un `step` pequeño para forzar el desenlace.
// Devuelve el estado ya finalizado (outcome !== 'playing', con `result`).
function finishWith(state: GameState, passengers: SimPassenger[]): GameState {
  const seeded: GameState = { ...state, passengers };
  const after = step(seeded, 0.1);
  if (after.outcome === 'playing' || after.result === undefined) {
    throw new Error('el escenario no finalizó la partida como se esperaba');
  }
  return after;
}

// Σ playerDistToType(lines, map, origin, type) sobre los Pasajeros (la MISMA
// métrica que usa `evaluate` para S_ref y S_H).
function sumDist(lines: readonly Line[], map: GameMap, passengers: readonly SimPassenger[]): number {
  let total = 0;
  for (const p of passengers) total += playerDistToType(lines, map, p.origin, p.type);
  return total;
}

// =============================================================================
// Consumo de la Red_Referencia en la partida (Req 7.2, 7.3).
// =============================================================================
describe('la partida usa S_ref cuando hay Red_Referencia y el clásico cuando no (Req 7.2, 7.3)', () => {
  it('con reference: state.result usa S_ref (usedReference === true y sStar = Σ playerDistToType(reference,…))', () => {
    const map = rowMap();
    // Red del jugador: recorre todo el camino 0..4.
    const playerLines = [pathLine(0, [0, 1, 2, 3, 4])];
    // Red de referencia FACTIBLE distinta: también conecta al Pasajero, pero es
    // otra red de líneas (misma geometría de camino, id/color propios). Lo que
    // importa es que `evaluate` use `playerDistToType(reference,…)` para S_ref.
    const reference = [pathLine(5, [0, 1, 2, 3, 4])];

    const state = createGame(1, map, playerLines, { reference });
    expect(state.reference).toBe(reference);

    // Pasajero en 1 con destino 'triangle' (Estación 4): ruta finita por ambas
    // redes. Se usa la Estación 1 (no la 0) porque los Buses iniciales de una
    // Línea-camino de 5 Estaciones nacen POSADOS en las Puntas (0 y 4), y un Bus
    // posado en la Estación del Pasajero lo abordaría antes del chequeo de
    // derrota; desde la 1 nadie lo recoge en el primer `step` y la derrota se
    // dispara de forma determinista.
    const passengers = [waitingPassenger(999, 1, 'triangle')];
    const after = finishWith(state, passengers);

    const result = after.result!;
    expect(after.outcome).toBe('lose');
    expect(result.usedReference).toBe(true);

    // sStar reportado == Σ playerDistToType(reference, map, origin, type).
    const expectedSRef = sumDist(reference, map, passengers);
    expect(Number.isFinite(expectedSRef)).toBe(true);
    expect(result.sStar).toBe(expectedSRef);

    // sH == Σ playerDistToType(playerLines, …) y r == sH/sStar.
    const expectedSH = sumDist(playerLines, map, passengers);
    expect(result.sH).toBe(expectedSH);
    expect(result.r).toBe(expectedSH / expectedSRef);

    // Jugador y referencia conectan al Pasajero con el mismo costo ⇒ r = 1, 3★.
    expect(result.r).toBe(1);
    expect(result.stars).toBe(3);
  });

  it('sin reference: state.result es el clásico (usedReference === false)', () => {
    const map = rowMap();
    const playerLines = [pathLine(0, [0, 1, 2, 3, 4])];

    const state = createGame(1, map, playerLines); // 4.º parámetro omitido
    expect(state.reference).toBeUndefined();

    // Origen 1 por la misma razón que el caso anterior (evitar el abordaje por
    // un Bus posado en la Punta antes del chequeo de derrota).
    const passengers = [waitingPassenger(999, 1, 'triangle')];
    const after = finishWith(state, passengers);

    const result = after.result!;
    expect(after.outcome).toBe('lose');
    // Modo clásico: sStar = Σ d*_k (óptimo del subgrafo G[V_k]), no S_ref.
    expect(result.usedReference).toBe(false);

    // sH se calcula igual (playerDistToType sobre la red del jugador), con la
    // MISMA métrica que el modo referencia.
    const expectedSH = sumDist(playerLines, map, passengers);
    expect(result.sH).toBe(expectedSH);

    // Diferencia clave con el modo referencia: el óptimo clásico `d*_k` solo mira
    // las Estaciones de V_k (stage ≤ k). En el instante de la derrota k = 1, así
    // que el destino 'triangle' (Estación 4, de una Etapa posterior) NO está en
    // V_1 y `d*_k = Infinity` ⇒ sStar = Infinity y r = 0 (el jugador "mejora" un
    // óptimo inalcanzable). El modo referencia, en cambio, usó `playerDistToType`
    // sobre TODO el mapa y dio un sStar finito: las dos ramas difieren.
    expect(result.sStar).toBe(Infinity);
    expect(result.r).toBe(0);
  });

  it('el mismo desenlace cambia de óptimo según se pase o no la referencia', () => {
    // Referencia con un costo distinto al óptimo clásico: el Pasajero sale de 1
    // (no de 0). Por el camino, playerDistToType mide la distancia real por la
    // red; el óptimo clásico d*_k puede diferir. Basta con comprobar que el modo
    // (usedReference) y el sStar se corresponden con lo esperado en cada llamada.
    const map = rowMap();
    const playerLines = [pathLine(0, [0, 1, 2, 3, 4])];
    const reference = [pathLine(5, [1, 2, 3, 4])];
    const passengers = [waitingPassenger(999, 1, 'triangle')];

    const withRef = finishWith(createGame(2, map, playerLines, { reference }), passengers);
    const withoutRef = finishWith(createGame(2, map, playerLines), passengers);

    expect(withRef.result!.usedReference).toBe(true);
    expect(withRef.result!.sStar).toBe(sumDist(reference, map, passengers));

    expect(withoutRef.result!.usedReference).toBe(false);
    // S_H idéntico en ambos modos (misma red del jugador, mismos Pasajeros).
    expect(withRef.result!.sH).toBe(withoutRef.result!.sH);
  });
});

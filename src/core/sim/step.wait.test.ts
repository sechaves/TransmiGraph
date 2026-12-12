// core/sim/step.wait.test.ts — Pruebas de EJEMPLO del contador de espera ω y la
// condición de derrota (Task 12.3). _Requirements: 17.4, 17.8_
//
// Son pruebas de ejemplo deterministas (NO property-based: la Property 24 es la
// Task 12.4 y la Property 16 la Task 12.5). Cada caso arma un `GameState` con
// `createGame` y avanza con `step` usando `dt` FIJOS para controlar el Tiempo de
// Juego y, con él, el crecimiento de ω.
//
// ESCENARIO CONTROLADO — un Pasajero que NUNCA puede abordar
// ----------------------------------------------------------
// Para aislar el borde 60/61 s de forma determinista se inyecta un Pasajero que
// espera en una Estación pero cuyo Tipo objetivo θ NO existe en NINGUNA Estación
// del Mapa. Entonces `routeFrom` no halla ningún nodo objetivo y la Ruta es
// `null`: ningún Bus lo sube (Req 16.41). Así el Pasajero permanece 'waiting'
// desde t = 0 y su ω crece exactamente con el Tiempo de Juego transcurrido
// (Req 17.1), sin depender de la generación aleatoria ni de abordajes. El tope
// de aparición de ω se evita porque el Pasajero ya está 'waiting' al construir
// el estado (no hay `appearsAt` que esperar).
//
// Nota sobre el borde (Req 17.4, 17.8): la derrota se declara con ω > 60 s
// ESTRICTO (`checkOutcome` usa `omega > WAIT_LIMIT`). Por eso ω = 60.0 exacto NO
// pierde y basta cruzar por encima (p. ej. 60.1 s) para perder.

import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type StationData, type EdgeData } from '../map';
import type { Line } from '../expanded';
import { LINE_COLORS } from '../lines';
import {
  createGame,
  step,
  WAIT_LIMIT,
  type GameState,
  type SimPassenger,
} from './step';

// --- helpers --------------------------------------------------------------

// Avanza `seconds` s en pasos de `dt` fijos (determinista). `seconds` debe ser
// un múltiplo (aprox.) de `dt`.
function run(state: GameState, seconds: number, dt = 0.1): GameState {
  let s = state;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) s = step(s, dt);
  return s;
}

// Mapa recto 0-1-2 de Peso 1 por Avenida. Ningún Tipo 'star' en el Mapa, de modo
// que un Pasajero con θ = 'star' no tiene Ruta posible (no puede abordar).
function noStarMap(): GameMap {
  const stations: StationData[] = [
    { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
    { id: 1, x: 1, y: 0, type: 'square', stage: 1 },
    { id: 2, x: 2, y: 0, type: 'triangle', stage: 1 },
  ];
  const edges: EdgeData[] = [
    { u: 0, v: 1 },
    { u: 1, v: 2 },
  ];
  const result = loadMap({ stations, edges });
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
  return result.map;
}

function pathLine(id: number, stations: number[]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations, closed: false };
}

// Un Pasajero que espera desde t = 0 en `at` con un Tipo objetivo inexistente en
// el Mapa: nunca aborda y su ω crece con el Tiempo de Juego.
function stuckPassenger(at: number): SimPassenger {
  return {
    id: 999,
    origin: at,
    type: 'star', // 'star' no existe en noStarMap(): sin Ruta, no aborda
    status: 'waiting',
    at,
    bus: null,
    omega: 0,
    route: null,
  };
}

// Estado base: Mapa sin 'star', una Línea 0-1-2 y un único Pasajero atascado.
function stuckState(): GameState {
  const map = noStarMap();
  const line = pathLine(0, [0, 1, 2]);
  const state = createGame(1, map, [line]);
  return { ...state, passengers: [stuckPassenger(0)] };
}

// =============================================================================
// WAIT_LIMIT es 60 s (sanidad del supuesto del borde).
// =============================================================================
describe('límite de espera (Req 17.4)', () => {
  it('WAIT_LIMIT vale 60 s', () => {
    expect(WAIT_LIMIT).toBe(60);
  });
});

// =============================================================================
// Borde inferior: a ω = 60 s (o justo por debajo) NO hay derrota (Req 17.4).
// =============================================================================
describe('ω en el límite no pierde (Req 17.4)', () => {
  it('justo por debajo de 60 s la partida sigue jugándose', () => {
    // 59 s: el Pasajero lleva esperando 59 s (< 60). No hay derrota.
    const after = run(stuckState(), 59);
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.status).toBe('waiting');
    expect(p?.omega).toBeGreaterThan(58.5);
    expect(p?.omega).toBeLessThanOrEqual(60);
    expect(after.outcome).toBe('playing');
  });

  it('a ω = 60.0 exacto NO pierde (borde con igualdad, Req 17.4)', () => {
    // Se avanza en un ÚNICO `step` de 60 s: `step` lo subdivide en subpasos de
    // 0,1 s (sin deriva de acumular `dt` en el bucle del test), dejando ω en 60
    // exacto y `time` en 60. Como la derrota exige ω > 60 ESTRICTO, a 60.0 justo
    // la partida sigue 'playing'.
    const state = stuckState();
    const after = step(state, WAIT_LIMIT); // un solo step de 60 s
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.omega).toBeCloseTo(60, 6);
    expect(p?.status).toBe('waiting');
    expect(after.outcome).toBe('playing');
  });
});

// =============================================================================
// Borde superior: al cruzar 60 s SÍ hay derrota (Req 17.8).
// =============================================================================
describe('ω por encima de 60 s pierde (Req 17.8)', () => {
  it('a ~60.1 s (primer subpaso por encima de 60) la partida se declara perdida', () => {
    // Avanza a 60.0 exactos (sigue 'playing') y luego UN subpaso más (0,1 s):
    // ω pasa a ~60.1 > 60 y `checkOutcome` declara la derrota en ese mismo
    // subpaso, porque `incrementOmega` corre antes del chequeo.
    const at60 = step(stuckState(), WAIT_LIMIT);
    expect(at60.outcome).toBe('playing');
    const after = step(at60, 0.1);
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.omega).toBeGreaterThan(60);
    expect(after.outcome).toBe('lose');
  });

  it('a 61 s la partida está perdida (Req 17.8)', () => {
    const after = run(stuckState(), 61);
    expect(after.outcome).toBe('lose');
  });

  it('una vez perdida, `step` no vuelve a avanzar el estado', () => {
    const lost = run(stuckState(), 61);
    expect(lost.outcome).toBe('lose');
    const again = step(lost, 5);
    // El guard de `step` congela el estado terminado: mismo objeto y mismo time.
    expect(again).toBe(lost);
    expect(again.time).toBe(lost.time);
  });
});

// =============================================================================
// ω congelado a bordo (Req 17.2): mientras un Pasajero viaja, su ω no crece.
// =============================================================================
describe('ω congelado a bordo (Req 17.2)', () => {
  it('un Pasajero que sube a un Bus mantiene su ω mientras viaja', () => {
    // CAMBIO DE CONTRATO (bugfix `partida-abordaje`, causa raíz H1): antes este
    // escenario ponía al Pasajero en la Estación 0, la MISMA en la que nace el
    // 1.er Bus de la Línea-camino. Con el bug, el Bus "ya había salido" de la 0 y
    // no recogía al Pasajero posado allí hasta completar la ida y vuelta (~4 s),
    // de modo que `ω al abordar` era > 0 SOLO por culpa de esa espera bugueada.
    // El arreglo hace que un Bus activo POSADO en una Estación recoja de inmediato
    // a los Pasajeros elegibles (abordaje independiente de la ida y vuelta), así
    // que un Pasajero en la Estación 0 subiría en t = 0 con ω = 0.
    //
    // Para CONSERVAR la cobertura (ω > 0 real al abordar y, sobre todo, el
    // congelamiento de ω a bordo del Req 17.2), se REUBICA al Pasajero LEJOS del
    // Bus: nace en la Estación 2, donde el Bus NO está posado en t = 0. El Bus
    // sale de la 0, recorre 0→1→2 y recién al CRUZAR la Estación 2 (rebote hacia
    // la 1) recoge al Pasajero, que para entonces ya acumuló ω > 0 genuino. θ del
    // Pasajero = 'circle' (destino: Estación 0), alcanzable por la misma Línea en
    // el sentido de regreso. Las Avenidas tienen Peso 15 (coordenadas a distancia
    // 15), de modo que el Bus tarda 30/BUS_SPEED = 2 s en llegar a la Estación 2:
    // ω al abordar ≈ 2 s, estable y claramente positivo con BUS_SPEED = 15.
    const stations: StationData[] = [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 }, // destino del Pasajero
      { id: 1, x: 15, y: 0, type: 'triangle', stage: 1 },
      { id: 2, x: 30, y: 0, type: 'square', stage: 1 }, // origen del Pasajero
    ];
    const edges: EdgeData[] = [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
    ];
    const loaded = loadMap({ stations, edges });
    if (!loaded.ok) throw new Error('mapa inválido: ' + loaded.error.message);
    const map = loaded.map;

    const line = pathLine(0, [0, 1, 2]);
    let state = createGame(1, map, [line]);
    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 2,
          type: 'circle', // destino: Estación 0 (alcanzable en el sentido de regreso)
          status: 'waiting',
          at: 2,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // Avanza hasta que el Pasajero esté 'onboard' (el Bus llega a la Estación 2
    // en ~2 s y lo recoge al rebotar hacia la 1).
    let s = state;
    let omegaAtBoarding: number | null = null;
    for (let i = 0; i < 100 && omegaAtBoarding === null; i++) {
      s = step(s, 0.1);
      const p = s.passengers.find((x) => x.id === 999);
      if (p && p.status === 'onboard') omegaAtBoarding = p.omega;
    }
    expect(omegaAtBoarding).not.toBeNull();
    // Acumuló una espera REAL antes de subir (~2 s): el Bus tardó en llegar a la
    // Estación 2 del Pasajero. Esta ω > 0 es genuina (no depende del bug).
    expect(omegaAtBoarding as number).toBeGreaterThan(0);

    // Deja correr mientras sigue a bordo: ω NO debe crecer (congelado, Req 17.2).
    // Se usa `toBeLessThanOrEqual` y no igualdad estricta porque, con buses
    // rápidos (BUS_SPEED alto), puede ocurrir que el Pasajero baje y vuelva a
    // subir dentro del mismo step (bajada a waiting con ω=0, luego reabordaje),
    // lo que produce ω < omegaAtBoarding en la siguiente lectura. Ese caso es
    // correcto: el contador se reinició y no aumentó a bordo.
    //
    // La verificación comienza en el estado actual (donde ya detectamos que el
    // Pasajero estaba 'onboard') y avanza hasta 50 pasos de 0.1 s. Con
    // BUS_SPEED=15 el regreso 2→0 dura 30/15 = 2 s (~20 pasos), tras lo cual el
    // Pasajero se entrega en la Estación 0 (su Tipo); `sawOnboard = true` se
    // satisface con el estado ya capturado en el primer bucle antes de avanzar.
    let sawOnboard = false;
    // El estado actual `s` ya tiene al Pasajero 'onboard' (lo detectamos arriba).
    const pNow = s.passengers.find((x) => x.id === 999);
    if (pNow && pNow.status === 'onboard') {
      sawOnboard = true;
      expect(pNow.omega).toBeLessThanOrEqual((omegaAtBoarding as number) + 1e-9);
    }
    for (let i = 0; i < 50; i++) {
      s = step(s, 0.1);
      const p = s.passengers.find((x) => x.id === 999);
      if (p && p.status === 'onboard') {
        sawOnboard = true;
        expect(p.omega).toBeLessThanOrEqual((omegaAtBoarding as number) + 1e-9);
      }
    }
    expect(sawOnboard).toBe(true);
  });
});

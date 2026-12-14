// ui/transbordoVisual.test.ts — Fase 3 (feature edicion-partida): arreglo
// VISUAL del transbordo.
//
// La simulación (`step.ts`) ya mueve al Pasajero correctamente: al subir al
// primer bus queda `onboard` (at=null) y al bajar a esperar el transbordo queda
// `waiting` con `at = estación intermedia` (su `origin` NO cambia). El bug era
// de RENDER: MatchView proyectaba los Símbolos por `origin` (fijo), así que el
// Pasajero se seguía viendo en el ORIGEN tras subir al bus y reaparecía en el
// origen (no en la intermedia) al bajar a transbordar.
//
// Esta prueba usa la MISMA proyección que MatchView (filtrar `waiting` con
// `at !== null` y posicionar por `at`) sobre el estado REAL del simulador, y
// demuestra que:
//   (1) tras subir el Pasajero al primer bus ya NO hay Símbolo en el origen;
//   (2) al bajar a esperar el transbordo hay un Símbolo en la estación
//       INTERMEDIA y NINGUNO en el origen.
// Además comprueba que los Pasajeros a bordo se exponen por `p.bus` (para
// dibujarlos viajando). No se toca `evaluate`/outcome ni la acumulación de ω.

import { describe, expect, it } from 'vitest';
import { loadMap, type StationData, type EdgeData, type ShapeType } from '../core/map';
import { createGame, step, type GameState, BUS_SPEED } from '../core/sim/step';
import type { Line } from '../core/expanded';
import { waitingSymbols } from './passengerSymbols';
import type { Passenger } from '../core/passengers';

function pathLine(id: number, stations: number[]): Line {
  return { id, color: '#e6194b', stations, closed: false };
}

// Proyección IDÉNTICA a la de MatchView (Fase 3): Símbolos de los Pasajeros en
// espera, posicionados por su Estación de espera real `p.at` (no por `origin`).
function waitingSymbolsFrom(state: GameState) {
  const waiting: Passenger[] = state.passengers
    .filter((p) => p.status === 'waiting' && p.at !== null)
    .map((p) => ({ id: p.id, origin: p.at as number, type: p.type, appearsAt: p.appearsAt ?? 0 }));
  return waitingSymbols(waiting);
}

// Tipos a bordo por bus (IDÉNTICO a la derivación de MatchView para dibujar a
// los Pasajeros viajando).
function onboardByBus(state: GameState): Map<number, ShapeType[]> {
  const m = new Map<number, ShapeType[]>();
  for (const p of state.passengers) {
    if (p.status === 'onboard' && p.bus !== null) {
      const list = m.get(p.bus);
      if (list === undefined) m.set(p.bus, [p.type]);
      else list.push(p.type);
    }
  }
  return m;
}

describe('Fase 3 — visualización del transbordo (solo render; dificultad intacta)', () => {
  it('el Pasajero deja de verse en el origen al subir y pasa a verse en la estación de transbordo', () => {
    // Mapa en línea: Línea A 0-1-2, Línea B 2-3-4. Destino 'star' = Estación 4
    // (solo alcanzable por la Línea B). El Pasajero nace en 0 y transborda en 2.
    const stations: StationData[] = [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 1, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 2, y: 0, type: 'triangle', stage: 1 },
      { id: 3, x: 3, y: 0, type: 'circle', stage: 2 },
      { id: 4, x: 4, y: 0, type: 'star', stage: 2 },
    ];
    const edges: EdgeData[] = [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
      { u: 2, v: 3 },
      { u: 3, v: 4 },
    ];
    const loaded = loadMap({ stations, edges });
    if (!loaded.ok) throw new Error('mapa inválido: ' + loaded.error.message);
    const map = loaded.map;

    let state = createGame(1, map, [pathLine(0, [0, 1, 2]), pathLine(1, [2, 3, 4])]);
    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'star',
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // Estado inicial: el Pasajero espera en su origen (0) ⇒ hay un Símbolo en 0.
    expect(waitingSymbolsFrom(state).some((s) => s.origin === 0)).toBe(true);

    const obsdt = 1 / (BUS_SPEED * 2);
    let sawOnboardNoOrigin = false; // (1) a bordo y sin Símbolo en el origen
    let sawWaitingAtTransfer = false; // (2) esperando en la intermedia (2), no en 0
    let s = state;
    for (let i = 0; i < 300 * Math.round(0.1 / obsdt); i++) {
      s = step(s, obsdt);
      const p = s.passengers.find((x) => x.id === 999);
      if (p === undefined) break;

      const symbols = waitingSymbolsFrom(s);
      const hayEnOrigen = symbols.some((sym) => sym.origin === 0);

      if (p.status === 'onboard') {
        // Viaja a bordo: NO debe dibujarse en el origen, y debe exponerse en el
        // bus para verse viajando.
        expect(hayEnOrigen).toBe(false);
        const abordo = onboardByBus(s).get(p.bus as number) ?? [];
        if (abordo.includes('star')) sawOnboardNoOrigin = true;
      }

      if (p.status === 'waiting' && p.at === 2) {
        // Esperando el transbordo en la estación INTERMEDIA (2): el Símbolo está
        // en 2 y NO en el origen 0.
        expect(symbols.some((sym) => sym.origin === 2)).toBe(true);
        expect(hayEnOrigen).toBe(false);
        sawWaitingAtTransfer = true;
      }

      if (p.status === 'delivered') break;
    }

    expect(sawOnboardNoOrigin).toBe(true);
    expect(sawWaitingAtTransfer).toBe(true);
  });
});

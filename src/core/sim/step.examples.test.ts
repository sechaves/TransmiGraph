// core/sim/step.examples.test.ts — Pruebas de EJEMPLO del Simulation_Engine
// con `dt` fijos (Task 11.3). _Requirements: 16.30, 16.48_ (y de apoyo 16.3,
// 16.7, 16.11-16.13, 16.25-16.29, 16.33-16.39, 16.48).
//
// Son pruebas de ejemplo deterministas (NO property-based: eso es 11.4/11.5):
// cada caso construye un Mapa pequeño con `loadMap`, arma un `GameState` con
// `createGame` (+ ediciones vía `queueEdit`) y avanza con `step` usando `dt`
// FIJOS calculados a mano para posicionar los Buses de forma controlada.
//
// Convenio de coordenadas: las Estaciones se colocan a 1 unidad de distancia,
// de modo que el Peso de cada Avenida (round de la distancia euclídea) es 1 y
// un Bus la recorre en `1/BUS_SPEED` s. Así los tiempos de llegada a cada
// Estación son múltiplos de `1/BUS_SPEED` fáciles de derivar del valor vigente.
//
// NOTA sobre `BUS_SPEED` (Feature partida-ajustes, Req 1.5, 1.6): esta prueba
// NO codifica a mano los instantes de observación de los Buses. Los deriva del
// valor vigente de `BUS_SPEED`: lo que a 1 Cuadrito/s ocurría en `t` segundos,
// a la velocidad vigente ocurre en `t / BUS_SPEED` s. Para observar un Bus DENTRO
// de una Avenida (intervalo abierto `(a, b)` s a 1×) se usa el punto medio
// `((a + b) / 2) / BUS_SPEED`; donde solo se necesita "haber superado" un cruce
// se añade una holgura de un subpaso (`+ MAX_SUBSTEP`) para absorber la deriva de
// coma flotante. La INTENCIÓN de cada prueba (rebote en Punta, cierre de ciclo,
// conservación de `direction`, entrega, Transbordo, Descenso_Forzado) NO cambia:
// solo el reloj al que se observa.
//
// NOTA sobre el abordaje (arrival-triggered, Req 16.38): un Pasajero que espera
// en una Estación sube cuando un Bus LLEGA a esa Estación. El 1.er Bus de una
// Línea en camino parte de la primera Estación en t = 0 (ya "salió"), así que un
// Pasajero situado allí no sube en t = 0: sube cuando un Bus VUELVE a esa
// Estación. Los casos se diseñan para que el Bus llegue a la Estación del
// Pasajero.

import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap, type StationData, type EdgeData } from '../map';
import type { Line } from '../expanded';
import { LINE_COLORS } from '../lines';
import {
  createGame,
  queueEdit,
  step,
  busesFor,
  BUS_SPEED,
  MAX_SUBSTEP,
  type GameState,
  type SimBus,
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

// Mapa en fila recta de `n` Estaciones con Avenidas 0-1-...-(n-1) de Peso 1.
// `types[i]` fija el Tipo de la Estación i; `stages[i]` su Etapa.
//
// Etapa por defecto: las 3 primeras Estaciones (0,1,2) en la Etapa 1 y cada
// Estación siguiente en una Etapa nueva (3 -> 2, 4 -> 3, ...). Así loadMap
// valida (Etapa 1 con exactamente 3 Estaciones y >= 2 Tipos, y cada G[V_k]
// conexo por ser un camino). La reveladura de Etapas no afecta al movimiento de
// Buses: `createGame` crea los Buses de TODAS las Líneas de inmediato.
function defaultStage(i: number): number {
  return i <= 2 ? 1 : i - 1;
}

function rowMap(
  n: number,
  types?: StationData['type'][],
  stages?: number[],
): GameMap {
  const stations: StationData[] = [];
  for (let i = 0; i < n; i++) {
    stations.push({
      id: i,
      x: i,
      y: 0,
      type: types?.[i] ?? (i === 2 ? 'square' : 'circle'),
      stage: stages?.[i] ?? defaultStage(i),
    });
  }
  const edges: EdgeData[] = [];
  for (let i = 0; i + 1 < n; i++) edges.push({ u: i, v: i + 1 });
  const result = loadMap({ stations, edges });
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
  return result.map;
}

// Línea-camino que recorre las Estaciones `stations` en orden, con el id/color
// indicados (color derivado del id, como en la paleta de Líneas).
function pathLine(id: number, stations: number[]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations, closed: false };
}

function busesOfLine(state: GameState, lineId: number): SimBus[] {
  return state.buses.filter((b) => b.line === lineId);
}

// =============================================================================
// Valor de BUS_SPEED (K2 mejoras-core): se fija en 100 Cuadritos/s.
// =============================================================================
describe('BUS_SPEED tiene el valor de balance vigente (K2 mejoras-core)', () => {
  it('BUS_SPEED es exactamente 100', () => {
    expect(BUS_SPEED).toBe(100);
  });
});

// =============================================================================
// Revelado de Etapas (Req 16.3): la Etapa j se revela en (j-1)*7 s.
// =============================================================================
describe('revelado de Etapas a tiempo (Req 16.3)', () => {
  // Mapa de 5 Estaciones en 3 Etapas (1,1,1,2,3): stageCount = 3.
  function threeStageMap(): GameMap {
    return rowMap(
      5,
      ['circle', 'square', 'triangle', 'circle', 'square'],
      [1, 1, 1, 2, 3],
    );
  }

  it('la Etapa 1 es visible al comenzar (t = 0)', () => {
    const map = threeStageMap();
    const state = createGame(1, map, [pathLine(0, [0, 1, 2])]);
    expect(state.stage).toBe(1);
  });

  it('a los 7 s la Etapa pasa de 1 a 2', () => {
    const map = threeStageMap();
    const state = createGame(1, map, [pathLine(0, [0, 1, 2])]);
    // Justo antes de 7 s sigue en Etapa 1; al cruzar los 7 s pasa a 2. Se avanza
    // 7.05 s (no 7.0 exactos) porque sumar `dt = 0.1` 70 veces en coma flotante
    // acumula una deriva que deja `time` apenas por debajo de 7; 7.05 cruza el
    // umbral de forma limpia sin cambiar el instante de revelado (= 7 s).
    const justBefore = run(state, 6.9);
    expect(justBefore.stage).toBe(1);
    const at7 = run(state, 7.05);
    expect(at7.stage).toBe(2);
  });

  it('a los 14 s la Etapa llega a 3', () => {
    const map = threeStageMap();
    const state = createGame(1, map, [pathLine(0, [0, 1, 2])]);
    const at13 = run(state, 13);
    expect(at13.stage).toBe(2);
    const at14 = run(state, 14.05); // margen por deriva de coma flotante (ver arriba)
    expect(at14.stage).toBe(3);
  });

  it('no revela más allá de la última Etapa m', () => {
    const map = threeStageMap(); // m = 3
    const state = createGame(1, map, [pathLine(0, [0, 1, 2])]);
    const late = run(state, 35); // t = 35 s -> 1 + floor(35/7) = 6, acotado a 3
    expect(late.stage).toBe(3);
  });
});

// =============================================================================
// Buses 4/5/12 -> 1/2/3 (Req 16.7): 1 + floor(n/5).
// =============================================================================
describe('cantidad de Buses por Estaciones de la Línea (Req 16.7)', () => {
  it('busesFor(4|5|12) = 1|2|3', () => {
    expect(busesFor(4)).toBe(1);
    expect(busesFor(5)).toBe(2);
    expect(busesFor(12)).toBe(3);
  });

  it('el estado inicial tiene 1, 2 y 3 Buses para Líneas de 4, 5 y 12 Estaciones', () => {
    // Mapa de 12 Estaciones en fila: permite una Línea de 4, otra de 5 y otra de 12.
    const map = rowMap(12);
    const line4 = pathLine(0, [0, 1, 2, 3]);
    const line5 = pathLine(1, [0, 1, 2, 3, 4]);
    const line12 = pathLine(2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const state = createGame(1, map, [line4, line5, line12]);

    expect(busesOfLine(state, 0)).toHaveLength(1);
    expect(busesOfLine(state, 1)).toHaveLength(2);
    expect(busesOfLine(state, 2)).toHaveLength(3);
  });
});

// =============================================================================
// Rebote en Punta (Req 16.11): una Línea en camino invierte el sentido en cada
// Punta y nunca abandona la secuencia de Estaciones.
// =============================================================================
describe('rebote en Punta de una Línea en camino (Req 16.11)', () => {
  it('el Bus invierte direction al llegar a la última Punta', () => {
    // Línea 0-1-2 (Pesos 1). El 1.er Bus sale de 0 con direction +1 hacia 1.
    const map = rowMap(3);
    const line = pathLine(0, [0, 1, 2]);
    const state = createGame(1, map, [line]);

    const bus0 = busesOfLine(state, 0)[0];
    expect(bus0.from).toBe(0);
    expect(bus0.to).toBe(1);
    expect(bus0.direction).toBe(1);

    // El Bus cruza Estación 1 en t = 1/BUS_SPEED s y toca la Punta 2 en
    // t = 2/BUS_SPEED s, donde rebota a 2->1 (direction -1); volvería a 1 en
    // t = 3/BUS_SPEED s. Se observa en t = 2.5/BUS_SPEED s (punto medio del
    // intervalo (2/BUS_SPEED, 3/BUS_SPEED)), usando dt = 1/(BUS_SPEED*2) para que
    // los instantes k/BUS_SPEED sean múltiplos exactos del paso y se pueda
    // observar dentro de la Avenida. Nunca sale de {0,1,2}.
    const finedt = 1 / (BUS_SPEED * 2);
    const after = run(state, 2.5 / BUS_SPEED, finedt);
    const bus = busesOfLine(after, 0)[0];
    expect(bus.from).toBe(2);
    expect(bus.to).toBe(1);
    expect(bus.direction).toBe(-1);
    for (const b of busesOfLine(after, 0)) {
      expect([0, 1, 2]).toContain(b.from);
      expect([0, 1, 2]).toContain(b.to);
    }
  });

  it('rebota también en la Punta inicial, conservándose dentro de la Línea', () => {
    const map = rowMap(3);
    const state = createGame(1, map, [pathLine(0, [0, 1, 2])]);
    // Cruces: Estación 2 en t = 2/BUS_SPEED s (rebote), 1 en t = 3/BUS_SPEED s,
    // Estación 0 en t = 4/BUS_SPEED s (rebote) y de nuevo hacia 1. Se observa en
    // t = 4.5/BUS_SPEED s (punto medio del intervalo (4/BUS_SPEED, 5/BUS_SPEED))
    // donde from=0, to=1, direction=+1. Usa dt = 1/(BUS_SPEED*2) para alinearse
    // con los cruces exactos.
    const finedt = 1 / (BUS_SPEED * 2);
    const after = run(state, 4.5 / BUS_SPEED, finedt);
    const bus = busesOfLine(after, 0)[0];
    expect(bus.from).toBe(0);
    expect(bus.to).toBe(1);
    expect(bus.direction).toBe(1);
  });
});

// =============================================================================
// Cierre de ciclo (Req 16.12, 16.13): un Bus de una Línea en ciclo cruza la
// Avenida de cierre última->primera y conserva su Sentido_de_Marcha.
// =============================================================================
describe('Línea en ciclo: cruce de la Avenida de cierre (Req 16.12, 16.13)', () => {
  // Mapa cuadrado 0-1-2-3-0 (ciclo), todas las Avenidas de Peso 1.
  function squareCycleMap(): GameMap {
    const stations: StationData[] = [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 1, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 1, y: 1, type: 'triangle', stage: 1 },
      { id: 3, x: 0, y: 1, type: 'circle', stage: 2 },
    ];
    const edges: EdgeData[] = [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
      { u: 2, v: 3 },
      { u: 3, v: 0 },
    ];
    const result = loadMap({ stations, edges });
    if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
    return result.map;
  }

  it('el Bus cruza de la última a la primera Estación sin invertir el sentido', () => {
    const map = squareCycleMap();
    const cycle: Line = {
      id: 0,
      color: LINE_COLORS[0],
      stations: [0, 1, 2, 3],
      closed: true,
    };
    const state = createGame(1, map, [cycle]);
    // En ciclo el Bus sale de 0 con direction +1.
    const bus0 = busesOfLine(state, 0)[0];
    expect(bus0.from).toBe(0);
    expect(bus0.to).toBe(1);
    expect(bus0.direction).toBe(1);

    // Cruces: 1 en t = 1/BUS_SPEED s, 2 en t = 2/BUS_SPEED s, 3 en t = 3/BUS_SPEED s.
    // Se observa en t = 3.5/BUS_SPEED s (punto medio de (3/BUS_SPEED, 4/BUS_SPEED))
    // donde el Bus recorre 3->0 (la Avenida de cierre). direction sigue +1
    // (Req 16.13). Usa dt = 1/(BUS_SPEED*2) para alinearse con los cruces exactos.
    const finedt = 1 / (BUS_SPEED * 2);
    const after3 = run(state, 3.5 / BUS_SPEED, finedt);
    const bus3 = busesOfLine(after3, 0)[0];
    expect(bus3.from).toBe(3);
    expect(bus3.to).toBe(0);
    expect(bus3.direction).toBe(1);

    // En t = 4.5/BUS_SPEED s el Bus ha completado una vuelta (cruce de cierre 3->0
    // en t = 4/BUS_SPEED s) y recorre de nuevo 0->1 (+1): el sentido nunca se
    // invirtió (Req 16.13), a diferencia de un camino.
    const after4 = run(state, 4.5 / BUS_SPEED, finedt);
    const bus4 = busesOfLine(after4, 0)[0];
    expect(bus4.from).toBe(0);
    expect(bus4.to).toBe(1);
    expect(bus4.direction).toBe(1);
  });
});

// =============================================================================
// Entrega (Req 16.33): un Pasajero cuyo Tipo θ está en una Estación de su Línea
// pasa a 'delivered' y el contador de Entregados sube.
// =============================================================================
describe('entrega de un Pasajero en una Estación de su Tipo (Req 16.33)', () => {
  it("un Pasajero 'square' en la Estación 0 es entregado en la Estación 2", () => {
    // Línea 0-1-2-3-4 (n=5 -> 2 Buses: el 1.º sale de 0, el 2.º de 4).
    // Estación 2 es 'square'. El Pasajero espera en 0 con destino 'square'.
    const map = rowMap(5, ['circle', 'circle', 'square', 'circle', 'triangle']);
    const line = pathLine(0, [0, 1, 2, 3, 4]);
    let state = createGame(1, map, [line]);

    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'square',
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // El 2.º Bus parte de 4 hacia 0; llega a 0 en ~4/BUS_SPEED s, recoge al
    // Pasajero y lo lleva a 2 (otros ~2/BUS_SPEED s). 10 s da margen de sobra.
    const after = run(state, 10);
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.status).toBe('delivered');
    expect(p?.bus).toBeNull();
    expect(after.delivered).toBeGreaterThanOrEqual(1);
  });
});

// =============================================================================
// Transbordo (Req 16.34, 16.35): un Pasajero que debe cambiar de Línea baja en
// la Estación común (vuelve a 'waiting', bus = null) y luego toma la otra Línea.
// =============================================================================
describe('Transbordo en la Estación común entre dos Líneas (Req 16.34, 16.35)', () => {
  it('el Pasajero baja en la Estación de Transbordo y llega por la otra Línea', () => {
    // Mapa en "T": Línea A recorre 0-1-2 (horizontal) y Línea B recorre 2-3-4
    // (continuando). La Estación 4 es 'star' (destino). El Pasajero nace en 0 y
    // debe transbordar en 2 de la Línea A a la Línea B.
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

    const lineA = pathLine(0, [0, 1, 2]); // 1 Bus, sale de 0
    const lineB = pathLine(1, [2, 3, 4]); // 1 Bus, sale de 2
    let state = createGame(1, map, [lineA, lineB]);

    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'star', // destino: Estación 4 (sólo en la Línea B)
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // Observa el estado intermedio: en algún momento el Pasajero baja en la
    // Estación 2 a 'waiting' (Transbordo) con bus = null, antes de ser entregado.
    // El paso de observación se escala con BUS_SPEED: a 100 Cuadritos/s un paso
    // de 0.1 s cruzaría varias Avenidas y saltaría el instante del Transbordo,
    // así que se usa un dt fino (1/(BUS_SPEED*2)) para no perderlo.
    const obsdt = 1 / (BUS_SPEED * 2);
    let sawTransferAtStation2 = false;
    let s = state;
    for (let i = 0; i < 300 * Math.round(0.1 / obsdt); i++) {
      s = step(s, obsdt);
      const p = s.passengers.find((x) => x.id === 999);
      if (p && p.status === 'waiting' && p.at === 2 && p.bus === null) {
        sawTransferAtStation2 = true;
      }
      if (p && p.status === 'delivered') break;
    }

    const p = s.passengers.find((x) => x.id === 999);
    expect(sawTransferAtStation2).toBe(true);
    expect(p?.status).toBe('delivered');
    expect(s.delivered).toBeGreaterThanOrEqual(1);
  });
});

// =============================================================================
// Ciclo recorrido hacia atrás (Req 16.48): en un ciclo de 4 Estaciones con 1
// Bus, un Pasajero cuya "mejor" dirección sería la contraria igualmente llega a
// su destino, porque el único Bus pasa por TODAS las Estaciones del ciclo.
// =============================================================================
describe('ciclo recorrido hacia atrás entrega igual (Req 16.48)', () => {
  it('un Pasajero en un ciclo de 4 Estaciones con 1 Bus es entregado', () => {
    // Ciclo 0-1-2-3-0 (Pesos 1). El Pasajero nace en 1 con destino 'star'
    // (Estación 3). Por distancia, 1->0->3 (2 saltos hacia atrás) y 1->2->3
    // (2 saltos hacia adelante) empatan; el único Bus va +1 (0->1->2->3->0...),
    // de modo que el Pasajero debe viajar "hacia adelante" por el ciclo y, pase
    // lo que pase con la Ruta óptima, el Bus lo lleva a 3 porque pasa por todas.
    const stations: StationData[] = [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 1, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 1, y: 1, type: 'triangle', stage: 1 },
      { id: 3, x: 0, y: 1, type: 'star', stage: 2 },
    ];
    const edges: EdgeData[] = [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
      { u: 2, v: 3 },
      { u: 3, v: 0 },
    ];
    const loaded = loadMap({ stations, edges });
    if (!loaded.ok) throw new Error('mapa inválido: ' + loaded.error.message);
    const map = loaded.map;

    const cycle: Line = {
      id: 0,
      color: LINE_COLORS[0],
      stations: [0, 1, 2, 3],
      closed: true,
    };
    let state = createGame(1, map, [cycle]);

    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 1,
          type: 'star', // destino: Estación 3
          status: 'waiting',
          at: 1,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // El Bus (único) parte de 0 (+1); llega a 1 en 1/BUS_SPEED s, recoge al
    // Pasajero y, al dar la vuelta, cruza por 3 (su destino). 20 s cubre muchas
    // vueltas (período = 4/BUS_SPEED s).
    const after = run(state, 20);
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.status).toBe('delivered');
    expect(after.delivered).toBeGreaterThanOrEqual(1);
  });
});

// =============================================================================
// Descenso_Forzado + borrado de Línea con su plazo (Req 16.25-16.30).
// =============================================================================
describe('Descenso_Forzado al borrar una Línea en tránsito (Req 16.25-16.30)', () => {
  it('el Pasajero a bordo baja en la siguiente Estación (waiting, ω = 0) y el Bus se elimina', () => {
    // Línea 0-1-2-3-4 (n=5 -> 2 Buses). Estación 4 es 'triangle' (destino lejano
    // para que el Pasajero NO sea entregado antes del borrado). El Pasajero nace
    // en 0 con destino 'triangle'; sube al Bus que llega a 0 y, en tránsito, se
    // borra la Línea.
    const map = rowMap(5, ['circle', 'circle', 'square', 'circle', 'triangle']);
    const line = pathLine(0, [0, 1, 2, 3, 4]);
    let state = createGame(1, map, [line]);

    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'triangle', // destino: Estación 4
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // Avanza hasta que el Pasajero 999 esté a bordo. El 2.º Bus llega a la
    // Estación 0 en ~4/BUS_SPEED s. Se usa un dt fino (1/(BUS_SPEED*2)) para no
    // saltar el instante 'onboard': a BUS_SPEED=100 un paso de 0.1 s llevaría al
    // Pasajero a bordo y entregado dentro del mismo paso. Se busca por id en
    // lugar de por índice para que no interfiera ningún Pasajero del `pending`.
    const obsdt = 1 / (BUS_SPEED * 2);
    let s = state;
    for (let i = 0; i < 2000; i++) {
      const p = s.passengers.find((x) => x.id === 999);
      if (p && p.status === 'onboard') break;
      s = step(s, obsdt);
    }
    const onboardP = s.passengers.find((x) => x.id === 999);
    expect(onboardP?.status).toBe('onboard');
    const busId = onboardP?.bus as number;
    expect(busId).not.toBeNull();

    // W = mayor Peso de las Avenidas de la Línea (todas valen 1). El plazo de
    // Req 16.29 es W/BUS_SPEED s: a BUS_SPEED=15 el Bus llega a su Estación de
    // Descenso en a lo sumo 1/15 s ≈ 0.067 s tras el borrado.
    const W = 1;

    // Borra la Línea mientras el Pasajero viaja. Se encola el edit y se avanza
    // un subpaso: el motor aplica el borrado (Línea 0 pasa a retiring), mueve los
    // Buses, aplica Descenso_Forzado y, si ya no quedan Buses de la Línea,
    // `pruneEmptyRetiring` la depura de `retiring` en el MISMO subpaso (Req 16.28).
    // Con BUS_SPEED=15 y W=1, el Bus llega a su Estación de Descenso en <0.1 s,
    // por lo que todo ocurre dentro del primer `step` tras el borrado.
    s = queueEdit(s, { type: 'delete', line: 0 });
    // Avanzamos W/BUS_SPEED + un margen amplio (1 s) para cubrir el plazo.
    // El Descenso_Forzado y la eliminación del Bus ocurren en el primer step.
    const after = run(s, W / BUS_SPEED + MAX_SUBSTEP);

    // (b) El Bus del Pasajero ya no existe.
    expect(after.buses.some((b) => b.id === busId)).toBe(false);
    // (d) NINGÚN Bus de la Línea 0 sobrevive. Con BUS_SPEED=15 el Bus llega a su
    //     Estación de Descenso en <W/BUS_SPEED s, por lo que desaparece dentro del
    //     primer step tras el borrado (el plazo de Req 16.29 siempre se cumple).
    expect(busesOfLine(after, 0)).toHaveLength(0);

    // (a) El Pasajero bajó a esperar (Descenso_Forzado): 'waiting', bus = null,
    //     en una Estación de la Línea (su Estación_de_Descenso). El Descenso_Forzado
    //     REINICIA ω a 0 (Req 16.26). El ω acumulado desde el reinicio es el tiempo
    //     de espera tras la bajada: a lo sumo los `run` completos = W/BUS_SPEED +
    //     MAX_SUBSTEP redondeados a múltiplos de dt=0.1 s. Con dt=0.1 y el redondeo,
    //     el Pasajero puede acumular hasta 2×MAX_SUBSTEP (2 steps completos).
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.status).toBe('waiting');
    expect(p?.bus).toBeNull();
    expect(p?.omega).toBeGreaterThanOrEqual(0);
    expect(p?.omega).toBeLessThanOrEqual(2 * MAX_SUBSTEP + 1e-9);
    expect([0, 1, 2, 3, 4]).toContain(p?.at);

    // (c) Ningún Pasajero quedó 'onboard' apuntando a un Bus inexistente (Req 16.30).
    const liveBusIds = new Set(after.buses.map((b) => b.id));
    for (const q of after.passengers) {
      if (q.status === 'onboard') {
        expect(q.bus).not.toBeNull();
        expect(liveBusIds.has(q.bus as number)).toBe(true);
      }
    }
  });

  it('el contador de Entregados no cambia por un Descenso_Forzado (Req 16.31)', () => {
    const map = rowMap(5, ['circle', 'circle', 'square', 'circle', 'triangle']);
    let state = createGame(1, map, [pathLine(0, [0, 1, 2, 3, 4])]);
    state = {
      ...state,
      passengers: [
        {
          id: 999,
          origin: 0,
          type: 'triangle',
          status: 'waiting',
          at: 0,
          bus: null,
          omega: 0,
          route: null,
        },
      ],
    };

    // dt fino escalado con BUS_SPEED para capturar el instante 'onboard' (ver
    // el test anterior: a 100 Cuadritos/s un paso de 0.1 s lo saltaría).
    const obsdt = 1 / (BUS_SPEED * 2);
    let s = state;
    for (let i = 0; i < 2000; i++) {
      const p = s.passengers.find((x) => x.id === 999);
      if (p && p.status === 'onboard') break;
      s = step(s, obsdt);
    }
    expect(s.passengers.find((x) => x.id === 999)?.status).toBe('onboard');
    const deliveredBefore = s.delivered;

    s = queueEdit(s, { type: 'delete', line: 0 });
    // Avanza suficiente para que el Bus complete el Descenso_Forzado (W/BUS_SPEED s)
    // con holgura amplia: 1 s cubre muchos ciclos completos a BUS_SPEED=15.
    const after = run(s, 1);

    // El Pasajero bajó por Descenso_Forzado (no fue entregado): delivered igual.
    const p = after.passengers.find((x) => x.id === 999);
    expect(p?.status).toBe('waiting');
    expect(after.delivered).toBe(deliveredBefore);
  });
});

// core/lines.extendEnd.test.ts — Fase 1 (feature edicion-partida): el bug
// "borde opuesto" al extender una Línea.
//
// En el Modo_Partida el grafo del mapa es COMPLETO (todo par de Estaciones es
// una Avenida), así que `applyExtend`, al decidir por adyacencia, prefería
// SIEMPRE la cola (tail): extender desde la cabeza terminaba creando la conexión
// en el extremo opuesto. El arreglo añade un campo ADITIVO `end` al edit
// `extend` que fija la Punta por la que crecer (la que el jugador agarró).
//
// Estas pruebas usan un mapa COMPLETO de 3 Estaciones (como el de partida) para
// reproducir el escenario y fijar el contrato:
//   - `extend` con `end: 'head'` crece por la cabeza (no por la cola).
//   - `extend` con `end: 'tail'` crece por la cola.
//   - `extend` SIN `end` conserva el comportamiento previo (adyacencia → cola).

import { describe, expect, it } from 'vitest';
import { editLines, type EditableState } from './lines';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';

// Mapa COMPLETO de 3 Estaciones (0,1,2): el grafo es completo (todo par es una
// Avenida), como el mapa expandido del Modo_Partida. Etapa 1 con 3 Estaciones y
// 3 Tipos distintos (cumple la validación de `loadMap`).
function completeMap(): GameMap {
  const data: MapData = {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 100, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 200, y: 0, type: 'triangle', stage: 1 },
    ],
  };
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  return loaded.map;
}

// Línea 1—2 (head = 1, tail = 2). La Estación 0 es adyacente por Avenida a AMBAS
// Puntas (grafo completo): el caso exacto del bug.
function line12(): Line {
  return { id: 0, color: '#e6194b', stations: [1, 2], closed: false };
}

describe('extend con `end` (Fase 1) — el bug "borde opuesto"', () => {
  it('end: "head" crece por la CABEZA (no por el extremo opuesto)', () => {
    const map = completeMap();
    const state: EditableState = { lines: [line12()], map, retiring: [] };

    const result = editLines(state, { type: 'extend', line: 0, station: 0, end: 'head' });

    expect(result.notice).toBeUndefined();
    const after = result.state.lines.find((l) => l.id === 0);
    // La conexión crece desde la cabeza (1): la nueva Estación 0 va al PRINCIPIO.
    expect(after?.stations).toEqual([0, 1, 2]);
  });

  it('end: "tail" crece por la COLA', () => {
    const map = completeMap();
    const state: EditableState = { lines: [line12()], map, retiring: [] };

    const result = editLines(state, { type: 'extend', line: 0, station: 0, end: 'tail' });

    expect(result.notice).toBeUndefined();
    const after = result.state.lines.find((l) => l.id === 0);
    // La nueva Estación 0 va al FINAL (cola).
    expect(after?.stations).toEqual([1, 2, 0]);
  });

  it('sin `end` conserva el comportamiento previo por adyacencia (prefiere la cola)', () => {
    const map = completeMap();
    const state: EditableState = { lines: [line12()], map, retiring: [] };

    const result = editLines(state, { type: 'extend', line: 0, station: 0 });

    expect(result.notice).toBeUndefined();
    const after = result.state.lines.find((l) => l.id === 0);
    // Grafo completo + sin `end` → gana la cola (comportamiento previo intacto).
    expect(after?.stations).toEqual([1, 2, 0]);
  });

  it('respeta BACKTRACK con el extremo explícito (end: head hacia la penúltima de la cabeza)', () => {
    // Línea 0—1—2 (head = 0). Extender por la cabeza hacia la Estación 1 (la
    // penúltima de la cabeza, seq[1]) sería un rebote A—B—A → BACKTRACK.
    const map = completeMap();
    const line: Line = { id: 0, color: '#e6194b', stations: [0, 1, 2], closed: false };
    const state: EditableState = { lines: [line], map, retiring: [] };

    const result = editLines(state, { type: 'extend', line: 0, station: 1, end: 'head' });

    expect(result.notice?.code).toBe('BACKTRACK');
    expect(result.state.lines).toEqual(state.lines);
  });
});

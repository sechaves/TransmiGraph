// core/lines.maxlines.test.ts — Ejemplos concretos del tope de 10 Líneas.
//
// Verifica que `editLines` rechaza correctamente cuando se alcanza el cupo
// de MAX_LINES (10) y que los mensajes de Aviso contienen "10 líneas".
//
// Tarea 2.3 — Requirements: 4.2–4.5
// Tarea 2.4 — Requirements: 4.6

import { describe, expect, it } from 'vitest';
import { editLines, LINE_COLORS, MAX_LINES, type EditableState } from './lines';
import type { Line } from './expanded';
import { loadMap } from './map';
import testMap from '../data/test-map.json';

// ─── Helpers ────────────────────────────────────────────────────────────────

function loadTestMap() {
  const result = loadMap(testMap);
  if (!result.ok) throw new Error(`Mapa de prueba no cargó: ${result.error.message}`);
  return result.map;
}

// Las aristas del Mapa_Prueba (el grafo NO es completo, solo estas son avenidas).
// Usamos los 10 primeros pares para crear exactamente MAX_LINES líneas de 2 estaciones.
const TEST_AVENUES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [0, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
  [3, 7],
  [5, 7],
  [6, 8],
];

// Construye una línea de 2 estaciones con un par de avenida dado.
function makeLine(id: number, [a, b]: [number, number]): Line {
  return { id, color: LINE_COLORS[id % LINE_COLORS.length], stations: [a, b], closed: false };
}

// ─── Tarea 2.3: Tope de 10 líneas ───────────────────────────────────────────

describe('Tope de 10 Líneas — Requirements: 4.2–4.5', () => {
  it('la 11.ª línea se rechaza con MAX_LINES y el mensaje contiene "10 líneas"', () => {
    const map = loadTestMap();

    // Crear exactamente MAX_LINES (10) líneas, una por avenida del test.
    const lines: Line[] = TEST_AVENUES.map((av, i) => makeLine(i, av));
    expect(lines.length).toBe(MAX_LINES);

    const state: EditableState = { lines, map, retiring: [] };

    // Intentar crear la 11.ª línea (arista [5, 9] que también existe en el mapa).
    const result = editLines(state, { type: 'create', stations: [5, 9] });

    // (1) Se rechazó.
    expect(result.notice).toBeDefined();
    expect(result.notice?.code).toBe('MAX_LINES');

    // (2) El mensaje indica un máximo de 10 líneas.
    expect(result.notice?.message).toContain('10 líneas');

    // (3) El estado no cambió.
    expect(result.state.lines.length).toBe(MAX_LINES);
  });

  it('con una línea en retirada, la 11.ª se rechaza con MAX_LINES_RETIRING y el mensaje contiene "10 líneas"', () => {
    const map = loadTestMap();

    // Crear MAX_LINES líneas (modo partida: buses definido para que delete sea diferido).
    const lines: Line[] = TEST_AVENUES.map((av, i) => makeLine(i, av));
    const stateWithBuses: EditableState = { lines, map, retiring: [], buses: [] };

    // Borrar la primera línea en Modo_Partida → pasa a retiring.
    const afterDelete = editLines(stateWithBuses, { type: 'delete', line: 0 });
    const stateAfterDelete = afterDelete.state;

    // Verificar precondición: 9 activas + 1 en retirada = 10 ocupadas.
    expect(stateAfterDelete.lines.length).toBe(MAX_LINES - 1);
    expect((stateAfterDelete.retiring ?? []).length).toBe(1);
    const occupied = stateAfterDelete.lines.length + (stateAfterDelete.retiring ?? []).length;
    expect(occupied).toBe(MAX_LINES);

    // Intentar crear otra línea → cupo lleno (activas + retiring = 10).
    const result = editLines(stateAfterDelete, { type: 'create', stations: [5, 9] });

    // (1) Se rechazó con el código correcto para líneas en retirada.
    expect(result.notice).toBeDefined();
    expect(result.notice?.code).toBe('MAX_LINES_RETIRING');

    // (2) El mensaje indica un máximo de 10 líneas.
    expect(result.notice?.message).toContain('10 líneas');

    // (3) El estado no cambió.
    expect(result.state.lines.length).toBe(MAX_LINES - 1);
  });
});

// ─── Tarea 2.4: 10 colores distintos para los ids 0-9 ───────────────────────

describe('Colores de las 10 Líneas posibles — Requirements: 4.6', () => {
  it('colorForId(0) a colorForId(9) producen 10 valores distintos', () => {
    // Las 10 Líneas posibles usan ids 0 a 9; cada una debe tener un color
    // distinto derivado de su id: LINE_COLORS[id % LINE_COLORS.length].
    const colors = Array.from({ length: MAX_LINES }, (_, id) => LINE_COLORS[id % LINE_COLORS.length]);

    // 10 colores generados (uno por cada línea posible).
    expect(colors.length).toBe(10);

    // Todos distintos: ningún color se repite entre las 10 líneas.
    const unique = new Set(colors);
    expect(unique.size).toBe(10);
  });
});

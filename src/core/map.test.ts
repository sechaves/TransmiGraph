// map.test.ts — Pruebas de ejemplo de loadMap (modelo de grafo COMPLETO).
//
// Códigos de error vigentes: BAD_STRUCTURE, DUPLICATE_ID, STAGE1_COUNT,
// STAGE1_TYPES, COINCIDENT_STATIONS. Ya no existen MISSING_STATION,
// WEIGHT_TOO_SMALL por avenida ni DISCONNECTED_STAGE (el grafo completo siempre
// es conexo y no hay avenidas que validar).

import { describe, expect, it } from 'vitest';
import { loadMap, type MapData } from './map';
import testMap from '../data/test-map.json';

// Mapa base válido: 3 estaciones en la Etapa 1 con 2 tipos distintos y
// separadas lo suficiente. Cada caso clona esta base y rompe solo su error.
function baseValidMap(): MapData {
  return {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 5, y: 9, type: 'circle', stage: 1 },
    ],
  };
}

it('el mapa base de referencia es válido', () => {
  const result = loadMap(baseValidMap());
  expect(result.ok).toBe(true);
});

it('acepta el campo "edges" por retrocompatibilidad pero lo ignora', () => {
  const m = { ...baseValidMap(), edges: [{ u: 0, v: 1 }] };
  expect(loadMap(m).ok).toBe(true);
});

describe('BAD_STRUCTURE (forma del MapData)', () => {
  it('falta el campo "stations"', () => {
    const result = loadMap({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/stations/);
  });

  it('un "type" inválido', () => {
    const m = baseValidMap();
    (m.stations[0] as { type: string }).type = 'hexagon';
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
  });

  it('un "stage" no entero', () => {
    const m = baseValidMap();
    (m.stations[0] as { stage: number }).stage = 1.5;
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
  });

  it('un "stage" menor que 1', () => {
    const m = baseValidMap();
    (m.stations[0] as { stage: number }).stage = 0;
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
  });

  it('"edges" presente pero no es un arreglo', () => {
    const m = { ...baseValidMap(), edges: 'no' };
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
  });
});

describe('DUPLICATE_ID', () => {
  it('dos estaciones con el mismo id', () => {
    const m = baseValidMap();
    m.stations[1].id = 0;
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DUPLICATE_ID');
    expect(result.error.message).toMatch(/0/);
  });
});

describe('STAGE1_COUNT', () => {
  it('la etapa 1 tiene 2 estaciones', () => {
    const m: MapData = { stations: baseValidMap().stations.slice(0, 2) };
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_COUNT');
  });

  it('la etapa 1 tiene 4 estaciones', () => {
    const m = baseValidMap();
    m.stations.push({ id: 3, x: 20, y: 20, type: 'triangle', stage: 1 });
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_COUNT');
  });
});

describe('STAGE1_TYPES', () => {
  it('las 3 estaciones de la etapa 1 son del mismo tipo', () => {
    const m = baseValidMap();
    for (const s of m.stations) s.type = 'circle';
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_TYPES');
  });
});

describe('COINCIDENT_STATIONS', () => {
  it('dos estaciones tan cercanas que su distancia redondeada es 0', () => {
    const m = baseValidMap();
    m.stations[1].x = 0;
    m.stations[1].y = 0; // coincide con la estación 0
    const result = loadMap(m);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('COINCIDENT_STATIONS');
  });
});

describe('caso positivo', () => {
  it('test-map.json supera la validación', () => {
    const result = loadMap(testMap);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.map.stageCount).toBeGreaterThanOrEqual(2);
  });
});
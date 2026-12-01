// core/map.test.ts — Pruebas de ejemplo de la validación de `loadMap` (Task 2.3).
//
// Una prueba de ejemplo por cada código de error, verificando:
//   - result.ok === false,
//   - el error.code correcto,
//   - error.message es un texto en español no vacío que menciona el dato relevante.
//
// Cada mapa inválido aísla SU error (es válido en todo lo demás) respetando el
// orden de validación de map.ts:
//   estructura → ids únicos → aristas → pesos → etapa1 count → etapa1 tipos → conexidad.
//
// _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 6.2_

import { describe, expect, it } from 'vitest';
import { loadMap, type MapData } from './map';
import testMap from '../data/test-map.json';

// Un mapa base válido y mínimo: 3 estaciones en la Etapa 1 con 2 tipos
// distintos, un G[V_1] conexo (triángulo) y pesos >= 1. Cada caso clona esta
// base y rompe solo lo necesario para disparar su error.
function baseValidMap(): MapData {
  return {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 5, y: 9, type: 'circle', stage: 1 },
    ],
    edges: [
      { u: 0, v: 1 },
      { u: 1, v: 2 },
      { u: 0, v: 2 },
    ],
  };
}

// Sanity: la base debe ser válida, si no los casos negativos no aislarían bien.
it('el mapa base de referencia es válido', () => {
  const result = loadMap(baseValidMap());
  expect(result.ok).toBe(true);
});

describe('BAD_STRUCTURE (Req 6.2)', () => {
  it('falta el campo "stations"', () => {
    const result = loadMap({ edges: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/stations/);
    expect(result.error.message.trim().length).toBeGreaterThan(0);
  });

  it('falta el campo "edges"', () => {
    const result = loadMap({ stations: [] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/edges/);
    expect(result.error.message.trim().length).toBeGreaterThan(0);
  });

  it('un "type" inválido', () => {
    const map = baseValidMap() as unknown as { stations: Array<Record<string, unknown>> };
    map.stations[0].type = 'hexagon';
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/type/);
  });

  it('un "stage" no entero', () => {
    const map = baseValidMap() as unknown as { stations: Array<Record<string, unknown>> };
    map.stations[0].stage = 1.5;
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/stage/);
  });

  it('un "stage" menor que 1', () => {
    const map = baseValidMap() as unknown as { stations: Array<Record<string, unknown>> };
    map.stations[0].stage = 0;
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/stage/);
  });

  it('una estación que no es un objeto', () => {
    const map = baseValidMap() as unknown as { stations: unknown[] };
    map.stations[0] = 42;
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('BAD_STRUCTURE');
    expect(result.error.message).toMatch(/estación|objeto/i);
  });
});

describe('DUPLICATE_ID (Req 5.3)', () => {
  it('dos estaciones con el mismo id', () => {
    const map = baseValidMap();
    map.stations[1].id = 0; // id 0 repetido
    // Reajusta las aristas para que sigan referenciando ids existentes.
    map.edges = [
      { u: 0, v: 2 },
      { u: 0, v: 2 },
    ];
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DUPLICATE_ID');
    expect(result.error.message).toMatch(/\b0\b/); // menciona el id repetido
  });
});

describe('MISSING_STATION (Req 5.4)', () => {
  it('una arista referencia un id inexistente', () => {
    const map = baseValidMap();
    map.edges.push({ u: 2, v: 99 }); // 99 no existe
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('MISSING_STATION');
    expect(result.error.message).toMatch(/99/); // menciona el id inexistente
    expect(result.error.message).toMatch(/2/); // menciona la arista
  });
});

describe('WEIGHT_TOO_SMALL (Req 5.5)', () => {
  it('dos estaciones tan cercanas que round(dist) < 1', () => {
    const map = baseValidMap();
    // Las estaciones 0 y 1 a distancia 0.3 → round = 0 < 1.
    map.stations[1].x = 0;
    map.stations[1].y = 0.3;
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('WEIGHT_TOO_SMALL');
    expect(result.error.message).toMatch(/0, 1|\(0/); // menciona la avenida
  });
});

describe('DISCONNECTED_STAGE (Req 5.6)', () => {
  it('algún G[V_k] no es conexo', () => {
    // Etapa 1 válida (3 estaciones, 2 tipos, conexa). En la Etapa 2 se añade
    // una estación aislada: G[V_2] deja de ser conexo.
    const map: MapData = {
      stations: [
        { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
        { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
        { id: 2, x: 5, y: 9, type: 'circle', stage: 1 },
        { id: 3, x: 100, y: 100, type: 'square', stage: 2 }, // aislada
      ],
      edges: [
        { u: 0, v: 1 },
        { u: 1, v: 2 },
        { u: 0, v: 2 },
      ],
    };
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('DISCONNECTED_STAGE');
    expect(result.error.message).toMatch(/Etapa 2/); // menciona la Etapa k
  });
});

describe('STAGE1_TYPES (Req 5.7)', () => {
  it('las 3 estaciones de la Etapa 1 son del mismo tipo', () => {
    const map = baseValidMap();
    map.stations[0].type = 'circle';
    map.stations[1].type = 'circle';
    map.stations[2].type = 'circle';
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_TYPES');
    expect(result.error.message).toMatch(/Etapa 1|tipos/i);
  });
});

describe('STAGE1_COUNT (Req 5.8)', () => {
  it('la Etapa 1 tiene 2 estaciones', () => {
    const map: MapData = {
      stations: [
        { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
        { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      ],
      edges: [{ u: 0, v: 1 }],
    };
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_COUNT');
    expect(result.error.message).toMatch(/Etapa 1/);
    expect(result.error.message).toMatch(/2/); // menciona la cantidad encontrada
  });

  it('la Etapa 1 tiene 4 estaciones', () => {
    const map: MapData = {
      stations: [
        { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
        { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
        { id: 2, x: 5, y: 9, type: 'circle', stage: 1 },
        { id: 3, x: 15, y: 9, type: 'square', stage: 1 },
      ],
      edges: [
        { u: 0, v: 1 },
        { u: 1, v: 2 },
        { u: 0, v: 2 },
        { u: 2, v: 3 },
      ],
    };
    const result = loadMap(map);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('STAGE1_COUNT');
    expect(result.error.message).toMatch(/Etapa 1/);
    expect(result.error.message).toMatch(/4/); // menciona la cantidad encontrada
  });
});

describe('caso positivo', () => {
  it('loadMap(test-map.json) devuelve ok: true', () => {
    const result = loadMap(testMap);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.map.stageCount).toBe(4);
  });
});

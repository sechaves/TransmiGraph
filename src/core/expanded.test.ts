// core/expanded.test.ts — Pruebas de ejemplo del grafo expandido H (Task 5.2).
//
// Mapas pequeños escritos a mano (válidos para `loadMap`: exactamente 3
// Estaciones en la Etapa 1, ≥ 2 Tipos en V₁ y cada G[V_k] conexo) con Pesos
// elegidos para que `round(dist euclídea)` dé enteros exactos. Se comprueba:
//
//   - Transbordo OBLIGATORIO: origen en una Línea, único destino del Tipo en
//     otra Línea; la Ruta debe pasar por la Estación común (Req 9.3).
//   - Transbordo de COSTO 0: d_H real == suma de Pesos de las Avenidas
//     recorridas; el cambio de Línea no añade Peso (Req 9.3).
//   - Origen SIN Líneas → ∞, y un Tipo sin Estaciones en ninguna Línea → ∞
//     (Req 9.6).
//   - Línea en CICLO: la arista de cierre última-primera existe, el lado corto
//     del ciclo gana al largo (Req 9.4, verificada vía d_H).
//   - (directo sobre buildExpanded) arista de transbordo de Peso 0 (Req 9.3).
//
// No contiene las pruebas de propiedad con fast-check (eso es la Task 5.3).
//
// _Requirements: 9.3, 9.6_

import { describe, expect, it } from 'vitest';
import { buildExpanded, playerDistToType, type Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';

// Carga un MapData y devuelve el GameMap, lanzando si la validación falla.
// Mantiene las pruebas honestas: usamos mapas realmente válidos, no mocks.
function load(data: MapData): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`Mapa de prueba inválido: ${result.error.code} — ${result.error.message}`);
  }
  return result.map;
}

// ---------------------------------------------------------------------------
// Mapa 1: tres Estaciones en «L» para el transbordo obligatorio y de costo 0.
//
//   1 (0,0) circle   —3—   2 (3,0) square
//                            |
//                            4   (Avenida 2-3, vertical)
//                            |
//                          3 (3,4) triangle
//
// Pesos: w(1,2) = round(3) = 3 ; w(2,3) = round(4) = 4.
// Las tres son Etapa 1 (3 Estaciones, 3 Tipos distintos), G[V₁] conexo.
// ---------------------------------------------------------------------------
const lMap: MapData = {
  stations: [
    { id: 1, x: 0, y: 0, type: 'circle', stage: 1 },
    { id: 2, x: 3, y: 0, type: 'square', stage: 1 },
    { id: 3, x: 3, y: 4, type: 'triangle', stage: 1 },
  ],
  edges: [
    { u: 1, v: 2 },
    { u: 2, v: 3 },
  ],
};

describe('playerDistToType: transbordo obligatorio (Req 9.3)', () => {
  const map = load(lMap);
  // Línea A recorre 1-2; Línea B recorre 2-3. El único destino 'triangle'
  // (Estación 3) está solo en la Línea B, y el origen (Estación 1) solo en la
  // Línea A. Llegar exige transbordar en la Estación 2, común a ambas Líneas.
  const lines: Line[] = [
    { id: 0, color: 'rojo', stations: [1, 2], closed: false },
    { id: 1, color: 'azul', stations: [2, 3], closed: false },
  ];

  it('d_H(1, triangle) = w(1,2) + 0 + w(2,3) = 3 + 4 = 7', () => {
    expect(playerDistToType(lines, map, 1, 'triangle')).toBe(7);
  });

  it('el peso del mapa confirma los sumandos usados a mano (3 y 4)', () => {
    const w12 = map.adjacency.get(1)!.find((e) => e.to === 2)!.w;
    const w23 = map.adjacency.get(2)!.find((e) => e.to === 3)!.w;
    expect(w12).toBe(3);
    expect(w23).toBe(4);
    expect(w12 + w23).toBe(7); // == d_H, el transbordo no suma nada.
  });
});

describe('playerDistToType: el transbordo cuesta 0 (Req 9.3)', () => {
  const map = load(lMap);

  it('d_H con dos Líneas (un transbordo) == d_H con una sola Línea directa', () => {
    // Con una sola Línea que recorre 1-2-3 no hay transbordo: d_H = 3 + 4 = 7.
    const oneLine: Line[] = [{ id: 0, color: 'rojo', stations: [1, 2, 3], closed: false }];
    const dDirect = playerDistToType(oneLine, map, 1, 'triangle');

    // Con dos Líneas que se cruzan en la Estación 2 hay un transbordo. Si el
    // transbordo tuviera algún costo, esta distancia sería mayor que dDirect.
    const twoLines: Line[] = [
      { id: 0, color: 'rojo', stations: [1, 2], closed: false },
      { id: 1, color: 'azul', stations: [2, 3], closed: false },
    ];
    const dTransfer = playerDistToType(twoLines, map, 1, 'triangle');

    expect(dDirect).toBe(7);
    expect(dTransfer).toBe(7);
    expect(dTransfer).toBe(dDirect); // el cambio de Línea no añadió Peso.
  });
});

describe('buildExpanded: arista de transbordo de Peso 0 (Req 9.3)', () => {
  const map = load(lMap);
  const lines: Line[] = [
    { id: 0, color: 'rojo', stations: [1, 2], closed: false },
    { id: 1, color: 'azul', stations: [2, 3], closed: false },
  ];

  it('existe (2,0)-(2,1) con Peso 0 entre las dos Líneas que comparten la Estación 2', () => {
    const graph = buildExpanded(lines, map);
    const neighbors = graph.neighbors({ station: 2, line: 0 });
    const transferEdge = neighbors.find((e) => e.to.station === 2 && e.to.line === 1);
    expect(transferEdge).toBeDefined();
    expect(transferEdge!.w).toBe(0);
  });

  it('la arista de transbordo es no dirigida: también aparece (2,1)-(2,0)', () => {
    const graph = buildExpanded(lines, map);
    const back = graph.neighbors({ station: 2, line: 1 }).find(
      (e) => e.to.station === 2 && e.to.line === 0,
    );
    expect(back).toBeDefined();
    expect(back!.w).toBe(0);
  });
});

describe('playerDistToType: origen sin Líneas y Tipo inalcanzable → ∞ (Req 9.6)', () => {
  const map = load(lMap);
  // Solo la Línea A pasa por las Estaciones 1 y 2. La Estación 3 no está en
  // ninguna Línea, de modo que:
  //   - usar 3 como origen debe dar ∞ (origen fuera de toda Línea, Req 9.6);
  //   - buscar el Tipo 'triangle' (solo en la Estación 3) debe dar ∞, porque
  //     ningún nodo de ese Tipo existe en H.
  const lines: Line[] = [{ id: 0, color: 'rojo', stations: [1, 2], closed: false }];

  it('origen en una Estación que no pertenece a ninguna Línea → Infinity', () => {
    expect(playerDistToType(lines, map, 3, 'square')).toBe(Infinity);
  });

  it('Tipo cuyas Estaciones no están en ninguna Línea → Infinity', () => {
    // La Estación 1 sí está en la Línea A, pero 'triangle' solo lo tiene la
    // Estación 3, ausente de H: no hay destino alcanzable.
    expect(playerDistToType(lines, map, 1, 'triangle')).toBe(Infinity);
  });

  it('sin Líneas en absoluto, cualquier consulta es Infinity', () => {
    expect(playerDistToType([], map, 1, 'square')).toBe(Infinity);
  });
});

// ---------------------------------------------------------------------------
// Mapa 2: cuadrado de 4 Estaciones para la Línea en ciclo.
//
//   1 (0,0) circle  —3—  2 (3,0) square
//        |                      |
//        3 (Avenida 1-4)        3 (Avenida 2-3)
//        |                      |
//   4 (0,3) star    —3—  3 (3,3) triangle
//
// Lados del cuadrado (todos Peso 3):
//   w(1,2) = 3, w(2,3) = 3, w(3,4) = 3, w(4,1) = 3.
// Etapa 1 = {1, 2, 4} (3 Estaciones, Tipos circle/square/star), G[V₁] conexo
// por las Avenidas 1-2 y 1-4. La Estación 3 es Etapa 2; G[V₂] (todo el
// cuadrado) es conexo.
// ---------------------------------------------------------------------------
const squareMap: MapData = {
  stations: [
    { id: 1, x: 0, y: 0, type: 'circle', stage: 1 },
    { id: 2, x: 3, y: 0, type: 'square', stage: 1 },
    { id: 4, x: 0, y: 3, type: 'star', stage: 1 },
    { id: 3, x: 3, y: 3, type: 'triangle', stage: 2 },
  ],
  edges: [
    { u: 1, v: 2 },
    { u: 2, v: 3 },
    { u: 3, v: 4 },
    { u: 4, v: 1 },
  ],
};

describe('playerDistToType / buildExpanded: Línea en ciclo (Req 9.4 vía d_H)', () => {
  const map = load(squareMap);
  // Una sola Línea en ciclo que recorre 1 → 2 → 3 → 4 y cierra 4 → 1.
  // Orden de la secuencia: [1, 2, 3, 4], closed: true.
  // Aristas de viaje consecutivas: 1-2, 2-3, 3-4 (Peso 3 cada una).
  // Arista de cierre: 4-1 (Peso 3). Sin ella, llegar de 1 a 4 costaría recorrer
  // 1-2-3-4 = 9; con ella, el lado corto 1-4 = 3.
  const cycle: Line[] = [{ id: 0, color: 'verde', stations: [1, 2, 3, 4], closed: true }];

  it('d_H(1, star) = 3 por el cierre del ciclo (1→4), no 9 por el lado largo', () => {
    // 'star' solo lo tiene la Estación 4. El camino corto usa la arista de
    // cierre 1-4 (Peso 3); el largo 1-2-3-4 costaría 9.
    expect(playerDistToType(cycle, map, 1, 'star')).toBe(3);
  });

  it('la arista de cierre última-primera (4,0)-(1,0) existe con el Peso de la Avenida 4-1', () => {
    const graph = buildExpanded(cycle, map);
    const closing = graph.neighbors({ station: 4, line: 0 }).find(
      (e) => e.to.station === 1 && e.to.line === 0,
    );
    expect(closing).toBeDefined();
    expect(closing!.w).toBe(3); // == w(4,1) del mapa.
    expect(closing!.w).toBe(map.adjacency.get(4)!.find((e) => e.to === 1)!.w);
  });

  it('una Línea NO cerrada con la misma secuencia no tiene la arista de cierre: d_H crece a 9', () => {
    // Misma secuencia pero closed:false: para llegar de 1 a 4 hay que recorrer
    // todo el camino 1-2-3-4 = 3+3+3 = 9, porque falta la arista 4-1.
    const open: Line[] = [{ id: 0, color: 'verde', stations: [1, 2, 3, 4], closed: false }];
    expect(playerDistToType(open, map, 1, 'star')).toBe(9);
  });
});

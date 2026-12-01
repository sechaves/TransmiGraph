// core/evaluate.test.ts — Pruebas de ejemplo de la evaluación y las Estrellas
// (Task 6.2).
//
// Mapas y Líneas escritos a mano (válidos para `loadMap`: exactamente 3
// Estaciones en la Etapa 1, ≥ 2 Tipos en V₁ y cada G[V_k] conexo) con Pesos
// elegidos para que `round(dist euclídea)` dé enteros exactos. Se comprueba:
//
//   - Fronteras de Umbral CON IGUALDAD (Req 10.7): escenarios donde r cae
//     EXACTAMENTE en 1.10, 1.25 y 1.50 dan 3★, 2★ y 1★ (la igualdad cuenta a
//     favor del Umbral cumplido), y justo por encima del Umbral baja un nivel.
//   - d_H = ∞ ⇒ 0★ (Req 10.8): un Pasajero cuyo origen no está en ninguna
//     Línea hace S_H = ∞, r = ∞ y 0★, mientras S* sigue siendo finito.
//   - P vacío (Req 10.9): S*=0, S_H=0, r=1 y 3★ sin dividir.
//   - Estrés con 4 000 Pasajeros (Req 10.12 vía memoización): `evaluate`
//     termina y devuelve un resultado coherente.
//   - `optimalPaths`: longitud = |P|, y para un Pasajero el camino empieza en su
//     origin, termina en una Estación de su Tipo y su `dist` es la suma de Pesos.
//
// No contiene las pruebas de propiedad con fast-check (Tasks 6.3/6.4).
//
// _Requirements: 10.7, 10.8_

import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS, evaluate } from './evaluate';
import { type Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { type Passenger } from './passengers';

// Carga un MapData y devuelve el GameMap, lanzando si la validación falla.
// Mantiene las pruebas honestas: usamos mapas realmente válidos, no mocks.
function load(data: MapData): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`Mapa de prueba inválido: ${result.error.code} — ${result.error.message}`);
  }
  return result.map;
}

// Construye un Pasajero a mano. `evaluate` recibe P directamente, así que no
// hace falta generarlos: basta (id, origin, type). `appearsAt` no interviene
// en la evaluación (Req 10), se fija a 0.
function passenger(id: number, origin: number, type: Passenger['type']): Passenger {
  return { id, origin, type, appearsAt: 0 };
}

// ---------------------------------------------------------------------------
// Mapa de RAZÓN axial en «U»: para fijar r = d_H / d*_k EXACTAMENTE (con un
// único Pasajero, S* = d*_k y S_H = d_H, así que r = d_H / d*_k) hacemos que
// tanto el óptimo como el rodeo sean caminos AXIALES (cada Peso = diferencia de
// coordenadas, entero exacto, sin ternas pitagóricas ni redondeos ambiguos).
//
//   1 = (0, 0)      circle    origen
//   3 = (a, 0)      triangle  destino            Avenida 1-3 (Peso a) = óptimo
//   2 = (0, g)      square    esquina del rodeo  Avenidas 1-2 (Peso g) y
//   4 = (a, g)      star      esquina del rodeo  2-4 (Peso a) y 4-3 (Peso g)
//
//   rodeo 1→2→4→3 = g + a + g = a + 2g   (todas axiales, enteras)
//   r = (a + 2g) / a
//
// Elegimos (a, g) enteros para hitear cada Umbral EXACTO:
//   r = 1.10 = 11/10 ⇒ (a+2g)/a = 11/10 ⇒ 2g/a = 1/10 ⇒ a=20, g=1  → r = 22/20 = 1.10 ✓
//   r = 1.25 = 5/4   ⇒ 2g/a = 1/4  ⇒ a=8,  g=1  → r = 10/8  = 1.25 ✓
//   r = 1.50 = 3/2   ⇒ 2g/a = 1/2  ⇒ a=4,  g=1  → r = 6/4   = 1.50 ✓
// ---------------------------------------------------------------------------

// Construye el mapa en U. `loadMap` exige EXACTAMENTE 3 Estaciones en la
// Etapa 1, así que la esquina lejana (id 4) es Etapa 2 y evaluamos en k = 2
// (EVAL_K) para que todo G[V_k] = {1,2,3,4} sea visible.
//
// Etapa 1 = {1,2,3} (circle/square/triangle ⇒ ≥ 2 Tipos) y G[V₁] conexo por la
// Avenida directa 1-3 y 1-2. Etapa 2 añade 4 y las Avenidas 2-4 y 4-3; G[V₂]
// (toda la «U») es conexo.
const EVAL_K = 2;

function ratioMap(a: number, g: number): MapData {
  return {
    stations: [
      { id: 1, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 2, x: 0, y: g, type: 'square', stage: 1 },
      { id: 3, x: a, y: 0, type: 'triangle', stage: 1 },
      { id: 4, x: a, y: g, type: 'star', stage: 2 },
    ],
    edges: [
      { u: 1, v: 3 }, // óptimo, Peso a
      { u: 1, v: 2 }, // rodeo, Peso g
      { u: 2, v: 4 }, // rodeo, Peso a
      { u: 4, v: 3 }, // rodeo, Peso g
    ],
  };
}

// La Línea del jugador recorre el rodeo 1→2→4→3 (nunca la Avenida directa 1-3).
const ratioLine = (): Line[] => [
  { id: 0, color: 'rojo', stations: [1, 2, 4, 3], closed: false },
];

describe('Fronteras de Umbral con igualdad: la igualdad cuenta a favor (Req 10.7)', () => {
  const P: Passenger[] = [passenger(100, 1, 'triangle')];

  it('r = 1.10 EXACTO ⇒ 3★ (igualdad con el Umbral de 3★)', () => {
    const map = load(ratioMap(20, 1)); // a=20, g=1 ⇒ d*=20, d_H=22, r=1.10
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sStar).toBe(20);
    expect(res.sH).toBe(22);
    expect(res.r).toBeCloseTo(1.1, 10);
    expect(res.r).toBe(DEFAULT_THRESHOLDS.three); // igualdad exacta 22/20 = 1.1
    expect(res.stars).toBe(3);
  });

  it('r = 1.25 EXACTO ⇒ 2★ (igualdad con el Umbral de 2★)', () => {
    const map = load(ratioMap(8, 1)); // a=8, g=1 ⇒ d*=8, d_H=10, r=1.25
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sStar).toBe(8);
    expect(res.sH).toBe(10);
    expect(res.r).toBe(1.25);
    expect(res.r).toBe(DEFAULT_THRESHOLDS.two);
    expect(res.stars).toBe(2);
  });

  it('r = 1.50 EXACTO ⇒ 1★ (igualdad con el Umbral de 1★)', () => {
    const map = load(ratioMap(4, 1)); // a=4, g=1 ⇒ d*=4, d_H=6, r=1.50
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sStar).toBe(4);
    expect(res.sH).toBe(6);
    expect(res.r).toBe(1.5);
    expect(res.r).toBe(DEFAULT_THRESHOLDS.one);
    expect(res.stars).toBe(1);
  });
});

describe('Justo por encima del Umbral baja un nivel (Req 10.7)', () => {
  const P: Passenger[] = [passenger(100, 1, 'triangle')];

  it('r levemente > 1.10 ⇒ 2★ (a=20, g=2 ⇒ d_H=24, r=1.20)', () => {
    const map = load(ratioMap(20, 2)); // d*=20, d_H=20+4=24, r=1.20 > 1.10
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sStar).toBe(20);
    expect(res.sH).toBe(24);
    expect(res.r).toBe(1.2);
    expect(res.r).toBeGreaterThan(DEFAULT_THRESHOLDS.three);
    expect(res.stars).toBe(2);
  });

  it('r levemente > 1.25 ⇒ 1★ (a=20, g=3 ⇒ d_H=26, r=1.30)', () => {
    const map = load(ratioMap(20, 3)); // d*=20, d_H=26, r=1.30 > 1.25
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sH).toBe(26);
    expect(res.r).toBe(1.3);
    expect(res.r).toBeGreaterThan(DEFAULT_THRESHOLDS.two);
    expect(res.stars).toBe(1);
  });

  it('r levemente > 1.50 ⇒ 0★ (a=20, g=6 ⇒ d_H=32, r=1.60)', () => {
    const map = load(ratioMap(20, 6)); // d*=20, d_H=32, r=1.60 > 1.50
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.sH).toBe(32);
    expect(res.r).toBe(1.6);
    expect(res.r).toBeGreaterThan(DEFAULT_THRESHOLDS.one);
    expect(res.stars).toBe(0);
  });
});

describe('d_H = ∞ ⇒ 0★, con S* finito (Req 10.8)', () => {
  // La Línea del jugador recorre SOLO 1-3 (óptima para el Pasajero A). El
  // Pasajero B tiene origen en la Estación 2, que NO está en ninguna Línea:
  // d_H(2, ·) = ∞, de modo que S_H = ∞, r = ∞ y 0★. S* es finito porque en
  // G[V_k] ambos orígenes alcanzan una Estación 'triangle'.
  const map = load(ratioMap(20, 1));
  const lineOnDirect: Line[] = [{ id: 0, color: 'rojo', stations: [1, 3], closed: false }];

  it('un Pasajero con origen fuera de toda Línea hace S_H=∞, r=∞ y 0★', () => {
    const P: Passenger[] = [
      passenger(1, 1, 'triangle'), // alcanzable por la Línea 1-3
      passenger(2, 2, 'triangle'), // origen 2 NO está en ninguna Línea ⇒ d_H=∞
    ];
    const res = evaluate(P, map, EVAL_K, lineOnDirect);

    expect(res.sH).toBe(Infinity);
    expect(res.r).toBe(Infinity);
    expect(res.stars).toBe(0);

    // S* debe ser finito: ambos orígenes alcanzan una 'triangle' en G[V_k].
    expect(Number.isFinite(res.sStar)).toBe(true);
    expect(res.sStar).toBeGreaterThan(0);
  });
});

describe('P vacío (Req 10.9)', () => {
  const map = load(ratioMap(20, 1));

  it('evaluate([], …) ⇒ sStar=0, sH=0, r=1, 3★ sin dividir', () => {
    const res = evaluate([], map, EVAL_K, ratioLine());
    expect(res.sStar).toBe(0);
    expect(res.sH).toBe(0);
    expect(res.r).toBe(1);
    expect(res.stars).toBe(3);
    expect(res.optimalPaths).toEqual([]);
  });
});

describe('optimalPaths: forma del Camino_Óptimo (Req 10.1)', () => {
  const map = load(ratioMap(20, 1));
  const P: Passenger[] = [passenger(100, 1, 'triangle')];

  it('hay un Camino_Óptimo por Pasajero (longitud = |P|)', () => {
    const res = evaluate(P, map, EVAL_K, ratioLine());
    expect(res.optimalPaths).toHaveLength(P.length);
    expect(res.optimalPaths[0].passengerId).toBe(100);
  });

  it('el camino empieza en el origin y termina en una Estación del Tipo buscado', () => {
    const res = evaluate(P, map, EVAL_K, ratioLine());
    const op = res.optimalPaths[0];

    expect(op.path.length).toBeGreaterThan(0);
    expect(op.path[0]).toBe(1); // empieza en el origin

    const last = op.path[op.path.length - 1];
    expect(map.stations.get(last)!.type).toBe('triangle'); // termina en el Tipo
  });

  it('dist == suma de los Pesos de las Avenidas del camino (= d*_k)', () => {
    const res = evaluate(P, map, EVAL_K, ratioLine());
    const op = res.optimalPaths[0];

    // Suma de Pesos a lo largo del camino consultando la adyacencia del mapa.
    let sum = 0;
    for (let i = 0; i + 1 < op.path.length; i++) {
      const u = op.path[i];
      const v = op.path[i + 1];
      const edge = map.adjacency.get(u)!.find((e) => e.to === v);
      expect(edge).toBeDefined();
      sum += edge!.w;
    }
    expect(sum).toBe(op.dist);
    expect(op.dist).toBe(res.sStar); // único Pasajero ⇒ dist = S*
    expect(op.dist).toBe(20); // la Avenida directa 1-3 de Peso 20
  });
});

describe('Estrés: 4 000 Pasajeros (Req 10.12, memoización)', () => {
  // Mapa en U con origen 1 → 'triangle' en 3. Se repiten orígenes/tipos entre
  // un conjunto pequeño de (origin, type) para que la memoización por par
  // (origin, type) haga el cálculo viable con 4 000 Pasajeros. La Línea recorre
  // el rodeo, así que todos son alcanzables (d_H finito).
  const map = load(ratioMap(20, 1));

  it(
    'evaluate termina y devuelve un resultado coherente con 4 000 Pasajeros',
    () => {
      const N = 4000;
      const P: Passenger[] = [];
      // Pocos orígenes/tipos distintos repetidos: 1→triangle, 2→triangle,
      // 4→triangle (todos en la Línea del rodeo). La memoización resuelve cada
      // par una sola vez.
      const origins = [1, 2, 4] as const;
      for (let i = 0; i < N; i++) {
        P.push(passenger(i, origins[i % origins.length], 'triangle'));
      }

      const res = evaluate(P, map, EVAL_K, ratioLine());

      expect(res.optimalPaths).toHaveLength(N);
      expect(Number.isFinite(res.sStar)).toBe(true);
      expect(res.sStar).toBeGreaterThan(0);
      expect(Number.isFinite(res.sH)).toBe(true);
      expect(res.r).toBeGreaterThanOrEqual(1); // teorema: d_H ≥ d*_k
      expect([0, 1, 2, 3]).toContain(res.stars);
    },
    30000,
  );
});

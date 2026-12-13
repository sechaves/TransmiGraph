// core/evaluate.reference.test.ts — Pruebas de ejemplo del MODO REFERENCIA de
// `evaluate` con valores EXACTOS (Task 2.8).
//
// **Feature: optimo-referencia** — cobertura de ejemplos y casos borde:
//   - S_ref, S_H, r y Estrellas con valores calculados a mano.
//   - Caso r < 1: el jugador conecta MEJOR que la referencia ⇒ 3★.
//   - Fronteras de los Umbrales de referencia { three: 1.5, two: 2.5, one: 4.0 }
//     con igualdad (la igualdad cuenta a favor del Umbral cumplido).
//   - P vacío en modo referencia ⇒ sStar = 0, sH = 0, r = 1, 3★, usedReference.
//   - usedReference true/false según se pase o no `reference`.
//
// _Requirements: 1.2, 1.5, 2.2_
//
// MAPA EN «U» SOBRE GRAFO COMPLETO (mismo truco que evaluate.test.ts)
// ------------------------------------------------------------------
// Como el modelo es un grafo COMPLETO (toda arista existe, peso = round(dist
// euclídea)), la distancia de un Pasajero por una línea-camino es la suma de
// los pesos de los tramos CONSECUTIVOS de la línea. Con coordenadas axiales los
// pesos son enteros exactos:
//
//   1 = (0, 0)   circle    origen del Pasajero
//   2 = (0, g)   square
//   3 = (a, 0)   triangle  destino del Pasajero (Tipo buscado)
//   4 = (a, g)   star
//
//   línea DIRECTA [1,3]        ⇒ w(1,3) = a
//   línea RODEO   [1,2,4,3]    ⇒ w(1,2)+w(2,4)+w(4,3) = g + a + g = a + 2g
//
// La Etapa 1 son {1,2,3} (circle/square/triangle ⇒ ≥ 2 Tipos); 4 es Etapa 2.
// Evaluamos en k = 2 para que todo el mapa sea visible (irrelevante para el
// modo referencia, que no usa G[V_k], pero mantiene el mapa válido).

import { describe, expect, it } from 'vitest';
import { REFERENCE_THRESHOLDS, evaluate } from './evaluate';
import type { Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import type { Passenger } from './passengers';

function load(data: MapData): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`Mapa de prueba inválido: ${result.error.code} — ${result.error.message}`);
  }
  return result.map;
}

function passenger(id: number, origin: number, type: Passenger['type']): Passenger {
  return { id, origin, type, appearsAt: 0 };
}

const EVAL_K = 2;

function uMap(a: number, g: number): MapData {
  return {
    stations: [
      { id: 1, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 2, x: 0, y: g, type: 'square', stage: 1 },
      { id: 3, x: a, y: 0, type: 'triangle', stage: 1 },
      { id: 4, x: a, y: g, type: 'star', stage: 2 },
    ],
  };
}

const directLine = (): Line[] => [{ id: 0, color: 'rojo', stations: [1, 3], closed: false }];
const detourLine = (): Line[] => [{ id: 0, color: 'azul', stations: [1, 2, 4, 3], closed: false }];

const P: Passenger[] = [passenger(100, 1, 'triangle')];

describe('Modo referencia: valores exactos de S_ref, S_H, r y Estrellas', () => {
  it('jugador DIRECTO mejor que la referencia (rodeo) ⇒ r < 1 ⇒ 3★', () => {
    // a=20, g=5: ref (rodeo) = 20+2·5 = 30; jugador (directo) = 20; r = 20/30.
    const map = load(uMap(20, 5));
    const res = evaluate(P, map, EVAL_K, directLine(), undefined, 0, { reference: detourLine() });

    expect(res.usedReference).toBe(true);
    expect(res.optimalPaths).toEqual([]);
    expect(res.sStar).toBe(30); // S_ref
    expect(res.sH).toBe(20); // S_H
    expect(res.r).toBeCloseTo(20 / 30, 10);
    expect(res.r).toBeLessThan(1);
    expect(res.stars).toBe(3); // r < 1 ≤ three
  });

  it('jugador IGUAL a la referencia ⇒ r = 1 ⇒ 3★', () => {
    const map = load(uMap(20, 5));
    const ref = detourLine();
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: ref });
    expect(res.sStar).toBe(30);
    expect(res.sH).toBe(30);
    expect(res.r).toBe(1);
    expect(res.stars).toBe(3);
  });

  it('r = 1.5 EXACTO (jugador rodeo vs referencia directa) ⇒ 3★ (igualdad con three)', () => {
    // a=20, g=5: ref (directo) = 20; jugador (rodeo) = 30; r = 30/20 = 1.5.
    const map = load(uMap(20, 5));
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: directLine() });
    expect(res.sStar).toBe(20); // S_ref (directo)
    expect(res.sH).toBe(30); // S_H (rodeo)
    expect(res.r).toBe(1.5);
    expect(res.r).toBe(REFERENCE_THRESHOLDS.three);
    expect(res.stars).toBe(3); // la igualdad cuenta a favor del Umbral de 3★
  });

  it('r = 2.5 EXACTO ⇒ 2★ (igualdad con two)', () => {
    // ref (directo) = a; jugador (rodeo) = a+2g; r = (a+2g)/a = 2.5 ⇒ 2g/a = 1.5
    // a=4, g=3: ref = 4; jugador = 4+6 = 10; r = 10/4 = 2.5.
    const map = load(uMap(4, 3));
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: directLine() });
    expect(res.sStar).toBe(4);
    expect(res.sH).toBe(10);
    expect(res.r).toBe(2.5);
    expect(res.r).toBe(REFERENCE_THRESHOLDS.two);
    expect(res.stars).toBe(2);
  });

  it('r = 4.0 EXACTO ⇒ 1★ (igualdad con one)', () => {
    // r = (a+2g)/a = 4 ⇒ 2g/a = 3 ⇒ a=2, g=3: ref = 2; jugador = 2+6 = 8; r = 4.
    const map = load(uMap(2, 3));
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: directLine() });
    expect(res.sStar).toBe(2);
    expect(res.sH).toBe(8);
    expect(res.r).toBe(4);
    expect(res.r).toBe(REFERENCE_THRESHOLDS.one);
    expect(res.stars).toBe(1);
  });

  it('r > 4.0 ⇒ 0★ (por encima de one)', () => {
    // a=2, g=4: ref = 2; jugador = 2+8 = 10; r = 5 > 4.0 ⇒ 0★.
    const map = load(uMap(2, 4));
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: directLine() });
    expect(res.sStar).toBe(2);
    expect(res.sH).toBe(10);
    expect(res.r).toBe(5);
    expect(res.stars).toBe(0);
  });
});

describe('Modo referencia: Umbrales por defecto y usedReference', () => {
  it('sin thresholds explícito usa REFERENCE_THRESHOLDS (no los clásicos)', () => {
    // r = 1.3: con los clásicos {1.1,1.25,1.5} sería 1★; con los de referencia
    // {1.5,2.5,4.0} es 3★. Confirma que el default de referencia se aplica.
    // a=20, g=3: ref (directo) = 20; jugador (rodeo) = 26; r = 26/20 = 1.3.
    const map = load(uMap(20, 3));
    const res = evaluate(P, map, EVAL_K, detourLine(), undefined, 0, { reference: directLine() });
    expect(res.r).toBe(1.3);
    expect(res.stars).toBe(3); // 1.3 ≤ 1.5 (three de referencia)
  });

  it('thresholds explícito se respeta aun en modo referencia', () => {
    const map = load(uMap(20, 3)); // r = 1.3
    const res = evaluate(P, map, EVAL_K, detourLine(), { three: 1.1, two: 1.25, one: 1.5 }, 0, {
      reference: directLine(),
    });
    expect(res.r).toBe(1.3);
    expect(res.stars).toBe(1); // con los clásicos, 1.3 ∈ (1.25, 1.5] ⇒ 1★
  });

  it('sin reference, usedReference es false y hay Camino_Óptimo', () => {
    const map = load(uMap(20, 5));
    const res = evaluate(P, map, EVAL_K, directLine());
    expect(res.usedReference).toBe(false);
    expect(res.optimalPaths.length).toBe(P.length);
  });
});

describe('Modo referencia: casos borde', () => {
  it('P vacío ⇒ sStar=0, sH=0, r=1, 3★, usedReference=true', () => {
    const map = load(uMap(20, 5));
    const res = evaluate([], map, EVAL_K, directLine(), undefined, 0, { reference: detourLine() });
    expect(res.sStar).toBe(0);
    expect(res.sH).toBe(0);
    expect(res.r).toBe(1);
    expect(res.stars).toBe(3);
    expect(res.optimalPaths).toEqual([]);
    expect(res.usedReference).toBe(true);
  });

  it('d_ref = ∞ (referencia no toca el origen) ⇒ sStar=∞, r=0, 3★', () => {
    // Referencia que NO contiene la Estación 1 (origen del Pasajero): d_ref=∞.
    // El jugador SÍ conecta (directo 1→3), así S_H es finito y r = finito/∞ = 0.
    const map = load(uMap(20, 5));
    const refSinOrigen: Line[] = [{ id: 0, color: 'verde', stations: [2, 4, 3], closed: false }];
    const res = evaluate(P, map, EVAL_K, directLine(), undefined, 0, { reference: refSinOrigen });
    expect(res.sStar).toBe(Infinity);
    expect(res.sH).toBe(20);
    expect(res.r).toBe(0);
    expect(res.stars).toBe(3);
  });

  it('S_H = ∞ (jugador no conecta) con referencia finita ⇒ r = ∞ ⇒ 0★', () => {
    const map = load(uMap(20, 5));
    // Jugador cuya línea NO contiene el origen 1: d_H(1,·) = ∞.
    const playerSinOrigen: Line[] = [{ id: 0, color: 'rojo', stations: [2, 4], closed: false }];
    const res = evaluate(P, map, EVAL_K, playerSinOrigen, undefined, 0, { reference: detourLine() });
    expect(res.sStar).toBe(30);
    expect(res.sH).toBe(Infinity);
    expect(res.r).toBe(Infinity);
    expect(res.stars).toBe(0);
  });
});

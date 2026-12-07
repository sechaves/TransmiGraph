// ui/lineOffsets.property.test.ts — Pruebas de propiedad de computeLineOffsets (Task 7.3).
//
// Feature: transmigraph-ux
// **Property 10: Las líneas que comparten un tramo reciben offsets distintos** — **Validates: Requirements 7.1**
// **Property 11: Un tramo recorrido por una sola línea no recibe offset** — **Validates: Requirements 7.2, 7.3**
// **Property 12: El cálculo de offsets es determinista** — **Validates: Requirements 7.2**
//
// GENERACIÓN. No se necesita el generador de mapas: `computeLineOffsets` es
// lógica pura que solo depende de qué Líneas comparten cada tramo. Se generan
// conjuntos de Líneas a mano con `stations` de ids pequeños (0..7) para forzar
// solapamientos frecuentes entre tramos. Los `id` de Línea se fuerzan ÚNICOS
// (requisito del modelo: cada Línea tiene un id distinto) reindexándolos tras
// generarlos, de modo que las Líneas que comparten un tramo tengan ids
// distintos y los offsets centrados sean distinguibles.
//
// _Requirements: 7.1, 7.2, 7.3_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Line } from '../core/expanded';
import { computeLineOffsets, tramoKey, DEFAULT_SPACING } from './lineOffsets';

const RUNS = { numRuns: 200 } as const;

// Arbitrario de una Línea "cruda" (sin id definitivo): una secuencia de ids de
// estación pequeños, de longitud >= 2, y la bandera closed. Los ids pueden
// repetirse en la secuencia; eso no afecta a la definición de tramo no dirigido.
const rawLineArb = fc.record({
  stations: fc.array(fc.integer({ min: 0, max: 7 }), { minLength: 2, maxLength: 8 }),
  closed: fc.boolean(),
});

// Conjunto de Líneas con ids ÚNICOS (reindexados 0..n-1) y spacing positivo.
const linesArb: fc.Arbitrary<{ lines: Line[]; spacing: number }> = fc
  .record({
    raws: fc.array(rawLineArb, { minLength: 1, maxLength: 6 }),
    spacing: fc.integer({ min: 1, max: 20 }),
  })
  .map(({ raws, spacing }) => ({
    spacing,
    lines: raws.map((r, i) => ({
      id: i,
      color: '#000',
      stations: r.stations,
      closed: r.closed,
    })),
  }));

// Reconstruye, de forma independiente a la implementación, el conjunto de
// lineIds que recorren cada tramo no dirigido (incluyendo el cierre si closed).
function tramoLineIds(lines: readonly Line[]): Map<string, Set<number>> {
  const m = new Map<string, Set<number>>();
  const add = (a: number, b: number, id: number) => {
    const k = tramoKey(a, b);
    let s = m.get(k);
    if (!s) {
      s = new Set<number>();
      m.set(k, s);
    }
    s.add(id);
  };
  for (const line of lines) {
    const st = line.stations;
    for (let i = 0; i + 1 < st.length; i++) add(st[i], st[i + 1], line.id);
    if (line.closed && st.length >= 2) add(st[st.length - 1], st[0], line.id);
  }
  return m;
}

describe('computeLineOffsets (Task 7.3)', () => {
  // Property 10: dos Líneas que comparten un tramo reciben offsets distintos.
  it('Property 10: líneas que comparten un tramo reciben offsets distintos', () => {
    fc.assert(
      fc.property(linesArb, ({ lines, spacing }) => {
        const result = computeLineOffsets(lines, spacing);
        for (const [, perLine] of result.byTramo) {
          const offsets = [...perLine.values()];
          if (perLine.size >= 2) {
            const unique = new Set(offsets);
            expect(unique.size).toBe(offsets.length);
          }
        }
      }),
      RUNS,
    );
  });

  // Property 11: un tramo recorrido por una sola Línea recibe offset 0.
  it('Property 11: un tramo con una sola línea recibe offset 0', () => {
    fc.assert(
      fc.property(linesArb, ({ lines, spacing }) => {
        const result = computeLineOffsets(lines, spacing);
        const expected = tramoLineIds(lines);
        for (const [key, ids] of expected) {
          if (ids.size === 1) {
            const only = [...ids][0];
            const perLine = result.byTramo.get(key);
            expect(perLine?.get(only)).toBe(0);
          }
        }
      }),
      RUNS,
    );
  });

  // Property 12: determinismo — dos llamadas con la misma entrada dan offsets idénticos.
  it('Property 12: el cálculo es determinista', () => {
    fc.assert(
      fc.property(linesArb, ({ lines, spacing }) => {
        const a = computeLineOffsets(lines, spacing);
        const b = computeLineOffsets(lines, spacing);
        // Igualdad profunda vía offsetFor sobre cada (tramo, lineId) de a y b.
        const flatten = (r: ReturnType<typeof computeLineOffsets>) => {
          const out: string[] = [];
          const keys = [...r.byTramo.keys()].sort();
          for (const key of keys) {
            const perLine = r.byTramo.get(key)!;
            const ids = [...perLine.keys()].sort((x, y) => x - y);
            for (const id of ids) out.push(`${key}|${id}=${perLine.get(id)}`);
          }
          return out.join(';');
        };
        expect(flatten(a)).toBe(flatten(b));
      }),
      RUNS,
    );
  });

  // Chequeos puntuales de la fórmula centrada (unit-style dentro del PBT file).
  it('aplica offsets centrados según k', () => {
    const mk = (id: number, stations: number[]): Line => ({
      id,
      color: '#000',
      stations,
      closed: false,
    });
    // k = 1 → [0]
    expect(computeLineOffsets([mk(0, [1, 2])]).offsetFor(1, 2, 0)).toBe(0);
    // k = 2 → [-s/2, +s/2]
    const two = computeLineOffsets([mk(0, [1, 2]), mk(1, [2, 1])], 6);
    expect(two.offsetFor(1, 2, 0)).toBe(-3);
    expect(two.offsetFor(2, 1, 1)).toBe(3);
    // k = 3 → [-s, 0, +s]
    const three = computeLineOffsets([mk(0, [1, 2]), mk(1, [1, 2]), mk(2, [1, 2])], 6);
    expect(three.offsetFor(1, 2, 0)).toBe(-6);
    expect(three.offsetFor(1, 2, 1)).toBe(0);
    expect(three.offsetFor(1, 2, 2)).toBe(6);
    // offsetFor para tramo inexistente → 0
    expect(three.offsetFor(5, 6, 0)).toBe(0);
    // spacing por defecto
    expect(DEFAULT_SPACING).toBe(6);
  });
});

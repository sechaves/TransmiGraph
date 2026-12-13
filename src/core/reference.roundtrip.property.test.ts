// core/reference.roundtrip.property.test.ts — Prueba de propiedad del round-trip
// de serialización de la Red_Referencia (Task 1.1).
//
// **Feature: optimo-referencia, Property 6: Round-trip de serializacion de la referencia**
// **Validates: Requirements 6.1, 6.2, 6.3**
//
// ENUNCIADO (Property 6)
// ----------------------
// Para todo conjunto de Líneas válido, `parseReference(serializeReference(lines))`
// SHALL devolver `{ ok: true, lines }` con un conjunto de Líneas EQUIVALENTE al
// original (ida y vuelta sin pérdida).
//
// GENERACIÓN DE LÍNEAS VÁLIDAS
// ----------------------------
// Una `Line` es `{ id:number; color:string; stations:number[]; closed:boolean }`.
// El round-trip no depende del mapa ni de que las Estaciones existan: solo exige
// que la serialización preserve los campos. Generamos Líneas arbitrarias bien
// formadas (ids enteros, colores arbitrarios, listas de Estaciones de longitud
// variable, `closed` booleano). fast-check corre numRuns ≥ 100.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Line } from './expanded';
import { parseReference, serializeReference } from './reference';

// Arbitrary de una Línea bien formada. `noNullPrototype: true` evita que
// `fc.record` genere objetos con prototipo `null`: el round-trip por JSON
// siempre produce objetos con `Object.prototype`, y `toStrictEqual` distingue
// el prototipo, así que el original debe tener el mismo prototipo plano.
const lineArb: fc.Arbitrary<Line> = fc.record(
  {
    id: fc.integer({ min: 0, max: 1_000_000 }),
    color: fc.string(),
    stations: fc.array(fc.integer({ min: 0, max: 10_000 }), { minLength: 0, maxLength: 20 }),
    closed: fc.boolean(),
  },
  { noNullPrototype: true },
);

// Arbitrary de un conjunto de Líneas (0..10, como la Red_Referencia factible).
const linesArb: fc.Arbitrary<Line[]> = fc.array(lineArb, { minLength: 0, maxLength: 10 });

describe('Feature: optimo-referencia, Property 6: Round-trip de serializacion de la referencia — Validates: Requirements 6.1, 6.2, 6.3', () => {
  it('parseReference(serializeReference(lines)) devuelve {ok:true, lines} equivalente al original', () => {
    fc.assert(
      fc.property(linesArb, (lines) => {
        const text = serializeReference(lines);
        const result = parseReference(text);

        expect(result.ok).toBe(true);
        if (!result.ok) throw new Error('parseReference falló en round-trip');

        // Igualdad estructural: mismas Líneas, mismos campos, mismo orden.
        expect(result.lines).toStrictEqual(lines);
      }),
      { numRuns: 300 },
    );
  });
});

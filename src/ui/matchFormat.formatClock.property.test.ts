// ui/matchFormat.formatClock.property.test.ts — Task 2.2 (Property 1).
//
// Feature: transmigraph-partida, Property 1: El Reloj reconstruye el tiempo
//   redondeado en formato mm:ss.
// **Validates: Requirements 2.1, 2.2**
//
// Para todo t ≥ 0, `formatClock(t)` produce una cadena `mm:ss` válida (regex
// `^\d{2,}:\d{2}$`), con ss en 0..59, y tal que al reconstruir los segundos
// totales desde la cadena se obtiene `Math.floor(t)` (el Reloj cuenta hacia
// arriba y muestra el segundo ya cumplido; ver documentación de `formatClock`).
//
// fast-check corre numRuns = 200 (≥ 100).
//
// _Requirements: 2.1, 2.2_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatClock } from './matchFormat';

const CLOCK_RE = /^\d{2,}:\d{2}$/;

describe('formatClock (Property 1)', () => {
  it('produce mm:ss válido y reconstruye floor(t) para t ≥ 0', () => {
    fc.assert(
      fc.property(
        // Tiempos no negativos y finitos, incluyendo valores grandes (≥ 3600 s)
        // y fracciones de segundo.
        fc.double({ min: 0, max: 100_000, noNaN: true, noDefaultInfinity: true }),
        (t) => {
          const out = formatClock(t);

          // Formato mm:ss (minutos de al menos dos dígitos, segundos de dos).
          expect(out).toMatch(CLOCK_RE);

          const [mmStr, ssStr] = out.split(':');
          const mm = Number(mmStr);
          const ss = Number(ssStr);

          // ss siempre en 0..59.
          expect(ss).toBeGreaterThanOrEqual(0);
          expect(ss).toBeLessThanOrEqual(59);

          // Reconstrucción: mm·60 + ss == floor(t).
          expect(mm * 60 + ss).toBe(Math.floor(t));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('muestra 00:00 en t = 0 (Req 2.3)', () => {
    expect(formatClock(0)).toBe('00:00');
  });
});

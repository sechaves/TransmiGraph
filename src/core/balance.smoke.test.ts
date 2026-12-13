// core/balance.smoke.test.ts — Smoke tests de las constantes de balance
// (feature mejoras-core, Tareas 3.1 y 4.1).
//
// Fijan el valor vigente de las constantes del Core que K2 y K3 ajustan, de
// modo que un cambio accidental rompa la suite.
//
// _Requirements: 2.1, 3.1_

import { describe, expect, it } from 'vitest';
import { BUS_SPEED } from './sim/step';
import { SPAWN_MEAN_S } from './passengers';

describe('Constantes de balance (mejoras-core)', () => {
  it('BUS_SPEED === 100 (K2)', () => {
    expect(BUS_SPEED).toBe(100);
  });

  it('SPAWN_MEAN_S === 40 (K3)', () => {
    expect(SPAWN_MEAN_S).toBe(40);
  });
});

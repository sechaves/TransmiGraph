// core/stageAssign.property.test.ts — Pruebas de propiedad de `stageAssign.ts`.
//
// Feature: transmigraph-ux. Valida con fast-check (>= 100 casos por propiedad)
// las Propiedades 1–6 de design.md sobre `assignStagesByProximity`.
//
// Fuente de MapData: `arbitraryValidMap` (src/core/testing/arbitraries.ts). Ese
// generador ya produce mapas con >= 3 Estaciones y, por construcción, fuerza
// >= 2 Tipos distintos en su propia Etapa 1 (las Estaciones 0 y 1 tienen Tipos
// distintos), de modo que el MapData completo siempre tiene >= 2 Tipos. Aun así
// usamos `arbitraryValidMap({ minStations: 3 })` explícitamente y, por robustez,
// un `fc.pre` que descarta cualquier caso (improbable) con < 2 Tipos totales.
//
// SUPUESTO documentado: `assignStagesByProximity` exige >= 3 Estaciones y >= 2
// Tipos distintos; con < 3 Estaciones o < 2 Tipos lanza Error (comportamiento
// definido en stageAssign.ts). Ese caso NO se cubre aquí: las propiedades solo
// se enuncian sobre entradas con >= 3 Estaciones y >= 2 Tipos.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { MapData } from './map';
import { loadMap } from './map';
import { assignStagesByProximity } from './stageAssign';
import { arbitraryValidMap } from './testing/arbitraries';

const NUM_RUNS = 120;

// Generador base: mapas válidos con >= 3 Estaciones y variedad de tamaños/etapas.
const validMap = arbitraryValidMap({ minStations: 3, maxStations: 30, maxStages: 6 });

// Opción targetStages variada (incluye `undefined` para ejercitar el default 12).
const targetOpt = fc.option(fc.integer({ min: 2, max: 14 }), { nil: undefined });

/** Multiconjunto canónico de {id,x,y,type} para comparar preservación. */
function identityKey(data: MapData): string {
  return [...data.stations]
    .map((s) => `${s.id}|${s.x}|${s.y}|${s.type}`)
    .sort()
    .join('\n');
}

// --- Property 1: preserva ids, coordenadas y tipos (Req 1.1, 1.10) ----------
describe('Property 1: La asignación de etapas preserva ids, coordenadas y tipos (Req 1.1, 1.10)', () => {
  it('el multiconjunto {id,x,y,type} de salida es idéntico al de entrada; solo cambia stage (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        const out = assignStagesByProximity(data, { targetStages });
        // Misma identidad (id, x, y, type) como multiconjunto.
        expect(identityKey(out)).toBe(identityKey(data));
        // No muta la entrada.
        expect(data.stations.length).toBe(out.stations.length);
        // Cada Estación conserva su stage como entero >= 1 (solo cambia stage).
        for (const s of out.stations) {
          expect(Number.isInteger(s.stage)).toBe(true);
          expect(s.stage).toBeGreaterThanOrEqual(1);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// --- Property 2: exactamente 3 estaciones en etapa 1 (Req 1.2) --------------
describe('Property 2: Exactamente 3 estaciones en la etapa 1 (Req 1.2)', () => {
  it('la salida tiene exactamente 3 estaciones con stage === 1 (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        const out = assignStagesByProximity(data, { targetStages });
        const stage1 = out.stations.filter((s) => s.stage === 1);
        expect(stage1.length).toBe(3);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// --- Property 3: la etapa 1 tiene >= 2 tipos distintos (Req 1.3) ------------
describe('Property 3: La etapa 1 contiene al menos 2 tipos distintos (Req 1.3)', () => {
  it('con >= 2 tipos en total, las 3 estaciones de stage 1 tienen >= 2 tipos (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        // Supuesto: el mapa tiene al menos 2 tipos distintos (el generador lo
        // garantiza; `fc.pre` descarta cualquier caso que no lo cumpla).
        const totalTypes = new Set(data.stations.map((s) => s.type));
        fc.pre(totalTypes.size >= 2);

        const out = assignStagesByProximity(data, { targetStages });
        const stage1Types = new Set(out.stations.filter((s) => s.stage === 1).map((s) => s.type));
        expect(stage1Types.size).toBeGreaterThanOrEqual(2);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// --- Property 4: rango contiguo 1..m sin huecos (Req 1.4, 1.6) --------------
describe('Property 4: Las etapas usadas forman un rango contiguo 1..m sin huecos (Req 1.4, 1.6)', () => {
  it('el conjunto de stages es exactamente {1, 2, …, m}; toda no inicial tiene stage >= 2 (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        const out = assignStagesByProximity(data, { targetStages });
        const used = new Set(out.stations.map((s) => s.stage));
        const m = Math.max(...out.stations.map((s) => s.stage));

        // Sin huecos: todo valor 1..m aparece.
        for (let k = 1; k <= m; k++) {
          expect(used.has(k)).toBe(true);
        }
        // No hay stages fuera de 1..m ni < 1.
        for (const stage of used) {
          expect(stage).toBeGreaterThanOrEqual(1);
          expect(stage).toBeLessThanOrEqual(m);
        }
        // Exactamente 3 en etapa 1 => el resto está en etapas >= 2.
        const nonStage1 = out.stations.filter((s) => s.stage !== 1);
        for (const s of nonStage1) {
          expect(s.stage).toBeGreaterThanOrEqual(2);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// --- Property 5: el mapa generado es válido para el juego (Req 1.8) ---------
describe('Property 5: El mapa generado es válido para el juego (Req 1.8)', () => {
  it('loadMap(assignStagesByProximity(data)) devuelve ok === true (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        // Supuesto geométrico: el generador produce mapas sin coincidentes y con
        // >= 2 tipos; `fc.pre` descarta cualquier caso con < 2 tipos totales.
        const totalTypes = new Set(data.stations.map((s) => s.type));
        fc.pre(totalTypes.size >= 2);

        const out = assignStagesByProximity(data, { targetStages });
        const result = loadMap(out);
        expect(result.ok).toBe(true);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// --- Property 6: la asignación es determinista (Req 1.7) --------------------
describe('Property 6: La asignación de etapas es determinista (Req 1.7)', () => {
  it('dos llamadas con la misma entrada y opciones dan un resultado idéntico (>= 100 casos)', () => {
    fc.assert(
      fc.property(validMap, targetOpt, (data, targetStages) => {
        const a = assignStagesByProximity(data, { targetStages });
        const b = assignStagesByProximity(data, { targetStages });
        expect(a).toStrictEqual(b);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

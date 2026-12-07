// core/bogota.test.ts — Pruebas de `loadMap` sobre el Mapa_Bogotá v1 (Task 9.2).
//
// Verifica que `src/data/bogota.json` carga sin errores y cumple las propiedades
// estructurales del Mapa_Bogotá v1, más un snapshot determinista del mapa cargado.
//
// _Requirements: 14.5, 19.3_
//
// IMPORTANTE: `src/data/bogota.json` se genera desde `docs/mapa.json` (la fuente
// de Sergio) con `npm run map:stages` (Task 1.6 de transmigraph-ux). Es el
// Mapa_Bogotá real con 62 Estaciones. Si Sergio actualiza `docs/mapa.json` y
// regenera, el snapshot deberá regenerarse con `npx vitest -u` (o `npm test -- -u`).
// Las aserciones estructurales (62 estaciones, Etapa 1 con 3 estaciones y
// >= 2 tipos, etapas contiguas, etc.) deben seguir cumpliéndose para cualquier
// Bogotá válido: SOLO el snapshot debería necesitar actualizarse.

import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap } from './map';
import bogota from '../data/bogota.json';

// Vista serializable y determinista del GameMap para el snapshot (Req 19.3).
// Orden estable: estaciones por id ascendente; avenidas con extremos
// normalizados (u <= v) y ordenadas lexicográficamente por (u, v, w).
function toSnapshotView(map: GameMap) {
  const stations = [...map.stations.values()]
    .sort((a, b) => a.id - b.id)
    .map((s) => ({ id: s.id, x: s.x, y: s.y, type: s.type, stage: s.stage }));

  return { stageCount: map.stageCount, stations };
}

describe('Mapa_Bogotá v1 (bogota.json)', () => {
  it('loadMap(bogota) devuelve ok: true (Req 14.5)', () => {
    const result = loadMap(bogota);
    // Si falla, el mensaje de error se ve en el assert.
    expect(result.ok, result.ok ? '' : result.error.message).toBe(true);
  });

  it('cumple las propiedades estructurales del Mapa_Bogotá v1', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;

    const stations = [...map.stations.values()];

    // Mapa_Bogotá real de Sergio: 62 estaciones (Task 1.6 de transmigraph-ux).
    // Antes era un placeholder de 20–25 estaciones; el mapa definitivo generado
    // desde docs/mapa.json con assignStagesByProximity tiene exactamente 62.
    expect(stations.length).toBe(62);

    // Exactamente 3 estaciones en la Etapa 1.
    const stage1 = stations.filter((s) => s.stage === 1);
    expect(stage1).toHaveLength(3);

    // >= 2 tipos distintos en la Etapa 1.
    expect(new Set(stage1.map((s) => s.type)).size).toBeGreaterThanOrEqual(2);

    // stageCount >= 2.
    expect(map.stageCount).toBeGreaterThanOrEqual(2);

    // Etapas contiguas 1..m sin saltos.
    const stagesPresent = new Set(stations.map((s) => s.stage));
    for (let k = 1; k <= map.stageCount; k++) {
      expect(stagesPresent.has(k)).toBe(true);
    }
  });

  it('V_k crece de forma monótona con k (loadMap valida conexidad por etapa)', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;

    for (let k = 2; k <= map.stageCount; k++) {
      const prev = map.visibleAt(k - 1).length;
      const curr = map.visibleAt(k).length;
      // V_{k-1} ⊆ V_k, y como las etapas son contiguas, crece estrictamente.
      expect(curr).toBeGreaterThan(prev);
    }

    // V_m contiene todas las estaciones.
    expect(map.visibleAt(map.stageCount).length).toBe(map.stations.size);
  });

  it('coincide con el snapshot del mapa cargado (Req 19.3)', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    expect(toSnapshotView(result.map)).toMatchSnapshot();
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Task 14.3 — Validez de `loadMap` sobre `bogota.json` en TODAS las Etapas.
//
// _Requirements: 14.5_  (el snapshot de 19.3 ya lo cubre la Task 9.2 arriba).
//
// `loadMap` ya valida la conexidad de cada `G[V_k]` globalmente: solo devuelve
// `ok: true` si TODA etapa k = 1..m es conexa. Aquí reforzamos esa garantía con
// una verificación INDEPENDIENTE por etapa (BFS sobre V_k usando la adyacencia
// del propio `GameMap`), de modo que cuando Sergio reemplace el placeholder por
// el Mapa_Bogotá completo (~50 Estaciones, ~80 Avenidas) esta prueba siga
// comprobando la conexidad por etapa de forma directa, sin depender solo del
// veredicto interno de `loadMap`.
//
// Todas las aserciones son invariantes/rangos (no valores fijos del placeholder),
// así que seguirán valiendo con el mapa real. Lo ÚNICO que habrá que regenerar al
// reemplazar `bogota.json` es el snapshot de la Task 9.2: corre `npx vitest -u`
// (o `npm test -- -u`).

// BFS independiente: ¿es conexo el subgrafo inducido por las estaciones con
// stage <= k, usando solo avenidas con ambos extremos en V_k?
function isStageConnectedBFS(map: GameMap, k: number): boolean {
  const inStage = new Set(
    [...map.stations.values()].filter((s) => s.stage <= k).map((s) => s.id),
  );
  if (inStage.size <= 1) return true;

  const start = inStage.values().next().value as number;
  const visited = new Set<number>([start]);
  const queue: number[] = [start];
  while (queue.length > 0) {
    const current = queue.shift() as number;
    for (const { to } of map.adjacency.get(current) ?? []) {
      if (inStage.has(to) && !visited.has(to)) {
        visited.add(to);
        queue.push(to);
      }
    }
  }
  return visited.size === inStage.size;
}

describe('Mapa_Bogotá v1 — validez por TODAS las Etapas (Task 14.3, Req 14.5)', () => {
  it('loadMap(bogota) es ok: true (implica conexidad en todas las etapas)', () => {
    const result = loadMap(bogota);
    expect(result.ok, result.ok ? '' : result.error.message).toBe(true);
  });

  it('G[V_k] es conexo para cada k = 1..m (verificación BFS independiente)', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;

    expect(map.stageCount).toBeGreaterThanOrEqual(2);
    for (let k = 1; k <= map.stageCount; k++) {
      expect(isStageConnectedBFS(map, k), `G[V_${k}] debería ser conexo`).toBe(true);
    }
  });

  it('|V_1| === 3 y cada etapa 1..m es no vacía (etapas contiguas, sin saltos)', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;

    // Exactamente 3 estaciones visibles en la Etapa 1.
    expect(map.visibleAt(1)).toHaveLength(3);

    // Cada etapa k aporta al menos una estación nueva respecto a k-1 (no vacía, sin saltos).
    for (let k = 1; k <= map.stageCount; k++) {
      const atK = map.stations.size > 0 ? [...map.stations.values()].filter((s) => s.stage === k) : [];
      expect(atK.length, `la Etapa ${k} no debería estar vacía`).toBeGreaterThanOrEqual(1);
    }
  });

  it('visibleAt(k) es monótona creciente en k y V_m contiene todas las estaciones', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;

    for (let k = 2; k <= map.stageCount; k++) {
      const prev = map.visibleAt(k - 1);
      const curr = map.visibleAt(k);

      // Monotonía estricta en tamaño (etapas contiguas y no vacías).
      expect(curr.length).toBeGreaterThan(prev.length);

      // V_{k-1} ⊆ V_k por ids.
      const currIds = new Set(curr.map((s) => s.id));
      for (const s of prev) {
        expect(currIds.has(s.id), `la estación ${s.id} de V_${k - 1} debería seguir en V_${k}`).toBe(true);
      }
    }

    // V_m contiene todas las estaciones del mapa.
    expect(map.visibleAt(map.stageCount).length).toBe(map.stations.size);
  });
});

// ───────────────────────────────────────────────────────────────────────────
// Task 1.8 (transmigraph-ux) — Prueba de ejemplo: mapa por defecto y reparto de
// etapas sobre el `bogota.json` real.
//
// _Requirements: 1.5, 1.9_
//
// Ejemplo concreto sobre el Mapa_Bogotá generado (Req 1.5): verifica, por
// RANGOS razonables (no valores fijos frágiles), que el reparto de las 62
// Estaciones en ~12 etapas con exactamente 3 en la Etapa 1 y ~5 por etapa se
// mantiene si Sergio regenera `bogota.json` desde `docs/mapa.json`. La carga por
// defecto en el Modo_Juego (Req 1.9) se prueba por RTL en GamePage.test.tsx.

describe('Mapa_Bogotá por defecto — reparto de etapas (Task 1.8, Req 1.5)', () => {
  it('loadMap(bogota) es ok y tiene exactamente 3 estaciones en la Etapa 1', () => {
    const result = loadMap(bogota);
    expect(result.ok, result.ok ? '' : result.error.message).toBe(true);
    if (!result.ok) return;

    const stations = [...result.map.stations.values()];
    const stage1 = stations.filter((s) => s.stage === 1);
    expect(stage1).toHaveLength(3);
  });

  it('reparte ~12 etapas (stageCount entre 10 y 14) con ~5 estaciones por etapa', () => {
    const result = loadMap(bogota);
    if (!result.ok) throw new Error(result.error.message);
    const map = result.map;
    const stations = [...map.stations.values()];

    // ~12 etapas: aceptamos un rango razonable para no fijar el valor exacto.
    expect(map.stageCount).toBeGreaterThanOrEqual(10);
    expect(map.stageCount).toBeLessThanOrEqual(14);

    // Reparto equilibrado: cada etapa mayor que 1 tiene alrededor de 5
    // estaciones (rango holgado 3..8), sin etapas vacías.
    const countsByStage = new Map<number, number>();
    for (const s of stations) {
      countsByStage.set(s.stage, (countsByStage.get(s.stage) ?? 0) + 1);
    }
    for (let k = 2; k <= map.stageCount; k++) {
      const n = countsByStage.get(k) ?? 0;
      expect(n, `la Etapa ${k} debería tener ~5 estaciones`).toBeGreaterThanOrEqual(3);
      expect(n, `la Etapa ${k} debería tener ~5 estaciones`).toBeLessThanOrEqual(8);
    }

    // El promedio de estaciones por etapa después de la Etapa 1 ronda 5.
    const nonFirstTotal = stations.length - 3;
    const avgPerStage = nonFirstTotal / (map.stageCount - 1);
    expect(avgPerStage).toBeGreaterThanOrEqual(4);
    expect(avgPerStage).toBeLessThanOrEqual(6);
  });
});

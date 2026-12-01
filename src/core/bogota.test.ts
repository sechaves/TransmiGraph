// core/bogota.test.ts — Pruebas de `loadMap` sobre el Mapa_Bogotá v1 (Task 9.2).
//
// Verifica que `src/data/bogota.json` carga sin errores y cumple las propiedades
// estructurales del Mapa_Bogotá v1, más un snapshot determinista del mapa cargado.
//
// _Requirements: 14.5, 19.3_
//
// IMPORTANTE: `src/data/bogota.json` es por ahora un PLACEHOLDER provisional.
// Cuando Sergio lo reemplace por el Mapa_Bogotá v1 real diseñado en el /editor,
// el snapshot deberá regenerarse con `npx vitest -u` (o `npm test -- -u`).
// Las aserciones estructurales (20–25 estaciones, Etapa 1 con 3 estaciones y
// >= 2 tipos, etapas contiguas, etc.) deben seguir cumpliéndose para cualquier
// Bogotá v1 válido: SOLO el snapshot debería necesitar actualizarse.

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

  const avenues = map.avenues
    .map((a) => {
      const [u, v] = a.u <= a.v ? [a.u, a.v] : [a.v, a.u];
      return { u, v, w: a.w };
    })
    .sort((a, b) => a.u - b.u || a.v - b.v || a.w - b.w);

  return { stageCount: map.stageCount, stations, avenues };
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

    // 20 <= nº estaciones <= 25.
    expect(stations.length).toBeGreaterThanOrEqual(20);
    expect(stations.length).toBeLessThanOrEqual(25);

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

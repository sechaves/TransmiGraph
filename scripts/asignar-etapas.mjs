// scripts/asignar-etapas.mjs — Generador de datos del Mapa_Bogotá.
//
// Task 1.6 de la spec `transmigraph-ux`. Lee el mapa fuente de Sergio
// (`docs/mapa.json`, 62 Estaciones todas en stage 1), reasigna las etapas por
// Cercanía_Geográfica con `assignStagesByProximity` y, si el resultado es un
// mapa válido para el juego (`loadMap` devuelve ok: true), lo escribe en
// `src/data/bogota.json` usando `serializeMap` (JSON solo con `stations`, sin
// `edges` ni pesos). NO modifica `docs/mapa.json` (es la fuente de Sergio).
//
// ───────────────────────────────────────────────────────────────────────────
// CÓMO SE CARGAN LOS MÓDULOS TS DESDE ESTE SCRIPT
//
// `assignStagesByProximity` (`src/core/stageAssign.ts`) y `loadMap`/`serializeMap`
// (`src/core/map.ts`) son TypeScript. Node no importa `.ts` directamente, así que
// este script se ejecuta con `tsx` como loader de Node:
//
//     node --import tsx scripts/asignar-etapas.mjs
//
// que es exactamente lo que hace el script npm `map:stages` en package.json.
// `tsx` registra el loader de TypeScript, de modo que los `import ... from '.ts'`
// de abajo se resuelven y transpilan al vuelo. `tsx` está declarado como
// devDependency; si no estuviera instalado, ejecuta antes `npm install`.
//
// Si prefieres no depender de un flag, también funciona: `npx tsx scripts/asignar-etapas.mjs`.
//
// Salida: código 0 y archivo escrito si todo va bien; código != 0 y mensaje de
// error en español (incluyendo el `code` de `loadMap`) SIN escribir el archivo
// si la validación falla.

import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { assignStagesByProximity } from '../src/core/stageAssign.ts';
import { loadMap, serializeMap } from '../src/core/map.ts';

const TARGET_STAGES = 12;

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const SOURCE = resolve(repoRoot, 'docs/mapa.json');
const OUTPUT = resolve(repoRoot, 'src/data/bogota.json');

function main() {
  // 1. Leer el mapa fuente de Sergio.
  const raw = readFileSync(SOURCE, 'utf8');
  const source = JSON.parse(raw);

  // 2. Reasignar etapas por Cercanía_Geográfica (determinista). La Etapa 1 se
  //    FIJA a las 3 Estaciones iniciales del Modo_Partida (triángulo 11,
  //    cuadrado 13, rombo 14); el resto crece por cercanía DESDE ellas.
  const assigned = assignStagesByProximity(source, {
    targetStages: TARGET_STAGES,
    seedStage1Ids: [11, 13, 14],
  });

  // 3. Validar el resultado con loadMap antes de escribir nada.
  const result = loadMap(assigned);
  if (!result.ok) {
    console.error(
      `[asignar-etapas] El mapa generado no es válido (code: ${result.error.code}): ` +
        `${result.error.message}. NO se escribió ${OUTPUT}.`,
    );
    process.exit(1);
  }

  // 4. Escribir el mapa validado (solo stations, sin edges ni pesos).
  const json = serializeMap(assigned);
  writeFileSync(OUTPUT, json + '\n', 'utf8');

  // 5. Resumen por consola para verificación manual.
  const byStage = new Map();
  for (const s of assigned.stations) {
    byStage.set(s.stage, (byStage.get(s.stage) ?? 0) + 1);
  }
  const stages = [...byStage.keys()].sort((a, b) => a - b);
  const stage1 = assigned.stations.filter((s) => s.stage === 1);

  console.log(`[asignar-etapas] Mapa escrito en ${OUTPUT}`);
  console.log(`[asignar-etapas] Estaciones: ${assigned.stations.length}`);
  console.log(`[asignar-etapas] Etapas usadas: ${stages.length} (1..${stages[stages.length - 1]})`);
  console.log(
    `[asignar-etapas] Etapa 1: ${stage1.length} estaciones, tipos = ` +
      `${[...new Set(stage1.map((s) => s.type))].join(', ')}`,
  );
  console.log('[asignar-etapas] Reparto por etapa:');
  for (const k of stages) {
    console.log(`  Etapa ${String(k).padStart(2, ' ')}: ${byStage.get(k)} estaciones`);
  }
}

main();

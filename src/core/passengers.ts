// core/passengers.ts — Generación de Pasajeros (Req 8).
//
// El Passenger_Generator produce una lista de Pasajeros reproducible a partir de
// una Semilla, el Mapa y un `Schedule`. No depende de las Líneas del jugador ni
// de ningún estado de partida (Req 8.3).
//
// Modelo temporal (Req 8.8):
//   - La Etapa j se revela en el instante revealTimes[j-1] = (j-1)*7 s.
//   - En el Modo_Evaluación la Etapa k fija el horizonte T_k:
//       k < m -> intervalo semiabierto [0, k*7)   (Req 8.9)
//       k = m -> intervalo cerrado    [0, 420]     (Req 8.10)
//     Elegimos < para k<m y <= para k=m, coherente con el Glossary.
//
// Proceso por Estación (Req 8.4):
//   Cada Estación de V_k genera llegadas con un proceso de Poisson de media
//   SPAWN_MEAN_S = 40 s mediante tiempos entre llegadas exponenciales, a partir
//   del instante en que la Estación entra en V_k (revealTimes[stage-1]).
//
// Prefijo-consistencia (Req 8.11):
//   El flujo PRNG de cada Estación depende SOLO de (seed, stationId); NO del
//   horizonte. Cada "paso" de una Estación consume exactamente 2 números del
//   PRNG (uno para el tiempo entre llegadas, otro para el Tipo), consuma o no
//   finalmente un Pasajero. Así, generar hasta T_a y hasta T_b > T_a produce
//   exactamente los mismos Pasajeros con appearsAt < T_a. El PRNG no se
//   reinicializa en función del horizonte: solo se detiene la iteración cuando
//   appearsAt sale del intervalo.
//
// Esquema de ids (Req 8.11):
//   El id de un Pasajero se deriva de (stationId, arrivalIndex), donde
//   arrivalIndex es el índice de la llegada dentro del flujo de su Estación
//   (0-based, contando TODAS las llegadas, incluidas las descartadas). Como ese
//   par no depende del horizonte, el mismo Pasajero recibe el mismo id al
//   generar hasta dos horizontes distintos. Se codifica como
//   stationId * ID_STRIDE + arrivalIndex con ID_STRIDE grande para evitar
//   colisiones con cantidades razonables de llegadas por Estación.

import type { GameMap, ShapeType } from './map.ts';

// Media de los tiempos entre llegadas (Tasa_de_Aparición, K3 mejoras-core):
// 1 Pasajero cada 40 s de Tiempo_de_Juego en media.
export const SPAWN_MEAN_S = 40;

// Duración_de_Partida (T_m) en segundos de Tiempo_de_Juego.
const GAME_DURATION_S = 420; // debe coincidir con GAME_DURATION de sim/step.ts

// Separación por Estación en la codificación de ids. Admite hasta ID_STRIDE
// llegadas por Estación sin colisión; muy por encima de lo esperable en 420 s.
const ID_STRIDE = 1_000_000;

// PRNG determinista mulberry32: dada una semilla entera de 32 bits devuelve una
// función sin estado externo que produce números en [0, 1) (Req 8.1).
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function (): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mezcla entera fija que deriva la semilla propia de cada Estación a partir de
// (seed, stationId). Variante de xmur3: combina con multiplicaciones y xor y
// normaliza a un entero de 32 bits sin signo con `>>> 0`. Garantiza que el
// flujo de cada Estación sea independiente del resto y estable entre horizontes.
function hash(seed: number, stationId: number): number {
  let h = (seed >>> 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (stationId >>> 0), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface Schedule {
  revealTimes: number[]; // revealTimes[j-1] = (j-1)*7, para j = 1..m
  evalStage: number; // k
  duration: number; // T_m = 420
  horizon: number; // T_k: k<m -> k*7 (semiabierto); k=m -> 420 (cerrado)
  // Calendario de revelado ESTACIÓN POR ESTACIÓN, indexado por id de Estación
  // (ADITIVO). Si viene, la generación usa este instante como momento en que la
  // Estación "aparece" (en vez de revealTimes[stage-1]): un Pasajero no nace
  // antes de que su origen sea visible, y su Tipo destino se elige solo entre
  // Estaciones ya reveladas en ese instante. NO cambia el horizonte de
  // evaluación ni V_k: la puntuación sigue por Etapa. Si se omite, el
  // comportamiento es el histórico (revelado por Etapa).
  stationRevealTimes?: ReadonlyMap<number, number>;
}

export interface Passenger {
  id: number;
  origin: number;
  type: ShapeType;
  appearsAt: number;
}

// Construye el Schedule de evaluación para la Etapa k (1 <= k <= m).
// revealTimes[j-1] = (j-1)*7; horizon = k<m ? k*7 : 420.
//
// `stationRevealTimes` (opcional, ADITIVO): calendario de revelado estación por
// estación (ver Schedule). Si se pasa, la generación sincroniza la aparición de
// Pasajeros con el revelado visual sin cambiar el horizonte ni V_k.
export function buildSchedule(
  map: GameMap,
  evalStage: number,
  stationRevealTimes?: ReadonlyMap<number, number>,
): Schedule {
  const m = map.stageCount;
  if (!Number.isInteger(evalStage) || evalStage < 1 || evalStage > m) {
    throw new RangeError(
      `La Etapa de evaluación debe ser un entero entre 1 y ${m}; se recibió ${evalStage}.`,
    );
  }
  const revealTimes: number[] = [];
  for (let j = 1; j <= m; j++) revealTimes.push((j - 1) * 7);
  const horizon = evalStage < m ? evalStage * 7 : GAME_DURATION_S;
  return { revealTimes, evalStage, duration: GAME_DURATION_S, horizon, stationRevealTimes };
}

// ¿Está el instante t dentro del horizonte de evaluación?
//   k < m -> semiabierto [0, horizon)
//   k = m -> cerrado    [0, horizon]
function withinHorizon(t: number, schedule: Schedule): boolean {
  const atLastStage = schedule.evalStage >= schedule.revealTimes.length;
  return atLastStage ? t <= schedule.horizon : t < schedule.horizon;
}

// Genera los Pasajeros de todas las Estaciones de V_k ordenados por appearsAt.
//
// Para cada Estación s (con stage <= k) se recorre su propio flujo PRNG desde
// revealTimes[s.stage - 1]. En cada paso se consumen SIEMPRE 2 números del
// flujo (tiempo entre llegadas y Tipo). El Tipo se elige uniformemente entre
// los Tipos presentes en las Estaciones_Visibles en appearsAt (stage revelada,
// revealTimes[stage-1] <= appearsAt) excluyendo τ(s) (Req 8.5, 8.6, 8.7). Si no
// hay ningún Tipo visible distinto de τ(s), la llegada se descarta sin alterar
// la secuencia del PRNG (el número de Tipo igualmente se consumió).
export function generatePassengers(
  seed: number,
  map: GameMap,
  schedule: Schedule,
): Passenger[] {
  const stations = map.visibleAt(schedule.evalStage);
  const passengers: Passenger[] = [];

  // Instante en que una Estación "aparece": por calendario estación-por-estación
  // si el Schedule lo trae (sincroniza con el revelado visual), si no por Etapa.
  const srt = schedule.stationRevealTimes;
  const revealOf = (st: { id: number; stage: number }): number =>
    srt !== undefined ? (srt.get(st.id) ?? schedule.revealTimes[st.stage - 1]) : schedule.revealTimes[st.stage - 1];

  for (const s of stations) {
    const reveal = revealOf(s);
    const rand = mulberry32(hash(seed, s.id));
    let t = reveal;
    let arrivalIndex = 0;

    for (;;) {
      // Tiempo entre llegadas exponencial de media SPAWN_MEAN_S (primer consumo).
      t += -SPAWN_MEAN_S * Math.log(1 - rand());
      // Segundo consumo del flujo: SIEMPRE se extrae, consuma o no un Pasajero.
      const typePick = rand();

      if (!withinHorizon(t, schedule)) break;

      // Tipos presentes en las Estaciones_Visibles en el instante t (Req 8.6):
      // Estaciones ya reveladas (revealOf(other) <= t), excluyendo τ(s). Con el
      // calendario estación-por-estación esto garantiza que el Tipo destino de
      // un Pasajero SIEMPRE corresponde a una Estación ya visible en pantalla.
      const candidateTypes: ShapeType[] = [];
      const seen = new Set<ShapeType>();
      for (const other of stations) {
        if (revealOf(other) > t) continue; // aún oculta
        if (other.type === s.type) continue; // θ ≠ τ(s) (Req 8.7)
        if (seen.has(other.type)) continue;
        seen.add(other.type);
        candidateTypes.push(other.type);
      }

      if (candidateTypes.length > 0) {
        const type = candidateTypes[Math.floor(typePick * candidateTypes.length)];
        passengers.push({
          id: s.id * ID_STRIDE + arrivalIndex,
          origin: s.id,
          type,
          appearsAt: t,
        });
      }

      arrivalIndex++;
    }
  }

  // Orden por appearsAt ascendente con desempate determinista: primero por
  // origin (id de Estación), luego por id de Pasajero. Estable entre horizontes.
  passengers.sort((a, b) => {
    if (a.appearsAt !== b.appearsAt) return a.appearsAt - b.appearsAt;
    if (a.origin !== b.origin) return a.origin - b.origin;
    return a.id - b.id;
  });

  return passengers;
}

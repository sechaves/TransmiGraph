// ui/matchFormat.ts — Helpers PUROS del Modo_Partida (Fase 1, Task 2.1).
//
// Feature: transmigraph-partida.
//
// Todas las funciones de este módulo son PURAS: no mutan sus argumentos, no
// tienen efectos y dependen solo de su entrada. La UI (MatchView, MatchHUD,
// Board) las consume para formatear el Reloj, posicionar e interpolar Buses y
// adornar la espera ω; ninguna lógica de juego vive aquí (el Core es la fuente
// de verdad). Cubiertas por property-based tests P1–P5 (fast-check, ≥100 casos).
//
// Requisitos cubiertos: 2.1, 2.2, 2.3 (Reloj), 5.3 (posición de Bus), 5.4
// (interpolación), 7.1, 7.2 (adorno de espera por ω), 7.3 (mayor ω del HUD).

import type { GameMap } from '../core/map';
import type { SimBus } from '../core/sim/step';

/** Punto de pantalla (coordenadas del mapa / SVG). */
export interface Point {
  x: number;
  y: number;
}

/** Nivel visual de espera por ω (verde → ámbar → rojo). Sin declarar derrota. */
export type WaitLevel = 'calm' | 'warn' | 'alert';

// =============================================================================
// Reloj (Req 2.1–2.3)
// =============================================================================

/**
 * Formatea el Tiempo_de_Juego a `mm:ss` (Req 2.1–2.3).
 *
 * Decisiones (documentadas):
 *  - **Redondeo con `floor`.** El Reloj cuenta hacia arriba desde 0, como un
 *    cronómetro: muestra el segundo ya CUMPLIDO. En `t ∈ [0, 1)` muestra
 *    `00:00` (Req 2.3) y solo pasa a `00:01` al alcanzar exactamente 1 s. Así
 *    el dígito de segundos nunca "adelanta" tiempo que todavía no transcurrió.
 *  - **Minutos acumulados, sin horas.** Las partidas duran 390 s (< 7 min), así
 *    que `mm` casi siempre son dos dígitos; si el tiempo llegara a ≥ 3600 s los
 *    minutos SIGUEN acumulándose (p. ej. `60:00` a la hora), nunca se pasa a un
 *    campo de horas. `mm` usa `padStart(2, '0')`, de modo que es "al menos dos
 *    dígitos" (coincide con el regex `^\d{2,}:\d{2}$` de la Property 1).
 *  - **Entradas anómalas.** Un `timeSeconds` negativo o no finito se trata como
 *    0 (`00:00`): la UI nunca muestra tiempo negativo ni `NaN`.
 *
 * Invariante (Property 1): `mm * 60 + ss === Math.floor(max(0, timeSeconds))`,
 * con `ss ∈ [0, 59]`.
 */
export function formatClock(timeSeconds: number): string {
  const total =
    Number.isFinite(timeSeconds) && timeSeconds > 0 ? Math.floor(timeSeconds) : 0;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Representación corta del tiempo de espera ω para el HUD (Indicador_de_Mayor_Espera).
 *
 * Decisión (documentada): se muestra en segundos enteros con sufijo `s`
 * (p. ej. `12 s`), porque la espera relevante en Fase 1 ronda los 60 s y leerla
 * en segundos es más directo que `mm:ss` para el jugador. Se redondea con
 * `round` (el valor más cercano, no un cronómetro que cuenta hacia arriba) y se
 * satura a 0 para entradas negativas o no finitas.
 */
export function formatOmega(omega: number): string {
  const value = Number.isFinite(omega) && omega > 0 ? Math.round(omega) : 0;
  return `${value} s`;
}

// =============================================================================
// Posición e interpolación de Buses (Req 5.3, 5.4)
// =============================================================================

/**
 * Interpolación lineal (combinación convexa) entre `prev` y `next` con factor
 * `t` SATURADO a `[0, 1]` (Req 5.4).
 *
 *   resultado = prev + (next - prev) * clamp(t, 0, 1)
 *
 * Garantías (Property 3): `lerpPoint(a, b, 0) = a`, `lerpPoint(a, b, 1) = b`, y
 * para cualquier `t` el resultado cae en el segmento `a–b` (nunca fuera).
 */
export function lerpPoint(prev: Point, next: Point, t: number): Point {
  const k = clamp01(Number.isFinite(t) ? t : 0);
  return {
    x: prev.x + (next.x - prev.x) * k,
    y: prev.y + (next.y - prev.y) * k,
  };
}

/**
 * Posición `(x, y)` de pantalla de un Bus sobre la Avenida que recorre (Req 5.3).
 *
 * Toma el punto de la recta `centro(from) → centro(to)` a la fracción
 * `clamp(progress / peso(from, to), 0, 1)`. Usa las coordenadas `(x, y)` de las
 * Estaciones `from`/`to` del mapa.
 *
 * Defensivo (ver Error Handling del diseño): devuelve `null` —omitiendo el Bus
 * del dibujo ese frame— si
 *  - `from` o `to` no están en `map.stations`, o
 *  - el peso de la Avenida no es finito o es 0 (no se puede definir la fracción).
 * `from === to` da peso ≥ 1 (el modelo nunca coloca Estaciones coincidentes),
 * así que no es un caso especial aquí; devuelve el propio centro.
 *
 * La saturación de la fracción garantiza (Property 2) que la posición nunca
 * sale del segmento aunque el Core reporte `progress` fuera de `[0, peso]`.
 */
export function busScreenPosition(
  bus: Pick<SimBus, 'from' | 'to' | 'progress'>,
  map: GameMap,
): Point | null {
  const a = map.stations.get(bus.from);
  const b = map.stations.get(bus.to);
  if (a === undefined || b === undefined) return null;

  const weight = map.weight(bus.from, bus.to);
  if (!Number.isFinite(weight) || weight === 0) return null;

  const fraction = clamp01(bus.progress / weight);
  return lerpPoint({ x: a.x, y: a.y }, { x: b.x, y: b.y }, fraction);
}

// =============================================================================
// Adorno de espera por ω (Req 7.1, 7.2)
// =============================================================================

// Umbrales visuales de ω (del diseño, tabla de la sección 6). Son SOLO visuales:
// superar WAIT_LIMIT (60 s del Core) NO cambia el estado de la partida en Fase 1.
const WARN_THRESHOLD = 30; // s: calm → warn
const ALERT_THRESHOLD = 50; // s: warn → alert

// Radio del adorno de espera, acotado entre un mínimo y un máximo (Cuadritos).
const MIN_RADIUS = 3;
const MAX_RADIUS = 8;
// ω de referencia donde el radio alcanza su tope. Se alinea con WAIT_LIMIT = 60
// del Core (el gradiente "llena" justo al borde de la derrota de la Fase 2).
const RADIUS_FULL_OMEGA = 60;

/**
 * Nivel de espera por ω (Req 7.1, 7.2). Umbrales crecientes:
 *  - `calm`  para `ω < 30`
 *  - `warn`  para `30 ≤ ω < 50`
 *  - `alert` para `ω ≥ 50`
 *
 * Monótono por construcción: a mayor ω el nivel nunca retrocede (Property 4).
 * Valores negativos o no finitos se tratan como `calm`.
 */
export function waitLevel(omega: number): WaitLevel {
  if (!Number.isFinite(omega) || omega < WARN_THRESHOLD) return 'calm';
  if (omega < ALERT_THRESHOLD) return 'warn';
  return 'alert';
}

/**
 * Radio del adorno de espera por ω (Req 7.1), monótono NO decreciente y acotado
 * en `[MIN_RADIUS, MAX_RADIUS] = [3, 8]`.
 *
 * Crece linealmente desde `MIN_RADIUS` en `ω ≤ 0` hasta `MAX_RADIUS` en
 * `ω ≥ RADIUS_FULL_OMEGA (60)`, y se mantiene en el tope para `ω` mayores. Al
 * clamp la fracción a `[0, 1]` el radio queda siempre dentro de los límites y
 * nunca decrece al aumentar ω. Entradas no finitas → `MIN_RADIUS`.
 */
export function waitRadius(omega: number): number {
  if (!Number.isFinite(omega)) return MIN_RADIUS;
  const fraction = clamp01(omega / RADIUS_FULL_OMEGA);
  return MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * fraction;
}

// =============================================================================
// Mayor ω del HUD (Req 7.3)
// =============================================================================

/**
 * Mayor ω entre los Pasajeros en estado `'waiting'` (Req 7.3). Devuelve 0 si no
 * hay ninguno esperando. Los Pasajeros que no están `'waiting'` se ignoran
 * (Property 5). Acepta cualquier objeto con `{ omega, status }`.
 */
export function maxOmega(
  passengers: ReadonlyArray<{ omega: number; status: string }>,
): number {
  let max = 0;
  for (const p of passengers) {
    if (p.status === 'waiting' && p.omega > max) max = p.omega;
  }
  return max;
}

// --- Interno ---------------------------------------------------------------

/** Satura un número al intervalo [0, 1]. */
function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

// ui/useBusInterpolation.ts — Hook de React para Buses interpolados (Task 5.1).
//
// Feature: transmigraph-partida. Requisitos: 5.1, 5.2, 5.3, 5.4, 9.4.
//
// Desviación menor justificada respecto a la tarea 5.1: el plan proponía ubicar
// este hook en `src/ui/matchFormat.ts`, pero ese módulo es de helpers PUROS
// (sin React) cubierto por property-based tests. Para no mezclar un hook con
// efecto/estado (`useRef`/`useEffect`) dentro de un módulo puro, el hook vive en
// este archivo NUEVO e IMPORTA `busScreenPosition` y `lerpPoint` desde
// `./matchFormat`. Así `matchFormat.ts` sigue siendo puro y testeable por
// propiedades.
//
// Responsabilidad: convertir los `SimBus` del Core (`state.buses`) a `BusView[]`
// con posición de pantalla SUAVIZADA frame a frame (interpolación OBLIGATORIA,
// decisión del usuario). El hook NO contiene lógica de juego ni muta el
// `GameState`: solo LEE el estado y mantiene su propio `ref` con la última
// posición dibujada por Bus.
//
// Nota de diseño (reglas de lint `react-hooks/refs` y `react-hooks/set-state-in-effect`):
// leer/escribir un `ref` durante el render, y llamar a `setState` de forma
// síncrona en el cuerpo de un efecto, están prohibidos. El suavizado necesita la
// posición dibujada del frame anterior (estado mutable persistente) y debe
// recalcularse por frame. Por eso el hook corre su PROPIO bucle de
// `requestAnimationFrame`: dentro del callback de rAF (fuera del render) se
// permite leer el `ref` y publicar el resultado con `setState`. Lee siempre las
// últimas `buses`/`map`/`lines` desde refs sincronizados en efectos, de modo que
// el bucle no se re-suscribe en cada frame de la partida.

import { useEffect, useRef, useState } from 'react'
import type { GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { SimBus } from '../core/sim/step'
import type { BusView } from './Board'
import { busScreenPosition, lerpPoint, type Point } from './matchFormat'

// Factor de suavizado fijo en (0, 1]: cada frame la posición dibujada se acerca
// esta fracción hacia la objetivo (0 = inmóvil, 1 = salto directo sin suavizar).
const SMOOTH = 0.3

/**
 * Convierte `buses` (`SimBus`) a `BusView[]` con posición de pantalla INTERPOLADA
 * (Req 5.1–5.4, 9.4).
 *
 * Por cada Bus:
 *  - Calcula la posición OBJETIVO con `busScreenPosition(bus, map)`. Si devuelve
 *    `null` (p. ej. una Estación de la Avenida no está en el mapa), el Bus se
 *    OMITE del resultado ese frame.
 *  - Mantiene en un `ref` la ÚLTIMA posición DIBUJADA por `bus.id` y la acerca a
 *    la objetivo con `lerpPoint(prevDrawn, target, SMOOTH)`. Un Bus nuevo (sin
 *    entrada previa) se inicializa DIRECTAMENTE en la objetivo (sin salto raro).
 *  - Resuelve `lineId = bus.line` y `color = lines.find(l => l.id === bus.line)?.color`;
 *    si no hay color, queda `undefined` (Board lo resuelve por `lineId`).
 *
 * Al final limpia del `ref` los ids de Buses que ya no existen, para no filtrar
 * memoria.
 *
 * NO muta `buses`, `map`, `lines` ni el `GameState`: solo lee y mantiene su `ref`.
 */
export function useBusInterpolation(
  buses: readonly SimBus[],
  map: GameMap,
  lines: readonly Line[],
): BusView[] {
  // Última posición DIBUJADA por id de Bus (persistente entre frames/renders).
  const drawnRef = useRef<Map<number, Point>>(new Map())
  // Último rumbo (grados) por id de Bus, para orientar la textura. Se conserva
  // cuando el Bus no se mueve (evita que la imagen gire bruscamente en reposo).
  const angleRef = useRef<Map<number, number>>(new Map())
  // Entradas vigentes leídas dentro del bucle de rAF sin re-suscribirlo.
  const busesRef = useRef<readonly SimBus[]>(buses)
  const mapRef = useRef<GameMap>(map)
  const linesRef = useRef<readonly Line[]>(lines)
  // Resultado publicado al render (posiciones ya suavizadas de este frame).
  const [views, setViews] = useState<BusView[]>([])

  // Sincronizar las entradas en refs (no durante el render; igual que useGameLoop).
  useEffect(() => {
    busesRef.current = buses
  }, [buses])
  useEffect(() => {
    mapRef.current = map
  }, [map])
  useEffect(() => {
    linesRef.current = lines
  }, [lines])

  // Bucle de interpolación propio: un frame de rAF avanza la posición dibujada
  // hacia la objetivo y publica el `BusView[]`. Se suscribe una sola vez.
  useEffect(() => {
    let frame = 0

    const tick = (): void => {
      const drawn = drawnRef.current
      const currentBuses = busesRef.current
      const currentMap = mapRef.current
      const currentLines = linesRef.current
      const next: BusView[] = []
      // Ids vistos este frame, para limpiar luego los Buses que ya no existen.
      const seen = new Set<number>()
      const angles = angleRef.current

      for (const bus of currentBuses) {
        const target = busScreenPosition(bus, currentMap)
        // Estación ausente / Avenida sin peso definido: omitir el Bus este frame.
        if (target === null) continue

        const prev = drawn.get(bus.id)
        // Bus nuevo → arranca en la objetivo; si ya existía, suaviza hacia ella.
        const pos = prev === undefined ? target : lerpPoint(prev, target, SMOOTH)

        // Rumbo (grados) hacia la objetivo: la textura del Bus se orienta según
        // la dirección de avance. Si el desplazamiento es ~0 (en reposo) se
        // conserva el último rumbo para no girar bruscamente.
        const dx = target.x - pos.x
        const dy = target.y - pos.y
        let angle = angles.get(bus.id) ?? 0
        if (Math.hypot(dx, dy) > 0.01) {
          angle = (Math.atan2(dy, dx) * 180) / Math.PI
          angles.set(bus.id, angle)
        }

        drawn.set(bus.id, pos)
        seen.add(bus.id)

        const color = currentLines.find((l) => l.id === bus.line)?.color
        next.push({ id: bus.id, x: pos.x, y: pos.y, lineId: bus.line, color, angle })
      }

      // Limpieza: descartar las posiciones/rumbos de Buses que ya no existen.
      for (const id of drawn.keys()) {
        if (!seen.has(id)) {
          drawn.delete(id)
          angles.delete(id)
        }
      }

      setViews(next)
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return views
}

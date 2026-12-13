// ui/useAnimatedViewBox.ts — Interpolación gradual del viewBox del Tablero.
//
// Feature: partida-ajustes, Task 3.2 (Req 2.1, 2.2, 2.3, 2.5, 2.6).
//
// Hook PURO de presentación: recibe el Encuadre_de_Etapa OBJETIVO (una cadena
// "minX minY w h" que calcula `computeViewBox` sobre V_k completo) y devuelve el
// viewBox MOSTRADO, que se acerca al objetivo de forma gradual. Cuando el
// objetivo cambia, interpola los 4 componentes derivando el progreso del TIEMPO
// con una duración FIJA (ver `DURATION_MS`), independiente del frame-rate, vía
// `requestAnimationFrame`. Es SOLO visual: no toca `GameState` ni el conjunto
// revelado (Req 2.5).
//
// Comportamiento clave:
//   - Primer render: arranca directamente en el objetivo, sin interpolar (Req 2.6).
//   - Al cambiar el objetivo: `v = origen + (objetivo − origen) · clamp(elapsed/500, 0, 1)`
//     (con `elapsed/DURATION_MS`) por componente, monótono y acotado entre
//     origen y objetivo (Req 2.2).
//   - Al terminar (progreso 1) fija EXACTAMENTE el objetivo y detiene el rAF (Req 2.3).
//   - Sin `requestAnimationFrame` (p. ej. jsdom): fija el objetivo de inmediato.
//   - Limpia el rAF en el cleanup del `useEffect`.

import { useEffect, useRef, useState } from 'react'

/**
 * Duración fija de la interpolación del viewBox (ms). Feature mejoras-visual
 * (S8, Req 8.3): se eleva a 6000 ms para que el zoom coordinado con el revelado
 * de Estaciones sea un desplazamiento/acercamiento lento y fluido.
 */
const DURATION_MS = 6000

/** 4 componentes del viewBox: [minX, minY, w, h]. */
type ViewBoxTuple = [number, number, number, number]

/** Parsea "minX minY w h" a sus 4 números. Entrada siempre de `computeViewBox`. */
function parse(viewBox: string): ViewBoxTuple {
  const parts = viewBox.trim().split(/\s+/).map(Number)
  return [parts[0], parts[1], parts[2], parts[3]]
}

/** Serializa los 4 componentes de vuelta a la cadena "minX minY w h". */
function format(t: ViewBoxTuple): string {
  return `${t[0]} ${t[1]} ${t[2]} ${t[3]}`
}

/** ¿`requestAnimationFrame` está disponible en este entorno? (jsdom no lo trae). */
function hasRaf(): boolean {
  return typeof requestAnimationFrame === 'function'
}

/**
 * Interpola el viewBox mostrado hacia `target` (los 4 números "minX minY w h")
 * con duración fija (`DURATION_MS`). Devuelve la cadena del viewBox vigente.
 */
export function useAnimatedViewBox(target: string): string {
  // viewBox MOSTRADO (lo que se dibuja). En el primer render arranca en el
  // objetivo, sin interpolar (Req 2.6).
  const [shown, setShown] = useState<string>(target)

  // Último objetivo YA procesado por el efecto, para detectar cambios reales del
  // objetivo sin re-disparar la animación en cada re-render con el mismo target.
  const lastTargetRef = useRef<string>(target)

  // Degradación sin rAF (jsdom): se fija el objetivo DURANTE el render (patrón
  // soportado por React para ajustar estado derivado de props), evitando un
  // setState dentro del efecto. Con rAF, la interpolación la hace el efecto.
  if (!hasRaf() && target !== shown) {
    setShown(target)
  }

  useEffect(() => {
    // Sin rAF no hay animación que agendar (ya se fijó el objetivo en render).
    if (!hasRaf()) return
    // Mismo objetivo que la última vez: nada que animar.
    if (target === lastTargetRef.current) return
    lastTargetRef.current = target

    const to = parse(target)

    // Origen = viewBox mostrado en el momento del cambio de objetivo.
    const from = parse(shown)
    const start = performance.now()
    let rafId = 0

    const tick = (now: number): void => {
      const progress = Math.min(Math.max((now - start) / DURATION_MS, 0), 1)
      const current: ViewBoxTuple = [
        from[0] + (to[0] - from[0]) * progress,
        from[1] + (to[1] - from[1]) * progress,
        from[2] + (to[2] - from[2]) * progress,
        from[3] + (to[3] - from[3]) * progress,
      ]
      if (progress >= 1) {
        // Al terminar, fija EXACTAMENTE el objetivo (Req 2.3).
        setShown(target)
        return
      }
      setShown(format(current))
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)

    // Cleanup: detiene el bucle de rAF para no dejarlo colgando (Req 2.5).
    return () => {
      cancelAnimationFrame(rafId)
    }
    // `shown` se lee como ORIGEN al iniciar la animación; no debe reactivar el
    // efecto (si lo hiciera, cada frame reiniciaría la interpolación). El efecto
    // solo debe correr cuando cambia `target`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  return shown
}

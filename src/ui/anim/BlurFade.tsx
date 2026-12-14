// ui/anim/BlurFade.tsx — Entrada con desenfoque + desvanecido + deslizamiento.
//
// Feature: animaciones. Componente ORIGINAL de presentación (no copiado de
// ninguna librería): envuelve a sus hijos y los anima al montar, de abajo hacia
// arriba con un leve blur que se disipa. Pensado para entradas escalonadas del
// menú y pantallas. Respeta `prefers-reduced-motion`: si el usuario reduce la
// animación, aparece sin transición (mismo nodo `motion.div`, sin animar).

import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import type { JSX, ReactNode } from 'react'

export interface BlurFadeProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode
  /** Retardo en segundos antes de arrancar (para escalonar varios). */
  delay?: number
  /** Duración en segundos. */
  duration?: number
  /** Desplazamiento vertical inicial en px (positivo = entra desde abajo). */
  offsetY?: number
}

export function BlurFade({
  children,
  delay = 0,
  duration = 0.5,
  offsetY = 14,
  ...rest
}: BlurFadeProps): JSX.Element {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: offsetY, filter: 'blur(8px)' }}
      animate={reduce ? undefined : { opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={reduce ? undefined : { delay, duration, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export default BlurFade
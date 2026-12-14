// ui/anim/ShimmerButton.tsx — Botón con brillo que lo recorre + hover premium.
//
// Feature: animaciones. Componente ORIGINAL: un botón con un reflejo tenue que
// recorre su superficie (animación CSS `tg-shimmer`) y un leve realce al pasar
// el cursor (escala + glow), hecho con `motion` para el hover/tap. Respeta el
// tema negro/blanco y `prefers-reduced-motion` (el shimmer se apaga por CSS).

import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import type { JSX, ReactNode } from 'react'

export interface ShimmerButtonProps extends HTMLMotionProps<'button'> {
  children: ReactNode
}

export function ShimmerButton({
  children,
  className,
  ...rest
}: ShimmerButtonProps): JSX.Element {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type="button"
      className={`tg-shimmer-btn${className ? ' ' + className : ''}`}
      whileHover={reduce ? undefined : { scale: 1.04 }}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
      {...rest}
    >
      <span className="tg-shimmer-btn-shine" aria-hidden="true" />
      <span className="tg-shimmer-btn-label">{children}</span>
    </motion.button>
  )
}

export default ShimmerButton
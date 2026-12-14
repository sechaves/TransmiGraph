// ui/anim/GradientText.tsx — Texto con gradiente que se desplaza lentamente.
//
// Feature: animaciones. Componente ORIGINAL: pinta el texto con un gradiente
// (blanco → gris → blanco por defecto, acorde al tema) recortado al relleno del
// texto, y anima la posición del gradiente para un brillo sutil que recorre las
// letras. El movimiento se hace con una animación CSS declarada en app.css
// (`tg-gradient-text`), que respeta `prefers-reduced-motion` desde el CSS.

import type { CSSProperties, JSX, ReactNode } from 'react'

export interface GradientTextProps {
  children: ReactNode
  className?: string
  /** Colores del gradiente (de 2 en adelante). Por defecto tonos del tema. */
  colors?: readonly string[]
  /** Segundos que tarda el gradiente en recorrer un ciclo. */
  speedSeconds?: number
}

export function GradientText({
  children,
  className,
  colors = ['#ffffff', '#8a8a8a', '#ffffff'],
  speedSeconds = 6,
}: GradientTextProps): JSX.Element {
  const style: CSSProperties = {
    backgroundImage: `linear-gradient(90deg, ${colors.join(', ')})`,
    // 200% para que el desplazamiento del fondo tenga recorrido.
    backgroundSize: '200% auto',
    animationDuration: `${speedSeconds}s`,
  }
  return (
    <span className={`tg-gradient-text${className ? ' ' + className : ''}`} style={style}>
      {children}
    </span>
  )
}

export default GradientText
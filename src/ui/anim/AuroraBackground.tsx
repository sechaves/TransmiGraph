// ui/anim/AuroraBackground.tsx — Fondo con un resplandor que se desplaza lento.
//
// Feature: animaciones. Componente ORIGINAL: una capa de fondo (detrás del
// contenido) con dos manchas de luz muy tenues (blanco translúcido) que se
// mueven despacio, dando un dinamismo sutil al menú SIN romper el minimalismo
// negro. Es puramente decorativo (`aria-hidden`) y se apaga con
// `prefers-reduced-motion` desde el CSS (`tg-aurora`).

import type { JSX } from 'react'

export function AuroraBackground(): JSX.Element {
  return (
    <div className="tg-aurora" aria-hidden="true">
      <span className="tg-aurora-blob tg-aurora-blob--a" />
      <span className="tg-aurora-blob tg-aurora-blob--b" />
    </div>
  )
}

export default AuroraBackground
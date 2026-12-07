// ui/Legend.tsx — Leyenda de Tipos de Estación (Req 4).
//
// La Leyenda explica al jugador nuevo las CINCO formas del conjunto
// T = { circle ●, square ■, triangle ▲, star ★, diamond ◆ } con su NOMBRE en
// español, y el objetivo de los Pasajeros: cada Pasajero quiere llegar a una
// Estación de un Tipo DISTINTO del de su Estación origen (Req 4.1, 4.2).
//
// Es un componente PRESENTACIONAL puro: no tiene lógica de juego. Reusa
// `StationShape` (shapes.tsx) para dibujar un pequeño SVG por cada Tipo, de
// modo que la forma de la Leyenda coincide exactamente con la del mapa.
//
// Accesibilidad (Req 4.4): la raíz es una lista (`role="list"`) con
// `aria-label` que la identifica como leyenda de Tipos; cada ítem es
// `role="listitem"` con su propio `aria-label`. Atributos `data-legend` y
// `data-legend-type` para las pruebas.
//
// Montaje (Req 4.3): se renderiza dentro del Modo_Juego (ver LineEditor), como
// una tarjeta discreta y COLAPSABLE en una esquina del mapa que no lo tapa.

import { useState } from 'react'
import type { JSX } from 'react'
import type { ShapeType } from '../core/map'
import { StationShape } from './shapes'

/** Tipo + nombre en español, en el orden canónico del conjunto T. */
interface LegendEntry {
  type: ShapeType
  name: string
}

const LEGEND_ENTRIES: readonly LegendEntry[] = [
  { type: 'circle', name: 'Círculo' },
  { type: 'square', name: 'Cuadrado' },
  { type: 'triangle', name: 'Triángulo' },
  { type: 'star', name: 'Estrella' },
  { type: 'diamond', name: 'Rombo' },
]

/** Texto que explica el objetivo de los Pasajeros (Req 4.2). */
const PASSENGER_GOAL_TEXT =
  'Cada pasajero quiere llegar a una estación de un tipo distinto al de su estación de origen.'

export interface LegendProps {
  /** Clase extra para posicionar la tarjeta desde el contenedor. */
  className?: string
  /** Si la leyenda arranca colapsada (por defecto abierta). */
  defaultCollapsed?: boolean
}

/**
 * Leyenda de Tipos de Estación. Lista las 5 formas con su nombre en español
 * reusando `StationShape`, más el texto del objetivo de los Pasajeros.
 */
export function Legend({
  className,
  defaultCollapsed = false,
}: LegendProps): JSX.Element {
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed)
  const rootClass = ['tg-legend', className].filter(Boolean).join(' ')

  return (
    <aside className={rootClass} data-legend>
      <div className="tg-legend-head">
        <span className="tg-legend-title" id="tg-legend-title">
          Tipos de estación
        </span>
        <button
          type="button"
          className="tg-btn tg-btn--ghost tg-legend-toggle"
          aria-expanded={!collapsed}
          aria-controls="tg-legend-body"
          data-legend-toggle
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? 'Mostrar' : 'Ocultar'}
        </button>
      </div>

      {!collapsed && (
        <div id="tg-legend-body" className="tg-legend-body">
          <ul
            className="tg-legend-list"
            role="list"
            aria-label="Leyenda de tipos de estación"
          >
            {LEGEND_ENTRIES.map(({ type, name }) => (
              <li
                key={type}
                role="listitem"
                className="tg-legend-item"
                data-legend-type={type}
                aria-label={`Tipo ${name}`}
              >
                <svg
                  className="tg-legend-glyph"
                  width={22}
                  height={22}
                  viewBox="0 0 22 22"
                  aria-hidden="true"
                  focusable="false"
                >
                  <StationShape
                    type={type}
                    cx={11}
                    cy={11}
                    r={8}
                    fill="var(--tg-text)"
                    stroke="var(--tg-accent)"
                    strokeWidth={1.5}
                  />
                </svg>
                <span className="tg-legend-name">{name}</span>
              </li>
            ))}
          </ul>
          <p className="tg-legend-goal" data-legend-goal>
            {PASSENGER_GOAL_TEXT}
          </p>
        </div>
      )}
    </aside>
  )
}

export default Legend

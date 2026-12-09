// ui/useLineDraw.ts — Gesto de trazado de Líneas para el Modo_Partida (Req 6.1).
//
// Hook PURO de interacción: traduce un gesto de arrastre con el ratón
// (presionar sobre una Estación → soltar sobre otra) en un único `LineEdit` de
// tipo `create`, que emite por el callback `onEdit`. El hook NO muta Líneas, NO
// valida Avenidas ni cupos y NO aplica la edición: de eso se encarga el Core
// (`editLines`/`step`) cuando MatchView encole el edit (Task 7.2).
//
// Es una versión MÍNIMA del gesto que ya implementa el `LineEditor` del
// Modo_Evaluación —que NO se toca—: para la Fase 1 basta con `create` de un par
// origen→destino. No hay encadenado/extend ni estado de "línea en construcción".
//
// Expone `ghostSegment` y `handlers` con exactamente las firmas que el `Board`
// ya acepta (coordenadas del MAPA; el Board convierte de pantalla a SVG).

import { useMemo, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GameMap } from '../core/map'
import type { LineEdit } from '../core/lines'

export interface LineDrawHandlers {
  onStationPointerDown: (id: number, e: ReactPointerEvent) => void
  onBoardPointerMove: (p: { x: number; y: number }, e: ReactPointerEvent) => void
  onBoardPointerUp: (hit: { stationId: number | null }, e: ReactPointerEvent) => void
}

export interface UseLineDraw {
  ghostSegment: { from: { x: number; y: number }; to: { x: number; y: number } } | null
  handlers: LineDrawHandlers
}

// Estado interno del Arrastre en curso: la Estación de origen y la posición
// actual del cursor en coordenadas del MAPA. `null` cuando no hay gesto activo.
interface DragState {
  originStation: number
  cursor: { x: number; y: number }
}

export function useLineDraw(map: GameMap, onEdit: (edit: LineEdit) => void): UseLineDraw {
  const [drag, setDrag] = useState<DragState | null>(null)

  // Presionar sobre una Estación inicia el Arrastre. Solo ratón: en táctil/lápiz
  // no se traza (el gesto se reserva para desplazar/zoom del lienzo).
  const onStationPointerDown = (id: number, e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    const origin = map.stations.get(id)
    if (origin === undefined) return
    setDrag({ originStation: id, cursor: { x: origin.x, y: origin.y } })
  }

  // Mover el puntero sobre el Board actualiza el cursor del fantasma. `p` ya
  // viene en coordenadas del MAPA desde el Board.
  const onBoardPointerMove = (p: { x: number; y: number }): void => {
    if (drag === null) return
    setDrag({ ...drag, cursor: p })
  }

  // Soltar sobre una Estación distinta del origen emite un `create` con el par
  // origen→destino. Soltar fuera de toda Estación o sobre el propio origen
  // CANCELA el gesto sin emitir nada.
  const onBoardPointerUp = (hit: { stationId: number | null }): void => {
    if (drag === null) return
    const dest = hit.stationId
    if (dest === null || dest === drag.originStation) {
      setDrag(null)
      return
    }
    onEdit({ type: 'create', stations: [drag.originStation, dest] })
    setDrag(null)
  }

  // Segmento fantasma: del centro de la Estación de origen al cursor actual.
  // `null` si no hay gesto o si la Estación de origen ya no existe en el mapa.
  const ghostSegment = useMemo(() => {
    if (drag === null) return null
    const origin = map.stations.get(drag.originStation)
    if (origin === undefined) return null
    return { from: { x: origin.x, y: origin.y }, to: drag.cursor }
  }, [drag, map])

  return {
    ghostSegment,
    handlers: { onStationPointerDown, onBoardPointerMove, onBoardPointerUp },
  }
}

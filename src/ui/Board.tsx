// ui/Board.tsx — Tablero SVG presentacional (Req 12, 16.9).
//
// Board es PURO de presentación: dibuja exactamente lo que recibe por props y
// no contiene interacción de edición (eso es LineEditor, Task 10) ni lógica de
// juego (simulación, Task 11). A partir de `map` y `stage` (la Etapa k) dibuja:
//
//   - Las Estaciones de V_k = `map.visibleAt(stage)` con una FORMA por Tipo
//     (●■▲★◆) (Req 12.2, 12.3).
//   - Las Avenidas con AMBOS extremos en V_k, en gris claro (Req 12.2, 12.4).
//   - Las Líneas del jugador (`lines`) a lo largo de `line.stations`, cada una
//     con su `color` (Req 12.5). Las Líneas_en_Retirada se dibujan con trazo
//     punteado (Req 16.18); ver `retiringLineIds` abajo.
//   - Los Buses (`buses`, Modo_Partida) con el color de su Línea (Req 16.9).
//
// Los tipos del Core se importan SOLO como `import type` para no cargar lógica
// del Core en el bundle de la UI ni al revés.

import type { JSX, PointerEvent as ReactPointerEvent } from 'react'
import type { GameMap, StationData, ShapeType } from '../core/map'
import type { Line } from '../core/expanded'
import type { Passenger } from '../core/passengers'
import type { LineSegmentGrab } from './useLineDraw'
import { StationShape } from './shapes'
import { waitingSymbols } from './passengerSymbols'
import { computeLineOffsets } from './lineOffsets'
import { waitLevel, waitRadius } from './matchFormat'
import { computeViewBox } from './viewBox'
import {
  bezierControlPoint,
  bezierDesvio,
  nearestInterferingStation,
} from './bezierDesvio'

/**
 * Bus mínimo para el render (Req 16.9). La simulación (Task 11) producirá estos
 * datos; aquí solo se dibujan. `color` es el color de la Línea del Bus; si no
 * se pasa, Board lo resuelve a partir de `lineId` y `lines`.
 */
export interface BusView {
  id: number
  x: number
  y: number
  lineId: number
  color?: string
  /** Rumbo del Bus en grados (0 = hacia la derecha), para orientar la textura. */
  angle?: number
}

/**
 * Camino_Óptimo de un Pasajero (resultado de `evaluate`). Es una secuencia de
 * ids de Estación en G[V_k] (Task 10.3). Board solo lo RESALTA; no lo calcula.
 */
export interface OptimalPathView {
  /** id del Pasajero al que pertenece el camino (clave de render). */
  passengerId: number
  /** Secuencia de ids de Estación de origen a destino del Tipo buscado. */
  path: readonly number[]
}

export interface BoardProps {
  /** Mapa ya validado por `loadMap`. */
  map: GameMap
  /** Etapa k: Board dibuja EXACTAMENTE V_k = `map.visibleAt(stage)` (Req 12.2, 12.6). */
  stage: number
  /**
   * Revelado progresivo ESTACIÓN POR ESTACIÓN (Modo_Partida). ADITIVO y SOLO
   * VISUAL: si se pasa, Board dibuja únicamente las Estaciones de V_k cuyo id
   * esté en este conjunto (y las Avenidas/Símbolos cuyos extremos/orígenes
   * también lo estén), de modo que la UI pueda hacerlas aparecer de a una. NO
   * cambia el modelo (V_k, evaluate siguen iguales): el `viewBox` se calcula
   * con V_k COMPLETO para que el encuadre no salte mientras aparecen. Si no se
   * pasa, Board dibuja V_k entero como antes (sin cambio de API).
   */
  revealedStationIds?: ReadonlySet<number>
  /** Líneas del jugador a dibujar en color (Req 12.5). Opcional. */
  lines?: readonly Line[]
  /**
   * Caminos_Óptimos a resaltar sobre el Board (Task 10.3, Req 18.3). Se dibujan
   * en una capa propia `data-layer="optimal"` por encima de las Avenidas, con
   * trazo destacado y punteado para distinguirlos de las Líneas del jugador.
   * Opcional: si no se pasa, la capa queda vacía y la API no cambia.
   */
  optimalPaths?: readonly OptimalPathView[]
  /**
   * Ruta_Jugador a resaltar sobre el Board (Task 5.5, Req 5.5). Secuencia de
   * ids de Estación proyectada desde H por `playerPathToType`. Se dibuja en una
   * capa propia `data-layer="player-route"` con un color/estilo DISTINTO del de
   * la Ruta_Óptima (trazo continuo y grueso frente al punteado naranja), para
   * que ambas rutas se distingan a simple vista. ADITIVA: si no se pasa (o es
   * `null`/vacía), la capa queda vacía y la API no cambia.
   */
  playerPath?: readonly number[] | null
  /**
   * Ids de Líneas_en_Retirada: se dibujan con trazo punteado (Req 16.18).
   * Alternativamente, una Línea puede marcarse con `retiring: true` en el
   * propio objeto (ver `isRetiring`). Cualquiera de las dos marcas basta.
   */
  retiringLineIds?: readonly number[]
  /** Buses a dibujar en Modo_Partida con el color de su Línea (Req 16.9). Opcional. */
  buses?: readonly BusView[]
  /**
   * Pasajeros A BORDO por Bus (feature edicion-partida, Fase 3 — arreglo visual
   * del transbordo). ADITIVA y SOLO VISUAL: mapa `busId → tipos destino de los
   * Pasajeros que viajan en ese Bus`. Si se pasa, Board dibuja, junto al
   * rectángulo de cada Bus con Pasajeros, pequeños Símbolos (uno por Pasajero,
   * con un tope visual) para que se VEA viajando a bordo. Si no se pasa, los
   * Buses se dibujan como antes (sin cambio de API). No toca la simulación.
   */
  onboardByBus?: ReadonlyMap<number, readonly ShapeType[]>
  /**
   * Pasajeros en espera a representar como Símbolos_de_Pasajero junto a su
   * Estación origen (Req 5.1, 5.2). ADITIVA: si no se pasa, no se dibuja nada y
   * la API no cambia. Board agrupa por (origin, type) con `waitingSymbols` y
   * dibuja un `StationShape` pequeño por grupo cuyo origen esté en V_k; si un
   * grupo tiene más de un Pasajero, muestra el conteo al lado. Los Pasajeros los
   * genera el Core a partir de la Semilla; aquí solo se dibujan.
   */
  passengers?: readonly Passenger[]
  /**
   * Indicador_de_Espera_Por_Pasajero (Task 6.1, Req 7.1, 7.2, 7.5, 10.1). Mapa
   * de id de Estación origen → MAYOR ω (segundos de espera) de los Pasajeros
   * 'waiting' en esa Estación. ADITIVA: si no se pasa (o no tiene valor para un
   * origen), NO se dibuja ningún adorno y el render es idéntico al actual.
   *
   * Para cada Símbolo de Pasajero cuyo origen tenga un ω aquí, Board dibuja
   * DETRÁS del `StationShape` un círculo de adorno cuyo radio sale de
   * `waitRadius(ω)` y cuyo color sale de `waitLevel(ω)` (verde→ámbar→rojo). Es
   * SOLO visual: superar 60 s NO declara derrota ni cambia el estado (Fase 2).
   */
  omegaByOrigin?: ReadonlyMap<number, number>
  /** Etiqueta accesible del SVG. */
  ariaLabel?: string
  /** Si se pasa, al hacer clic en una Estación del mapa se invoca con su id. */
  onStationClick?: (id: number) => void
  /** Ids de Estaciones a resaltar (p. ej. el trazo pendiente). Opcional. */
  highlightStationIds?: readonly number[]
  /**
   * Ids de Estaciones_Inalcanzables a resaltar tras evaluar (Task 6.1, Req 6.1,
   * 6.3, 6.4). Son los orígenes cuyos Pasajeros no pueden llegar a su Tipo
   * destino θ en la red del jugador (d_H = ∞). Se dibujan en una capa propia
   * `data-layer="unreachable"` con un estilo VISUALMENTE DISTINTO del de la
   * Ruta_Óptima (naranja punteado): un halo rojo con un aspa. ADITIVA: si no se
   * pasa o está vacía, la capa queda vacía y no se dibuja ningún resaltado
   * (Req 6.4).
   */
  unreachableStationIds?: readonly number[]
  /**
   * Arrastre (Task 3.1, Req 2.2, 2.7). Estas props son ADITIVAS: si no se pasan,
   * el Board se comporta igual que antes. La LÓGICA de crear/extender Líneas vive
   * en el LineEditor (Task 3.2); el Board solo EXPONE los eventos y dibuja el
   * `ghostSegment`.
   *
   * Se dispara al presionar el puntero sobre una Estación (origen del Arrastre).
   */
  onStationPointerDown?: (id: number, e: ReactPointerEvent) => void
  /**
   * Se dispara al mover el puntero sobre el Board; `p` está en coordenadas del
   * MAPA (espacio del SVG, no de pantalla), listas para dibujar el fantasma.
   */
  onBoardPointerMove?: (p: { x: number; y: number }, e: ReactPointerEvent) => void
  /**
   * Se dispara al soltar el puntero sobre el Board; `hit.stationId` es la Estación
   * bajo el cursor (el `[data-station-id]` más cercano al `event.target`) o `null`
   * si se soltó fuera de toda Estación.
   */
  onBoardPointerUp?: (hit: { stationId: number | null }, e: ReactPointerEvent) => void
  /**
   * Segmento "fantasma" a dibujar durante el Arrastre (Req 2.2). Coordenadas del
   * MAPA. Si es `null`/ausente, la capa `data-layer="ghost"` queda vacía.
   */
  ghostSegment?: { from: { x: number; y: number }; to: { x: number; y: number } } | null
  /**
   * Fantasma del Gesto_de_Trazado del Modo_Partida como POLILÍNEA (feature
   * partida-trazado, Req 5.2). Coordenadas del MAPA. ADITIVA: si se pasa, la
   * capa `data-layer="ghost"` dibuja un `<polyline>` (fill none, trazo
   * discontinuo) por estos puntos; si no, la capa usa el `ghostSegment` simple
   * del Modo_Evaluación (ambas rutas coexisten sin interferir). Si ambas son
   * nulas/ausentes, la capa queda vacía.
   */
  ghostPolyline?: { points: { x: number; y: number }[] } | null
  /**
   * Estación_Candidata a resaltar bajo el cursor durante el Gesto_de_Trazado
   * (Req 6.2). ADITIVA: si se pasa, la capa `data-layer="candidate"` dibuja un
   * halo propio sobre esa Estación, VISUALMENTE DISTINTO del halo ámbar de
   * `highlightStationIds` (azul con menor opacidad). Si es `null`/ausente, no se
   * resalta nada.
   */
  candidateStationId?: number | null
  /**
   * Agarre de un Tramo (Req 2, D6). ADITIVA: si se pasa, el Board dibuja la capa
   * `data-layer="line-hit"` con un `<line>` TRANSPARENTE y ancho por cada Tramo
   * de cada Línea cuyos dos extremos sean Estaciones visibles, con
   * `data-line-id`/`data-seg-index`, situada DEBAJO de `data-layer="stations"` y
   * por encima de `data-layer="lines"`, y llama a este callback con
   * `{ lineId, index, a, b }` en `onPointerDown` (con `stopPropagation`, para que
   * el vértice tenga prioridad). Si no se pasa, la capa NO se dibuja.
   */
  onLineSegmentPointerDown?: (grab: LineSegmentGrab, e: ReactPointerEvent) => void
  /**
   * Id de la Línea en animación de confirmación de trazo (Req 7.1). ADITIVA: si
   * se pasa, el grupo `data-line-id` correspondiente recibe la clase
   * `tg-line-confirming` y `data-confirming="true"` para disparar la transición
   * CSS (≤400ms). Si es `null`/ausente, ningún grupo lleva la marca.
   */
  confirmingLineId?: number | null
  /**
   * Id de la Línea SELECCIONADA en el Modo_Partida (feature edicion-partida,
   * Fase 2). ADITIVA y SOLO VISUAL: si se pasa, el grupo `data-line-id`
   * correspondiente se marca con `data-selected="true"` y se dibuja un trazo de
   * REALCE por DEBAJO de la Línea (más ancho, semitransparente) en SU PROPIO
   * color (`line.color`, derivado de `LINE_COLORS`), para que la selección se
   * vea sin introducir ningún color nuevo. Si es `null`/ausente, nada se marca.
   */
  selectedLineId?: number | null
  /**
   * Encuadre ya interpolado por la UI (Modo_Partida, Task 3.5). ADITIVA y SOLO
   * VISUAL: si se pasa, Board usa esta cadena como atributo `viewBox` del SVG en
   * lugar de `computeViewBox(stageStations)`; si no, calcula el encuadre de V_k
   * completo como hoy (API y comportamiento previos intactos). No cambia qué
   * Estaciones se dibujan (eso sigue dependiendo de `stage`/`revealedStationIds`).
   */
  viewBoxOverride?: string
  /**
   * Hover de Bus (feature mejoras-visual, Req 5.3-5.5). ADITIVAS: si no se
   * pasan, el Board se comporta igual que antes. Al entrar/salir el puntero del
   * `<rect>` de un Bus, Board invoca `onBusMouseEnter(bus.id)` / `onBusMouseLeave()`.
   * MatchView las usa para mostrar un `BusTooltip` con los Pasajeros a bordo.
   */
  onBusMouseEnter?: (id: number) => void
  onBusMouseLeave?: () => void
}

/** Línea con la marca opcional de retirada en el propio objeto. */
type LineWithRetiring = Line & { retiring?: boolean }

const LINE_WIDTH = 6 // grosor mínimo de las Líneas del jugador (Req 3.1)
const RETIRING_DASH = '6 6' // patrón punteado para Líneas_en_Retirada
// Realce de la Línea SELECCIONADA (edicion-partida, Fase 2): trazo por DEBAJO de
// la Línea, más ancho y semitransparente, en el PROPIO color de la Línea.
const SELECTED_HALO_WIDTH = LINE_WIDTH + 8
const SELECTED_HALO_OPACITY = 0.35
const GHOST_COLOR = '#9aa0a6' // gris tenue para el trazo fantasma del Arrastre
const GHOST_WIDTH = 4
const GHOST_DASH = '8 6' // discontinuo para distinguirlo de las Líneas
// Estación_Candidata del Gesto_de_Trazado (Req 6.2): halo AZUL semitransparente,
// distinto del ámbar de `highlightStationIds` (trazo pendiente del Modo_Evaluación).
const CANDIDATE_COLOR = '#1565c0'
const CANDIDATE_HALO_EXTRA = 8 // radio del halo = STATION_RADIUS + extra
const CANDIDATE_HALO_WIDTH = 3
const CANDIDATE_OPACITY = 0.7
// Hitbox de Tramo (Req 2, D6): línea transparente y ancha, solo para capturar
// el `pointerdown` sobre un Tramo sin alterar el aspecto de la Línea.
const SEGMENT_HIT_WIDTH = 16
const OPTIMAL_COLOR = '#ff8800' // naranja destacado para los Caminos_Óptimos
const OPTIMAL_WIDTH = 3
const OPTIMAL_DASH = '4 4' // punteado para diferenciarlos de las Líneas
// Ruta_Jugador (Task 5.5, Req 5.5): azul continuo y grueso, distinto del
// naranja punteado de la Ruta_Óptima para distinguir ambas a simple vista.
const PLAYER_ROUTE_COLOR = '#1565c0'
const PLAYER_ROUTE_WIDTH = 5
// Estación_Inalcanzable (Task 6.1, Req 6.3): halo ROJO con un aspa, DISTINTO
// del naranja punteado de la Ruta_Óptima y del ámbar del trazo pendiente.
const UNREACHABLE_COLOR = '#d32f2f'
const UNREACHABLE_HALO_WIDTH = 3
const UNREACHABLE_HALO_EXTRA = 7 // radio del halo = STATION_RADIUS + extra
const UNREACHABLE_CROSS_WIDTH = 2.5
const STATION_RADIUS = 10
// Paleta negro/blanco (Req 2.6): el relleno de la Estación usa el texto blanco
// (`--tg-text`) y el borde usa el borde sutil (`--tg-border`), ambos vía
// variables CSS para que el tema sea consistente y editable desde `app.css`.
const STATION_FILL = 'var(--tg-text)' // relleno blanco para contraste con el fondo negro (Req 2.6)
const STATION_STROKE = 'var(--tg-border)' // borde sutil del tema oscuro (Req 2.6)
const STATION_STROKE_WIDTH = 2
// Tamaño del Bus (Cuadritos). La textura del TransMilenio visto desde arriba es
// apaisada; el ancho hace que sobresalga un poco de la troncal (grosor ~6) y
// quede visible. El largo se aumentó un 60% (28 → 45) para un bus más estilizado.
const BUS_WIDTH = 18
const BUS_HEIGHT = 45
// Texturas del Bus por COLOR de troncal (TransMilenio desde arriba). Cada color
// de `LINE_COLORS` (ids 0-9) tiene su propia imagen en `public/buses/`, que Vite
// sirve en `/buses/<color>.png`. El Bus elige la textura según el color de su
// Línea; si el color no está en el mapa, cae a la textura roja por defecto.
// Las imágenes originales apuntan a la IZQUIERDA (ver BUS_IMAGE_BASE_ROTATION).
const BUS_IMAGE_BY_COLOR: Readonly<Record<string, string>> = {
  '#e6194b': '/buses/rojo.png',
  '#3cb44b': '/buses/verde.png',
  '#4363d8': '/buses/azul.png',
  '#f58231': '/buses/naranja.png',
  '#911eb4': '/buses/morado.png',
  '#42d4f4': '/buses/cian.png',
  '#f032e6': '/buses/magenta.png',
  '#bfef45': '/buses/lima.png',
  '#fabed4': '/buses/rosa.png',
  '#469990': '/buses/teal.png',
}
// Textura de reserva cuando el color del Bus no tiene imagen propia (p. ej.
// colores de la paleta fuera de los ids 0-9, o un color personalizado).
const BUS_IMAGE_FALLBACK = '/buses/rojo.png'
// Resuelve la textura de un Bus a partir del color de su Línea (normalizado a
// minúsculas para tolerar mayúsculas en el hex).
function busImageForColor(color: string): string {
  return BUS_IMAGE_BY_COLOR[color.toLowerCase()] ?? BUS_IMAGE_FALLBACK
}
// La imagen original mira a la IZQUIERDA; para que "adelante" sea el sentido de
// avance (ángulo 0 = derecha) hay que voltearla 180° al orientarla.
const BUS_IMAGE_BASE_ROTATION = 180
// Símbolos_de_Pasajero (Req 5.1): forma pequeña junto a la Estación origen.
const PASSENGER_RADIUS = 6 // radio pequeño para no tapar la Estación
const PASSENGER_OFFSET_X = STATION_RADIUS + PASSENGER_RADIUS + 2 // separación del centro
const PASSENGER_STEP = PASSENGER_RADIUS * 2 + 3 // paso vertical entre tipos en la misma Estación
const PASSENGER_FILL = '#fff3e0' // relleno claro propio del símbolo
const PASSENGER_STROKE = '#c75b00' // borde cálido para distinguirlo de la Estación
const PASSENGER_STROKE_WIDTH = 1.5
const PASSENGER_COUNT_FONT = 9
// Pasajeros a bordo dibujados sobre el Bus (edicion-partida, Fase 3): Símbolos
// aún más pequeños, apilados a la derecha del rectángulo del Bus, con un tope
// visual para no saturar; si hay más, un contador lo indica.
const ONBOARD_RADIUS = 3.5
const ONBOARD_MAX_SYMBOLS = 3
const ONBOARD_STEP = ONBOARD_RADIUS * 2 + 1.5
const ONBOARD_OFFSET_X = BUS_WIDTH / 2 + ONBOARD_RADIUS + 1
// Indicador_de_Espera_Por_Pasajero (Task 6.1, Req 7.1, 7.2): color por nivel de
// espera ω (verde→ámbar→rojo), con el radio de `waitRadius(ω)`. El adorno va
// DETRÁS del símbolo (menor opacidad) para que este siga legible.
const WAIT_COLOR_BY_LEVEL: Record<'calm' | 'warn' | 'alert', string> = {
  calm: '#2e7d32', // verde
  warn: '#f9a825', // ámbar
  alert: '#e4032e', // rojo
}
const WAIT_INDICATOR_OPACITY = 0.55

/** Decide si una Línea está en retirada según el prop o la marca del objeto. */
function isRetiring(
  line: LineWithRetiring,
  retiringLineIds: readonly number[] | undefined,
): boolean {
  if (line.retiring === true) return true
  return retiringLineIds?.includes(line.id) ?? false
}

/**
 * Convierte coords de pantalla (clientX, clientY) a coords del espacio del SVG,
 * reusando el MISMO patrón robusto del MapEditor: la matriz de pantalla del SVG
 * (`getScreenCTM`) respeta el viewBox y el `preserveAspectRatio` (incluidas las
 * bandas de centrado), de modo que la posición cae justo bajo el cursor.
 * Fallback: si `getScreenCTM`/`createSVGPoint` no están disponibles (p. ej.
 * jsdom en las pruebas), se usa el rectángulo del elemento mapeado sobre el
 * viewBox real del SVG.
 */
function clientToSvg(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
  if (ctm !== null && typeof svg.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const mapped = pt.matrixTransform(ctm.inverse())
    return { x: mapped.x, y: mapped.y }
  }
  // Fallback sin CTM: mapear el rect de pantalla al viewBox declarado del SVG.
  const rect = svg.getBoundingClientRect()
  const vb = svg.viewBox?.baseVal
  const vbX = vb?.x ?? 0
  const vbY = vb?.y ?? 0
  const vbW = vb?.width || rect.width || 1
  const vbH = vb?.height || rect.height || 1
  const width = rect.width || vbW
  const height = rect.height || vbH
  const x = vbX + ((clientX - rect.left) / width) * vbW
  const y = vbY + ((clientY - rect.top) / height) * vbH
  return { x, y }
}

/**
 * Resuelve la Estación bajo un evento de puntero: busca el ancestro (o el propio
 * target) con `[data-station-id]` y devuelve su id, o `null` si no cae sobre
 * ninguna Estación. Usa `closest` para que también funcione al soltar sobre la
 * forma interna de la Estación.
 */
function resolveStationId(target: EventTarget | null): number | null {
  if (!(target instanceof Element)) return null
  const el = target.closest('[data-station-id]')
  if (el === null) return null
  const raw = el.getAttribute('data-station-id')
  if (raw === null) return null
  const id = Number(raw)
  return Number.isNaN(id) ? null : id
}

export function Board({
  map,
  stage,
  revealedStationIds,
  lines,
  optimalPaths,
  playerPath,
  retiringLineIds,
  buses,
  onboardByBus,
  passengers,
  omegaByOrigin,
  ariaLabel = 'Mapa de la red de transporte',
  onStationClick,
  highlightStationIds,
  unreachableStationIds,
  onStationPointerDown,
  onBoardPointerMove,
  onBoardPointerUp,
  ghostSegment,
  ghostPolyline,
  candidateStationId,
  onLineSegmentPointerDown,
  confirmingLineId,
  selectedLineId,
  viewBoxOverride,
  onBusMouseEnter,
  onBusMouseLeave,
}: BoardProps): JSX.Element {
  // V_k COMPLETO de la etapa (Req 12.2, 12.6). Se usa para el `viewBox` (encuadre
  // estable que no salta mientras aparecen las Estaciones).
  const stageStations = map.visibleAt(stage)
  // Estaciones realmente DIBUJADAS: V_k filtrado por el revelado progresivo
  // estación-por-estación si `revealedStationIds` viene (ADITIVO, solo visual);
  // si no, es V_k entero (comportamiento previo intacto).
  const visible =
    revealedStationIds === undefined
      ? stageStations
      : stageStations.filter((s) => revealedStationIds.has(s.id))
  // Conjunto de ids dibujados para filtrar Avenidas/Símbolos_de_Pasajero: solo
  // se dibujan los de orígenes/extremos ya revelados.
  const visibleIds = new Set(visible.map((s) => s.id))

  const pos = (id: number): StationData | undefined => map.stations.get(id)

  // Offsets perpendiculares por (tramo, línea) para separar Líneas que comparten
  // un Tramo_Compartido (Task 7.1/7.2, Req 7.1–7.4). Puro y determinista; si un
  // tramo lo recorre una sola Línea su offset es 0 (se dibuja igual que antes).
  const lineOffsets = computeLineOffsets(lines ?? [])

  // Resolución de color de un Bus: usa el propio `color` o lo busca por lineId.
  const lineColor = (lineId: number): string | undefined =>
    lines?.find((l) => l.id === lineId)?.color

  // Handlers de Arrastre en el lienzo (Task 3.1, Req 2.2). Solo se conectan si
  // el handler respectivo está presente, para no alterar el comportamiento.
  const handleBoardPointerMove =
    onBoardPointerMove === undefined
      ? undefined
      : (e: ReactPointerEvent<SVGSVGElement>): void => {
          const svg = e.currentTarget
          const p = clientToSvg(svg, e.clientX, e.clientY)
          onBoardPointerMove(p, e)
        }

  const handleBoardPointerUp =
    onBoardPointerUp === undefined
      ? undefined
      : (e: ReactPointerEvent<SVGSVGElement>): void => {
          const stationId = resolveStationId(e.target)
          onBoardPointerUp({ stationId }, e)
        }

  // viewBox efectivo del SVG: override interpolado por la UI o el encuadre de
  // V_k completo. Se usa también para dimensionar el <rect> de fondo negro
  // (Req 2.5) de modo que cubra exactamente el área visible del tablero.
  const viewBox = viewBoxOverride ?? computeViewBox(stageStations)
  const [bgX, bgY, bgW, bgH] = viewBox.split(/\s+/).map(Number)
  const bgOk =
    Number.isFinite(bgX) &&
    Number.isFinite(bgY) &&
    Number.isFinite(bgW) &&
    Number.isFinite(bgH)

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      width="100%"
      height="100%"
      data-stage={stage}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={handleBoardPointerUp}
    >
      {/* Fondo negro del tablero (Req 2.5): rectángulo que cubre todo el viewBox
          con el color de fondo del tema (`--tg-bg`). Es el PRIMER hijo del SVG
          para quedar por detrás de todas las capas. Solo visual; no captura
          eventos de puntero relevantes para la edición/partida. */}
      {bgOk && (
        <rect
          data-layer="background"
          x={bgX}
          y={bgY}
          width={bgW}
          height={bgH}
          fill="var(--tg-bg)"
        />
      )}
      {/* Caminos_Óptimos resaltados (Task 10.3, Req 18.3). Capa propia por
          encima de las Avenidas y por debajo de las Líneas del jugador. */}
      <g data-layer="optimal">
        {(optimalPaths ?? []).map((op) => {
          const segments: JSX.Element[] = []
          for (let i = 0; i + 1 < op.path.length; i++) {
            const a = pos(op.path[i])
            const b = pos(op.path[i + 1])
            if (a === undefined || b === undefined) continue
            segments.push(
              <line
                key={`op-${op.passengerId}-${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={OPTIMAL_COLOR}
                strokeWidth={OPTIMAL_WIDTH}
                strokeLinecap="round"
                strokeDasharray={OPTIMAL_DASH}
              />,
            )
          }
          return (
            <g key={`optimal-${op.passengerId}`} data-optimal-path={op.passengerId}>
              {segments}
            </g>
          )
        })}
      </g>

      {/* Ruta_Jugador resaltada (Task 5.5, Req 5.5). Capa propia por encima de
          la Ruta_Óptima, con un estilo DISTINTO (azul continuo y grueso) para
          distinguirla del naranja punteado de la óptima. Si `playerPath` es
          nulo/vacío o tiene un solo punto, la capa queda vacía. */}
      <g data-layer="player-route">
        {(() => {
          const path = playerPath ?? []
          const segments: JSX.Element[] = []
          for (let i = 0; i + 1 < path.length; i++) {
            const a = pos(path[i])
            const b = pos(path[i + 1])
            if (a === undefined || b === undefined) continue
            segments.push(
              <line
                key={`pr-${i}`}
                data-player-route-segment={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={PLAYER_ROUTE_COLOR}
                strokeWidth={PLAYER_ROUTE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />,
            )
          }
          return segments
        })()}
      </g>

      {/* Líneas del jugador — Req 12.5, 16.18, 3.1, 3.2, 7.1, 7.4.
          Cada Línea se recorre por TRAMOS (pares de Estaciones consecutivas, y el
          cierre si es ciclo). A cada tramo se le aplica el Offset_de_Línea
          perpendicular (Task 7.1) para que las Líneas que comparten un
          Tramo_Compartido no se tapen (Req 7.1); el color propio de la Línea se
          conserva en todos sus tramos (Req 7.4). Si TODOS los tramos de la Línea
          tienen offset 0 (caso de una sola Línea por tramo), se dibuja como un
          ÚNICO <polyline> por los centros, igual que antes, con esquinas y
          extremos redondeados (estilo metro). Cuando hay offset, se dibuja por
          segmentos desplazados (con pequeñas discontinuidades admisibles en los
          vértices). Las Líneas_en_Retirada van punteadas en ambos casos. */}
      <g data-layer="lines">
        {(lines ?? []).map((raw) => {
          const line = raw as LineWithRetiring
          const retiring = isRetiring(line, retiringLineIds)
          const dash = retiring ? RETIRING_DASH : undefined
          // Secuencia de estaciones; si la Línea es ciclo, cerramos volviendo al inicio.
          const seq =
            line.closed && line.stations.length > 1
              ? [...line.stations, line.stations[0]]
              : line.stations
          // Centros de las Estaciones existentes de la secuencia.
          const centers = seq
            .map((id) => ({ id, s: pos(id) }))
            .filter((e): e is { id: number; s: StationData } => e.s !== undefined)

          // Estaciones VISIBLES ajenas a esta Línea: candidatas a interferir con
          // sus tramos (Req 9.1). Se excluyen las Estaciones que la propia Línea
          // recorre para que una Línea nunca se desvíe de sus propias paradas.
          const ownIds = new Set(line.stations)
          const interferers = visible.filter((s) => !ownIds.has(s.id))

          // Tramos consecutivos con su offset perpendicular por tramo y, para los
          // extremos ya desplazados por el offset, la Estación ajena más cercana
          // (si la hay a < 25 u.) que justifica un desvío Bézier (Req 9.1, 9.3).
          const segments = centers.slice(0, -1).map((from, i) => {
            const to = centers[i + 1]
            const offset = lineOffsets.offsetFor(from.id, to.id, line.id)
            // Extremos del tramo ya DESPLAZADOS por el offset perpendicular, para
            // que el desvío se calcule sobre el trazo realmente dibujado (Req 9).
            const dx = to.s.x - from.s.x
            const dy = to.s.y - from.s.y
            const len = Math.hypot(dx, dy)
            const nx = len === 0 ? 0 : -dy / len
            const ny = len === 0 ? 0 : dx / len
            const ox = nx * offset
            const oy = ny * offset
            const a = { x: from.s.x + ox, y: from.s.y + oy }
            const b = { x: to.s.x + ox, y: to.s.y + oy }
            const interfering = nearestInterferingStation(
              { ax: a.x, ay: a.y, bx: b.x, by: b.y },
              interferers,
            )
            return { from, to, offset, a, b, interfering }
          })
          const hasOffset = segments.some((seg) => seg.offset !== 0)
          const hasDesvio = segments.some((seg) => seg.interfering !== null)

          const commonStroke = {
            stroke: line.color,
            strokeWidth: LINE_WIDTH,
            strokeLinecap: 'round' as const,
            strokeLinejoin: 'round' as const,
            strokeDasharray: dash,
          }

          // Animación de confirmación de trazo (Req 7.1): el grupo de la Línea
          // que acaba de cambiar recibe la clase/atributo que dispara la
          // transición CSS (≤400ms). ADITIVO: sin `confirmingLineId`, nada cambia.
          const confirming = confirmingLineId != null && confirmingLineId === line.id
          const selected = selectedLineId != null && selectedLineId === line.id
          // Realce de selección (Fase 2): un <polyline> por los centros, por
          // DEBAJO del trazo real, más ancho y semitransparente en el color de
          // la Línea. SOLO visual; usa la paleta existente (line.color).
          const selectedHalo =
            selected && centers.length > 1 ? (
              <polyline
                data-selected-halo="true"
                points={centers.map(({ s }) => `${s.x},${s.y}`).join(' ')}
                fill="none"
                stroke={line.color}
                strokeWidth={SELECTED_HALO_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={SELECTED_HALO_OPACITY}
              />
            ) : null
          return (
            <g
              key={`line-${line.id}`}
              data-line-id={line.id}
              data-retiring={retiring ? 'true' : 'false'}
              data-confirming={confirming ? 'true' : undefined}
              data-selected={selected ? 'true' : undefined}
              className={confirming ? 'tg-line-confirming' : undefined}
            >
              {selectedHalo}
              {!hasOffset && !hasDesvio
                ? centers.length > 0 && (
                    // Camino rápido SIN offset NI desvío: un único <polyline> por
                    // los centros, idéntico al comportamiento previo (Req 9.2).
                    <polyline
                      points={centers.map(({ s }) => `${s.x},${s.y}`).join(' ')}
                      fill="none"
                      {...commonStroke}
                    />
                  )
                : segments.map((seg) => {
                    // Extremos del tramo ya desplazados por el offset (seg.a/seg.b).
                    if (seg.interfering !== null) {
                      // Hay una Estación ajena a < 25 u.: curvar el tramo con una
                      // Bézier cuadrática que la esquiva (Req 9.3). El control se
                      // calcula sobre los extremos YA desplazados por el offset.
                      const { cx, cy } = bezierControlPoint(
                        seg.a.x,
                        seg.a.y,
                        seg.b.x,
                        seg.b.y,
                        seg.interfering.x,
                        seg.interfering.y,
                      )
                      return (
                        <path
                          key={`seg-${seg.from.id}-${seg.to.id}`}
                          d={bezierDesvio(seg.a.x, seg.a.y, seg.b.x, seg.b.y, cx, cy)}
                          fill="none"
                          {...commonStroke}
                        />
                      )
                    }
                    // Sin interferencia: tramo recto (desplazado por el offset si lo hay).
                    return (
                      <line
                        key={`seg-${seg.from.id}-${seg.to.id}`}
                        x1={seg.a.x}
                        y1={seg.a.y}
                        x2={seg.b.x}
                        y2={seg.b.y}
                        {...commonStroke}
                      />
                    )
                  })}
            </g>
          )
        })}
      </g>

      {/* Hitboxes de Tramo (feature partida-trazado, Req 2, D6). Capa ADITIVA:
          solo se dibuja si llega `onLineSegmentPointerDown`. Va DEBAJO de
          `data-layer="stations"` y POR ENCIMA de `data-layer="lines"`, para que
          un `pointerdown` cerca de un vértice agarre la Estación (su capa usa
          stopPropagation) y no el Tramo. Cada `<line>` es transparente y ancha,
          lleva `data-line-id`/`data-seg-index` y, en `onPointerDown` (solo
          ratón), llama al callback con `{ lineId, index, a, b }` deteniendo la
          propagación. Solo se generan Tramos cuyos dos extremos sean Estaciones
          visibles; `index` es la posición del extremo derecho `b` (contrato de
          `insert` A—X—B). Los ciclos NO generan hitbox de cierre (el cierre no
          es un Tramo interior insertable). */}
      {onLineSegmentPointerDown !== undefined && (
        <g data-layer="line-hit">
          {(lines ?? []).flatMap((line) => {
            const seq = line.stations
            const hits: JSX.Element[] = []
            for (let i = 0; i + 1 < seq.length; i++) {
              const aId = seq[i]
              const bId = seq[i + 1]
              // Solo Tramos con ambos extremos visibles (Req 2, 6.5).
              if (!visibleIds.has(aId) || !visibleIds.has(bId)) continue
              const a = pos(aId)
              const b = pos(bId)
              if (a === undefined || b === undefined) continue
              const index = i + 1 // posición de `b` en line.stations (extremo derecho)
              hits.push(
                <line
                  key={`hit-${line.id}-${i}`}
                  data-line-id={line.id}
                  data-seg-index={index}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="transparent"
                  strokeWidth={SEGMENT_HIT_WIDTH}
                  strokeLinecap="round"
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(ev) => {
                    if (ev.pointerType !== 'mouse') return
                    ev.stopPropagation()
                    onLineSegmentPointerDown(
                      { lineId: line.id, index, a: aId, b: bId },
                      ev,
                    )
                  }}
                />,
              )
            }
            return hits
          })}
        </g>
      )}

      {/* Trazo fantasma del Arrastre. Capa por encima de las Líneas y por debajo
          de las Estaciones, para que el origen/destino bajo el cursor queden
          visibles. Dos rutas MUTUAMENTE EXCLUYENTES que coexisten sin interferir:
            - Modo_Partida (feature partida-trazado, Req 5.2): si llega
              `ghostPolyline` con ≥2 puntos, se dibuja un `<polyline>` por sus
              puntos (fill none, trazo discontinuo gris).
            - Modo_Evaluación (Task 3.1, Req 2.2): si en cambio llega
              `ghostSegment`, se dibuja la línea simple de siempre.
          Si ambas son nulas/ausentes, la capa va vacía. */}
      <g data-layer="ghost">
        {ghostPolyline != null && ghostPolyline.points.length >= 2 ? (
          <polyline
            data-ghost-polyline="true"
            points={ghostPolyline.points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={GHOST_COLOR}
            strokeWidth={GHOST_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={GHOST_DASH}
            opacity={0.7}
          />
        ) : (
          ghostSegment != null && (
            <line
              data-ghost-segment="true"
              x1={ghostSegment.from.x}
              y1={ghostSegment.from.y}
              x2={ghostSegment.to.x}
              y2={ghostSegment.to.y}
              stroke={GHOST_COLOR}
              strokeWidth={GHOST_WIDTH}
              strokeLinecap="round"
              strokeDasharray={GHOST_DASH}
              opacity={0.7}
            />
          )
        )}
      </g>

      {/* Resalte de la Estación_Candidata (feature partida-trazado, Req 6.2).
          Capa ADITIVA por encima del fantasma y por debajo de las Estaciones: un
          halo AZUL semitransparente sobre la Estación bajo el cursor, distinto
          del ámbar de `highlightStationIds`. Si `candidateStationId` es
          null/ausente o la Estación no es visible, la capa queda vacía. */}
      <g data-layer="candidate">
        {(() => {
          if (candidateStationId == null) return null
          if (!visibleIds.has(candidateStationId)) return null
          const s = pos(candidateStationId)
          if (s === undefined) return null
          return (
            <circle
              data-candidate-station={candidateStationId}
              cx={s.x}
              cy={s.y}
              r={STATION_RADIUS + CANDIDATE_HALO_EXTRA}
              fill="none"
              stroke={CANDIDATE_COLOR}
              strokeWidth={CANDIDATE_HALO_WIDTH}
              opacity={CANDIDATE_OPACITY}
            />
          )
        })()}
      </g>

      {/* Estaciones de V_k con forma por Tipo — Req 12.3 */}
      <g data-layer="stations">
        {visible.map((s) => {
          const highlighted = highlightStationIds?.includes(s.id) ?? false
          const clickable = onStationClick !== undefined
          return (
            <g
              key={`st-${s.id}`}
              data-station-id={s.id}
              data-type={s.type}
              data-stage-value={s.stage}
              role={clickable ? 'button' : undefined}
              aria-label={clickable ? `Estación ${s.id} (${s.type})` : undefined}
              style={
                clickable || onStationPointerDown !== undefined
                  ? { cursor: 'pointer' }
                  : undefined
              }
              onClick={
                clickable
                  ? (ev) => {
                      ev.stopPropagation()
                      onStationClick(s.id)
                    }
                  : undefined
              }
              onPointerDown={
                onStationPointerDown !== undefined
                  ? (ev) => {
                      // stopPropagation para distinguir del pointerdown del lienzo.
                      ev.stopPropagation()
                      onStationPointerDown(s.id, ev)
                    }
                  : undefined
              }
            >
              {highlighted && (
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={STATION_RADIUS + 6}
                  fill="none"
                  stroke="#f5a623"
                  strokeWidth={3}
                />
              )}
              <StationShape
                type={s.type}
                cx={s.x}
                cy={s.y}
                r={STATION_RADIUS}
                fill={STATION_FILL}
                stroke={STATION_STROKE}
                strokeWidth={STATION_STROKE_WIDTH}
              />
            </g>
          )
        })}
      </g>

      {/* Estaciones_Inalcanzables (Task 6.1, Req 6.1, 6.3, 6.4). Capa propia por
          encima de las Estaciones: un halo ROJO con un aspa, visualmente DISTINTO
          del naranja punteado de la Ruta_Óptima. Solo se dibujan los orígenes en
          V_k; si no hay ninguno, la capa queda vacía (Req 6.4). */}
      <g data-layer="unreachable">
        {(unreachableStationIds ?? [])
          .filter((id) => visibleIds.has(id))
          .map((id) => {
            const s = pos(id)
            if (s === undefined) return null
            const r = STATION_RADIUS + UNREACHABLE_HALO_EXTRA
            const d = r * 0.6 // media diagonal del aspa dentro del halo
            return (
              <g key={`unreach-${id}`} data-unreachable-station={id}>
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={r}
                  fill="none"
                  stroke={UNREACHABLE_COLOR}
                  strokeWidth={UNREACHABLE_HALO_WIDTH}
                />
                <line
                  x1={s.x - d}
                  y1={s.y - d}
                  x2={s.x + d}
                  y2={s.y + d}
                  stroke={UNREACHABLE_COLOR}
                  strokeWidth={UNREACHABLE_CROSS_WIDTH}
                  strokeLinecap="round"
                />
                <line
                  x1={s.x - d}
                  y1={s.y + d}
                  x2={s.x + d}
                  y2={s.y - d}
                  stroke={UNREACHABLE_COLOR}
                  strokeWidth={UNREACHABLE_CROSS_WIDTH}
                  strokeLinecap="round"
                />
              </g>
            )
          })}
      </g>

      {/* Símbolos_de_Pasajero (Req 5.1, 5.2). Capa por encima de las Estaciones.
          `waitingSymbols` agrupa por (origin, type); aquí solo dibujamos un
          StationShape pequeño por grupo cuyo origen esté en V_k, junto a la
          Estación. Si en una misma Estación hay varios Tipos, los apilamos en
          columna para que no se solapen. Si count>1, un <text> muestra el
          conteo. Aditiva: si no se pasa `passengers`, la capa va vacía. */}
      <g data-layer="passengers">
        {(() => {
          const symbols = waitingSymbols(passengers ?? []).filter((sym) =>
            visibleIds.has(sym.origin),
          )
          // Índice de apilamiento por Estación origen, para separar varios Tipos.
          const indexByOrigin = new Map<number, number>()
          const nodes: JSX.Element[] = []
          for (const sym of symbols) {
            const station = pos(sym.origin)
            if (station === undefined) continue
            const stackIndex = indexByOrigin.get(sym.origin) ?? 0
            indexByOrigin.set(sym.origin, stackIndex + 1)
            const cx = station.x + PASSENGER_OFFSET_X
            const cy = station.y + stackIndex * PASSENGER_STEP
            // Indicador_de_Espera_Por_Pasajero (Task 6.1, Req 7.1, 7.2, 7.5): si
            // hay un ω para este origen, dibujamos DETRÁS del símbolo un círculo
            // cuyo radio/color salen de los helpers puros. ADITIVO: sin ω no se
            // dibuja. SOLO visual — no declara derrota (Req 10.1, Fase 2).
            const omega = omegaByOrigin?.get(sym.origin)
            const level = omega === undefined ? undefined : waitLevel(omega)
            nodes.push(
              <g
                key={`pax-${sym.origin}-${sym.type}`}
                data-passenger-symbol="true"
                data-origin={sym.origin}
                data-ptype={sym.type}
                data-count={sym.count}
              >
                {omega !== undefined && level !== undefined && (
                  <circle
                    data-wait-indicator="true"
                    data-wait-level={level}
                    cx={cx}
                    cy={cy}
                    r={waitRadius(omega)}
                    fill={WAIT_COLOR_BY_LEVEL[level]}
                    opacity={WAIT_INDICATOR_OPACITY}
                  />
                )}
                <StationShape
                  type={sym.type}
                  cx={cx}
                  cy={cy}
                  r={PASSENGER_RADIUS}
                  fill={PASSENGER_FILL}
                  stroke={PASSENGER_STROKE}
                  strokeWidth={PASSENGER_STROKE_WIDTH}
                />
                {sym.count > 1 && (
                  <text
                    data-passenger-count={sym.count}
                    x={cx + PASSENGER_RADIUS + 1}
                    y={cy + PASSENGER_COUNT_FONT / 3}
                    fontSize={PASSENGER_COUNT_FONT}
                    fill={PASSENGER_STROKE}
                  >
                    {sym.count}
                  </text>
                )}
              </g>,
            )
          }
          return nodes
        })()}
      </g>

      {/* Buses (Modo_Partida): un rectangulito del color de su Línea que se
          mueve por ella (Req 16.9). Se dibuja como un `<rect>` centrado en la
          posición interpolada del Bus. */}
      <g data-layer="buses">
        {(buses ?? []).map((bus) => {
          const color = bus.color ?? lineColor(bus.lineId) ?? '#000000'
          // Pasajeros a bordo de este Bus (Fase 3): se dibujan como pequeños
          // Símbolos a la derecha del rectángulo, hasta ONBOARD_MAX_SYMBOLS;
          // si hay más, un <text> con el total. Es SOLO visual.
          const onboard = onboardByBus?.get(bus.id) ?? []
          const shown = onboard.slice(0, ONBOARD_MAX_SYMBOLS)
          // Rumbo de la textura: ángulo del Bus + rotación base (la imagen mira
          // a la izquierda). Si no hay ángulo aún, 0 (más la base).
          const rotation = (bus.angle ?? 0) + BUS_IMAGE_BASE_ROTATION
          return (
            <g key={`bus-${bus.id}`} data-bus-group={bus.id}>
              <image
                href={busImageForColor(color)}
                x={bus.x - BUS_WIDTH / 2}
                y={bus.y - BUS_HEIGHT / 2}
                width={BUS_WIDTH}
                height={BUS_HEIGHT}
                preserveAspectRatio="none"
                transform={`rotate(${rotation} ${bus.x} ${bus.y})`}
                data-bus-id={bus.id}
                data-line-id={bus.lineId}
                data-bus-color={color}
                onMouseEnter={() => onBusMouseEnter?.(bus.id)}
                onMouseLeave={() => onBusMouseLeave?.()}
              />
              {onboard.length > 0 && (
                <g data-onboard-bus={bus.id} data-onboard-count={onboard.length}>
                  {shown.map((type, i) => (
                    <StationShape
                      key={`onb-${bus.id}-${i}`}
                      type={type}
                      cx={bus.x + ONBOARD_OFFSET_X}
                      cy={bus.y - BUS_HEIGHT / 2 + i * ONBOARD_STEP}
                      r={ONBOARD_RADIUS}
                      fill={PASSENGER_FILL}
                      stroke={PASSENGER_STROKE}
                      strokeWidth={1}
                    />
                  ))}
                  {onboard.length > ONBOARD_MAX_SYMBOLS && (
                    <text
                      data-onboard-extra={onboard.length - ONBOARD_MAX_SYMBOLS}
                      x={bus.x + ONBOARD_OFFSET_X + ONBOARD_RADIUS + 1}
                      y={bus.y + BUS_HEIGHT / 2 + PASSENGER_COUNT_FONT / 3}
                      fontSize={PASSENGER_COUNT_FONT - 1}
                      fill={PASSENGER_STROKE}
                    >
                      {onboard.length}
                    </text>
                  )}
                </g>
              )}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

export default Board

// ui/editor/MapEditor.tsx — Editor visual de mapas (/editor) (Req 13.4-13.11).
//
// El editor es un componente de UI que orquesta la edición de un `MapData`
// delegando TODA la lógica de estructura en el reductor PURO `editorReducer`
// (Task 8.1). Aquí solo vive la interacción (clics, selección, formularios) y
// los efectos propios de la UI (validación en vivo, import/export, fondo OSM,
// y el guardado para cargar el mapa en el juego).
//
// Reutiliza (Req 13.9):
//   - `Board` para dibujar el mapa en construcción (SVG presentacional).
//   - `loadMap` para la validación en vivo (Req 13.6).
//   - `serializeMap` para exportar a JSON (Req 13.7).
//
// Interacción (documentada para los tests y para el usuario):
//   - Colocar: con la herramienta "Colocar", un clic en zona vacía del lienzo
//     dispara ADD_STATION con las coords del clic convertidas al espacio SVG.
//   - Seleccionar: con la herramienta "Seleccionar", un clic sobre una Estación
//     la selecciona (se resalta y habilita Tipo/Etapa/Borrar/Unir).
//   - Mover: dado que el arrastre real es frágil en jsdom, el movimiento se
//     hace en dos pasos deterministas: con una Estación seleccionada y la
//     herramienta "Mover", un clic en zona vacía la reubica (MOVE_STATION).
//   - Unir: se eligen dos Estaciones (seleccionar una, luego "Unir con…" y
//     seleccionar la segunda) y se dispara ADD_EDGE; el Peso lo calcula loadMap.
//   - Borrar: borra la Estación seleccionada (DELETE_STATION).
//
// El fondo de OpenStreetMap: en producción se puede mostrar un tile; en las
// pruebas NO se cargan tiles de red. Siempre que el fondo esté activo se
// muestra la atribución "© OpenStreetMap contributors" (Req 13.10).
//
// Cargar en el juego (Req 13.11): "Exportar al juego" guarda el JSON en
// `localStorage` bajo la clave `GAME_MAP_STORAGE_KEY`; la página del juego (`/`)
// lee esa clave y dibuja el mapa en el Board.

import { useMemo, useReducer, useRef, useState } from 'react'
import type { JSX } from 'react'
import { Link } from 'react-router-dom'
import {
  loadMap,
  serializeMap,
  type MapData,
  type MapError,
  type ShapeType,
} from '../../core/map'
import { Board } from '../Board'
import {
  editorReducer,
  initialEditorState,
  type EditorAction,
} from './editorReducer'

/** Clave de `localStorage` usada para pasar el mapa exportado al juego (Req 13.11). */
export const GAME_MAP_STORAGE_KEY = 'transmigraph:game-map'

/** Los cinco Tipos de Estación con su etiqueta en español y su símbolo. */
const SHAPE_OPTIONS: ReadonlyArray<{ value: ShapeType; label: string; glyph: string }> = [
  { value: 'circle', label: 'Círculo', glyph: '●' },
  { value: 'square', label: 'Cuadrado', glyph: '■' },
  { value: 'triangle', label: 'Triángulo', glyph: '▲' },
  { value: 'star', label: 'Estrella', glyph: '★' },
  { value: 'diamond', label: 'Rombo', glyph: '◆' },
]

/** Herramientas de interacción del lienzo. */
type Tool = 'select' | 'place' | 'move' | 'connect'

/** Tamaño del lienzo en unidades de Cuadrito (coincide con el viewBox). */
const CANVAS_SIZE = 600

/** Convierte las coords de un evento de puntero a coords del espacio SVG. */
function clientToSvg(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const rect = svg.getBoundingClientRect()
  // En jsdom el rect puede ser 0×0; evitamos divisiones por cero devolviendo
  // directamente las coords del cliente (los tests inyectan coords en espacio
  // SVG a través de getBoundingClientRect simulado o del fallback).
  const width = rect.width || CANVAS_SIZE
  const height = rect.height || CANVAS_SIZE
  const x = ((clientX - rect.left) / width) * CANVAS_SIZE
  const y = ((clientY - rect.top) / height) * CANVAS_SIZE
  return { x, y }
}

/** Mensaje de error de validación enriquecido para la UI. */
function describeError(error: MapError): string {
  if (error.code === 'DISCONNECTED_STAGE') {
    // El Core ya incluye el número de Etapa en el mensaje; lo mostramos tal cual
    // y además marcamos visualmente la Etapa (ver `disconnectedStage`).
    return error.message
  }
  return error.message
}

/** Extrae el número de Etapa desconectada del mensaje del Core, si aplica. */
function disconnectedStageFrom(error: MapError | null): number | null {
  if (error === null || error.code !== 'DISCONNECTED_STAGE') return null
  const match = error.message.match(/Etapa\s+(\d+)/)
  return match ? Number(match[1]) : null
}

export function MapEditor(): JSX.Element {
  const [map, dispatch] = useReducer(editorReducer, initialEditorState)
  const [tool, setTool] = useState<Tool>('place')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [ioMessage, setIoMessage] = useState<string | null>(null)
  const [showBackground, setShowBackground] = useState(true)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Validación en vivo: cada vez que cambia el mapa, corre loadMap (Req 13.6).
  const validation = useMemo(() => loadMap(map), [map])
  const error = validation.ok ? null : validation.error
  const disconnectedStage = disconnectedStageFrom(error)

  // Etapa a dibujar: mostramos TODAS las Estaciones usando la Etapa máxima.
  // Un selector permite inspeccionar una Etapa concreta (Req 12.6 vía Board).
  const maxStage = useMemo(
    () => map.stations.reduce((m, s) => Math.max(m, s.stage), 1),
    [map.stations],
  )
  const [viewStage, setViewStage] = useState(1)
  const effectiveStage = Math.max(viewStage, 1)

  // La selección efectiva se deriva del mapa: si la Estación seleccionada
  // desaparece (p. ej. tras borrar o importar), `selected` es null sin necesidad
  // de un efecto que sincronice el estado.
  const selected = map.stations.find((s) => s.id === selectedId) ?? null
  const effectiveSelectedId = selected?.id ?? null

  const send = (action: EditorAction): void => {
    dispatch(action)
    setIoMessage(null)
  }

  // Clic en el lienzo: según la herramienta, coloca o mueve una Estación.
  const handleCanvasClick = (
    event: React.MouseEvent<SVGSVGElement>,
  ): void => {
    const svg = svgRef.current
    if (svg === null) return
    // Si el clic cayó sobre una Estación, lo maneja el handler de la Estación.
    const target = event.target as Element
    if (target.closest('[data-editor-station]') !== null) return

    const { x, y } = clientToSvg(svg, event.clientX, event.clientY)
    if (tool === 'place') {
      send({ type: 'ADD_STATION', x, y })
    } else if (tool === 'move' && effectiveSelectedId !== null) {
      send({ type: 'MOVE_STATION', id: effectiveSelectedId, x, y })
    }
  }

  // Clic en una Estación: selecciona, o une si la herramienta es "Unir".
  const handleStationClick = (id: number): void => {
    if (
      tool === 'connect' &&
      effectiveSelectedId !== null &&
      effectiveSelectedId !== id
    ) {
      send({ type: 'ADD_EDGE', u: effectiveSelectedId, v: id })
      // Tras unir, dejamos seleccionada la segunda para encadenar uniones.
      setSelectedId(id)
      return
    }
    setSelectedId(id)
  }

  const handleDelete = (): void => {
    if (effectiveSelectedId === null) return
    send({ type: 'DELETE_STATION', id: effectiveSelectedId })
    setSelectedId(null)
  }

  const handleSetType = (shape: ShapeType): void => {
    if (effectiveSelectedId === null) return
    send({ type: 'SET_TYPE', id: effectiveSelectedId, shape })
  }

  const handleSetStage = (stage: number): void => {
    if (effectiveSelectedId === null) return
    send({ type: 'SET_STAGE', id: effectiveSelectedId, stage })
  }

  // Exportar: vuelca el JSON serializado al textarea y ofrece descarga.
  const handleExport = (): void => {
    const json = serializeMap(map)
    setJsonText(json)
    setIoMessage('Mapa exportado al cuadro de texto.')
    // Descarga del archivo (en jsdom no se dispara, pero no rompe).
    try {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'mapa.json'
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      // Entornos sin soporte de Blob/URL (p. ej. jsdom): ignorar.
    }
  }

  // Importar desde el textarea: parsea y carga (LOAD). JSON inválido => mensaje.
  const loadFromText = (text: string): void => {
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      setIoMessage('El JSON no es válido y no se pudo importar.')
      return
    }
    const result = loadMap(parsed)
    if (!result.ok) {
      // Aún así cargamos la estructura para que el usuario corrija en vivo,
      // siempre que tenga la forma básica de MapData.
      if (isMapDataShape(parsed)) {
        dispatch({ type: 'LOAD', data: parsed })
        setSelectedId(null)
        setIoMessage(
          `Mapa importado con errores de validación: ${result.error.message}`,
        )
      } else {
        setIoMessage('El JSON no tiene la forma de un mapa (stations/edges).')
      }
      return
    }
    dispatch({ type: 'LOAD', data: parsed as MapData })
    setSelectedId(null)
    setIoMessage('Mapa importado correctamente.')
  }

  const handleImportFromText = (): void => {
    loadFromText(jsonText)
  }

  // Importar desde archivo (<input type=file>).
  const handleFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const file = event.target.files?.[0]
    if (file === undefined) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      setJsonText(text)
      loadFromText(text)
    }
    reader.readAsText(file)
    // Permite volver a elegir el mismo archivo.
    event.target.value = ''
  }

  // Cargar en el juego (Req 13.11): guarda el JSON en localStorage.
  const handleSendToGame = (): void => {
    const json = serializeMap(map)
    try {
      window.localStorage.setItem(GAME_MAP_STORAGE_KEY, json)
      setIoMessage(
        validation.ok
          ? 'Mapa enviado al juego. Abre la página del juego para verlo.'
          : 'Mapa enviado al juego, pero tiene errores de validación.',
      )
    } catch {
      setIoMessage('No se pudo guardar el mapa para el juego.')
    }
  }

  // Para dibujar necesitamos un GameMap válido; si no valida, pintamos uno
  // mínimo propio del editor (dibujo "en bruto") para seguir viendo el trabajo.
  const previewMap = validation.ok ? validation.map : null

  return (
    <main className="map-editor">
      <h1>Editor de mapas</h1>
      <p>
        Construye el mapa colocando Estaciones, uniéndolas con Avenidas y
        ajustando su Tipo y su Etapa. La validación se actualiza en vivo.
      </p>

      <nav aria-label="Navegación principal">
        <Link to="/">Volver al juego</Link>
      </nav>

      <section aria-label="Herramientas del editor">
        <fieldset>
          <legend>Herramienta</legend>
          {(
            [
              ['place', 'Colocar'],
              ['select', 'Seleccionar'],
              ['move', 'Mover'],
              ['connect', 'Unir'],
            ] as ReadonlyArray<[Tool, string]>
          ).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="tool"
                value={value}
                checked={tool === value}
                onChange={() => setTool(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>

        <label>
          Etapa visible:{' '}
          <input
            type="number"
            min={1}
            value={viewStage}
            aria-label="Etapa visible"
            onChange={(e) => setViewStage(Math.max(1, Number(e.target.value) || 1))}
          />{' '}
          de {maxStage}
        </label>
        <button type="button" onClick={() => setViewStage(maxStage)}>
          Ver todas las Etapas
        </button>
      </section>

      {/* Estado de validación en vivo (Req 13.6). */}
      <section aria-label="Estado de validación" aria-live="polite">
        {validation.ok ? (
          <p data-validation="ok" role="status">
            ✔ Mapa válido
          </p>
        ) : (
          <p data-validation="error" data-error-code={error?.code} role="alert">
            ✖ {describeError(error as MapError)}
          </p>
        )}
        {disconnectedStage !== null && (
          <p data-disconnected-stage={disconnectedStage}>
            La Etapa {disconnectedStage} está desconectada: conecta sus
            Estaciones con Avenidas.
          </p>
        )}
      </section>

      {/* Lienzo. Reutiliza Board cuando el mapa valida; si no, dibuja en bruto. */}
      <section aria-label="Lienzo del editor" className="editor-canvas-wrap">
        <div
          className="editor-canvas"
          style={{ position: 'relative', width: CANVAS_SIZE, height: CANVAS_SIZE }}
        >
          {/* Fondo OpenStreetMap + atribución (Req 13.10). */}
          {showBackground && (
            <div
              data-osm-background="true"
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: '#e8eef2',
                pointerEvents: 'none',
              }}
            >
              <span
                data-osm-attribution="true"
                style={{
                  position: 'absolute',
                  right: 2,
                  bottom: 2,
                  fontSize: 10,
                  background: 'rgba(255,255,255,0.8)',
                  padding: '0 2px',
                }}
              >
                © OpenStreetMap contributors
              </span>
            </div>
          )}

          {/* Capa SVG interactiva del editor, superpuesta al fondo. */}
          <svg
            ref={svgRef}
            role="application"
            aria-label="Lienzo de edición del mapa"
            viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            data-editor-canvas="true"
            style={{ position: 'absolute', inset: 0 }}
            onClick={handleCanvasClick}
          >
            {/* Avenidas en bruto (gris) entre extremos existentes. */}
            <g data-layer="editor-edges">
              {map.edges.map((e) => {
                const a = map.stations.find((s) => s.id === e.u)
                const b = map.stations.find((s) => s.id === e.v)
                if (a === undefined || b === undefined) return null
                return (
                  <line
                    key={`ee-${e.u}-${e.v}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#999999"
                    strokeWidth={2}
                    data-editor-edge={`${e.u}-${e.v}`}
                  />
                )
              })}
            </g>

            {/* Estaciones interactivas del editor. */}
            <g data-layer="editor-stations">
              {map.stations.map((s) => (
                <circle
                  key={`es-${s.id}`}
                  cx={s.x}
                  cy={s.y}
                  r={10}
                  fill={s.id === effectiveSelectedId ? '#ffd54f' : '#ffffff'}
                  stroke={s.id === effectiveSelectedId ? '#ff6f00' : '#333333'}
                  strokeWidth={s.id === effectiveSelectedId ? 3 : 2}
                  data-editor-station={s.id}
                  data-stage-value={s.stage}
                  data-type={s.type}
                  role="button"
                  aria-label={`Estación ${s.id} (${s.type}, etapa ${s.stage})`}
                  style={{ cursor: 'pointer' }}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    handleStationClick(s.id)
                  }}
                />
              ))}
            </g>
          </svg>
        </div>

        <label>
          <input
            type="checkbox"
            checked={showBackground}
            onChange={(e) => setShowBackground(e.target.checked)}
          />
          Mostrar fondo de OpenStreetMap
        </label>
      </section>

      {/* Vista previa con el Board real cuando el mapa valida (Req 13.9). */}
      {previewMap !== null && (
        <section aria-label="Vista previa del Board">
          <h2>Vista previa (Board)</h2>
          <div style={{ width: CANVAS_SIZE, height: 300 }}>
            <Board map={previewMap} stage={effectiveStage} />
          </div>
        </section>
      )}

      {/* Edición de la Estación seleccionada (Req 13.4). */}
      <section aria-label="Estación seleccionada">
        <h2>Estación seleccionada</h2>
        {selected === null ? (
          <p>Ninguna Estación seleccionada.</p>
        ) : (
          <div data-selected-station={selected.id}>
            <p>
              Estación {selected.id} en ({selected.x}, {selected.y}).
            </p>
            <label>
              Tipo:{' '}
              <select
                aria-label="Tipo de la estación"
                value={selected.type}
                onChange={(e) => handleSetType(e.target.value as ShapeType)}
              >
                {SHAPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.glyph} {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Etapa:{' '}
              <input
                type="number"
                min={1}
                aria-label="Etapa de la estación"
                value={selected.stage}
                onChange={(e) => handleSetStage(Number(e.target.value))}
              />
            </label>
            <button type="button" onClick={handleDelete}>
              Borrar Estación
            </button>
          </div>
        )}
      </section>

      {/* Import / Export JSON (Req 13.7) y carga en el juego (Req 13.11). */}
      <section aria-label="Importar y exportar">
        <h2>Importar / Exportar</h2>
        <div>
          <button type="button" onClick={handleExport}>
            Exportar a JSON
          </button>
          <button type="button" onClick={handleImportFromText}>
            Importar desde el cuadro
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            Importar desde archivo
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="Importar mapa desde archivo"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button type="button" onClick={handleSendToGame}>
            Enviar al juego
          </button>
        </div>
        <label style={{ display: 'block' }}>
          JSON del mapa:
          <textarea
            aria-label="JSON del mapa"
            rows={10}
            cols={60}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
          />
        </label>
        {ioMessage !== null && (
          <p data-io-message role="status">
            {ioMessage}
          </p>
        )}
      </section>
    </main>
  )
}

/** Comprobación mínima de forma MapData para importes parcialmente inválidos. */
function isMapDataShape(value: unknown): value is MapData {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return Array.isArray(v.stations) && Array.isArray(v.edges)
}

export default MapEditor

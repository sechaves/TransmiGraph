// ui/editor/MapEditor.tsx — Editor visual de mapas en un lienzo en blanco.
//
// Modelo de grafo COMPLETO (opción A): el editor solo coloca Estaciones. No hay
// avenidas que trazar; el modelo conecta cualquier par de Estaciones. Por eso
// no existen la herramienta "Unir" ni la validación de conexidad por avenidas.
//
// Delega la estructura en el reductor PURO `editorReducer`. Aquí vive la
// interacción (colocar con clic, seleccionar, mover, tipo/etapa, borrar) y la
// validación en vivo con `loadMap`, el import/export JSON y el envío al juego.

import { useMemo, useReducer, useRef, useState } from 'react'
import type { JSX } from 'react'
import { Link } from 'react-router-dom'
import {
  loadMap,
  serializeMap,
  type MapData,
  type ShapeType,
} from '../../core/map'
import { StationShape } from '../shapes'
import {
  editorReducer,
  initialEditorState,
  type EditorAction,
} from './editorReducer'
import '../app.css'

/** Clave de `localStorage` para pasar el mapa exportado al juego. */
export const GAME_MAP_STORAGE_KEY = 'transmigraph:game-map'

const SHAPE_OPTIONS: ReadonlyArray<{ value: ShapeType; label: string; glyph: string }> = [
  { value: 'circle', label: 'Círculo', glyph: '●' },
  { value: 'square', label: 'Cuadrado', glyph: '■' },
  { value: 'triangle', label: 'Triángulo', glyph: '▲' },
  { value: 'star', label: 'Estrella', glyph: '★' },
  { value: 'diamond', label: 'Rombo', glyph: '◆' },
]

type Tool = 'place' | 'select' | 'move'

const CANVAS_SIZE = 1000

// Convierte coords de pantalla (clientX, clientY) a coords del espacio del
// SVG. Usa la matriz de pantalla del SVG (getScreenCTM), que respeta el
// viewBox y el preserveAspectRatio (incluidas las bandas de centrado cuando el
// contenedor no es cuadrado). Así la estación cae justo bajo el cursor.
// Fallback: si getScreenCTM no está disponible (p. ej. jsdom en las pruebas),
// se usa el rectángulo del elemento.
function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
  if (ctm !== null && typeof svg.createSVGPoint === 'function') {
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const mapped = pt.matrixTransform(ctm.inverse())
    return { x: mapped.x, y: mapped.y }
  }
  const rect = svg.getBoundingClientRect()
  const width = rect.width || CANVAS_SIZE
  const height = rect.height || CANVAS_SIZE
  const x = ((clientX - rect.left) / width) * CANVAS_SIZE
  const y = ((clientY - rect.top) / height) * CANVAS_SIZE
  return { x, y }
}

export function MapEditor(): JSX.Element {
  const [map, dispatch] = useReducer(editorReducer, initialEditorState)
  const [tool, setTool] = useState<Tool>('place')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [ioMessage, setIoMessage] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(true)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const validation = useMemo(() => loadMap(map), [map])
  const error = validation.ok ? null : validation.error

  const selected = map.stations.find((s) => s.id === selectedId) ?? null
  const effectiveSelectedId = selected?.id ?? null

  const send = (action: EditorAction): void => {
    dispatch(action)
    setIoMessage(null)
  }

  const handleCanvasClick = (event: React.MouseEvent<SVGSVGElement>): void => {
    const svg = svgRef.current
    if (svg === null) return
    const target = event.target as Element
    if (target.closest('[data-editor-station]') !== null) return
    const { x, y } = clientToSvg(svg, event.clientX, event.clientY)
    if (tool === 'place') {
      send({ type: 'ADD_STATION', x, y })
    } else if (tool === 'move' && effectiveSelectedId !== null) {
      send({ type: 'MOVE_STATION', id: effectiveSelectedId, x, y })
    }
  }

  const handleStationClick = (id: number): void => {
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

  const handleExport = (): void => {
    const json = serializeMap(map)
    setJsonText(json)
    setIoMessage('Mapa exportado al cuadro de texto.')
    try {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'mapa.json'
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      // jsdom u otros entornos sin Blob/URL: ignorar.
    }
  }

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
      if (isMapDataShape(parsed)) {
        dispatch({ type: 'LOAD', data: parsed })
        setSelectedId(null)
        setIoMessage(`Mapa importado con errores: ${result.error.message}`)
      } else {
        setIoMessage('El JSON no tiene la forma de un mapa (stations).')
      }
      return
    }
    dispatch({ type: 'LOAD', data: parsed as MapData })
    setSelectedId(null)
    setIoMessage('Mapa importado correctamente.')
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    if (file === undefined) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      setJsonText(text)
      loadFromText(text)
    }
    reader.readAsText(file)
    event.target.value = ''
  }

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

  return (
    <div className="tg-app">
      <header className="tg-topbar">
        <h1>Editor de mapas</h1>
        <span className="tg-spacer" />
        <nav aria-label="Navegación principal">
          <Link className="tg-btn tg-btn--ghost" to="/">Volver al juego</Link>
        </nav>
        <button
          type="button"
          className="tg-btn"
          onClick={() => setPanelOpen((v) => !v)}
        >
          {panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
        </button>
      </header>

      <div className="tg-game">
        {/* Lienzo en blanco a pantalla completa. */}
        <div className="tg-game-map">
          <svg
            ref={svgRef}
            role="application"
            aria-label="Lienzo de edición del mapa"
            viewBox={`0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}`}
            preserveAspectRatio="xMidYMid meet"
            data-editor-canvas="true"
            style={{ cursor: tool === 'place' ? 'crosshair' : 'default' }}
            onClick={handleCanvasClick}
          >
            <g data-layer="editor-stations">
              {map.stations.map((s) => {
                const isSel = s.id === effectiveSelectedId
                return (
                  <g
                    key={`es-${s.id}`}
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
                  >
                    {isSel && (
                      <circle cx={s.x} cy={s.y} r={22} fill="none" stroke="#f5a623" strokeWidth={3} />
                    )}
                    <StationShape
                      type={s.type}
                      cx={s.x}
                      cy={s.y}
                      r={16}
                      fill="#ffffff"
                      stroke="#1a2130"
                      strokeWidth={3}
                    />
                  </g>
                )
              })}
            </g>
          </svg>
        </div>

        {panelOpen && (
          <aside className="tg-panel">
            <h2>Editor</h2>

            <section>
              <h3>Herramienta</h3>
              <div className="tg-tools">
                {(
                  [
                    ['place', 'Colocar'],
                    ['select', 'Seleccionar'],
                    ['move', 'Mover'],
                  ] as ReadonlyArray<[Tool, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className="tg-chip"
                    aria-pressed={tool === value}
                    onClick={() => setTool(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p style={{ color: 'var(--tg-text-dim)', fontSize: '0.85rem', margin: '0.5rem 0 0' }}>
                {tool === 'place' && 'Haz clic en el lienzo para colocar una estación.'}
                {tool === 'select' && 'Haz clic en una estación para seleccionarla.'}
                {tool === 'move' && 'Selecciona una estación y haz clic en el lienzo para moverla.'}
              </p>
            </section>

            <section aria-label="Estado de validación" aria-live="polite">
              <h3>Validación</h3>
              {validation.ok ? (
                <p data-validation="ok" role="status" style={{ color: 'var(--tg-ok)', margin: 0 }}>
                  ✔ Mapa válido ({map.stations.length} estaciones)
                </p>
              ) : (
                <p data-validation="error" data-error-code={error?.code} role="alert" style={{ color: 'var(--tg-accent)', margin: 0 }}>
                  ✖ {error?.message}
                </p>
              )}
            </section>

            <section aria-label="Estación seleccionada">
              <h3>Estación seleccionada</h3>
              {selected === null ? (
                <p style={{ color: 'var(--tg-text-dim)', margin: 0 }}>Ninguna seleccionada.</p>
              ) : (
                <div data-selected-station={selected.id}>
                  <p style={{ margin: '0 0 0.5rem' }}>
                    Estación {selected.id} en ({selected.x}, {selected.y}).
                  </p>
                  <label className="tg-field">
                    Tipo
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
                  <label className="tg-field">
                    Etapa
                    <input
                      type="number"
                      min={1}
                      aria-label="Etapa de la estación"
                      value={selected.stage}
                      onChange={(e) => handleSetStage(Number(e.target.value))}
                    />
                  </label>
                  <div className="tg-btn-row" style={{ marginTop: '0.5rem' }}>
                    <button type="button" className="tg-btn" onClick={handleDelete}>
                      Borrar estación
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section aria-label="Importar y exportar">
              <h3>Importar / Exportar</h3>
              <div className="tg-btn-row">
                <button type="button" className="tg-btn" onClick={handleExport}>
                  Exportar
                </button>
                <button type="button" className="tg-btn" onClick={() => loadFromText(jsonText)}>
                  Importar texto
                </button>
                <button type="button" className="tg-btn" onClick={() => fileInputRef.current?.click()}>
                  Importar archivo
                </button>
                <button type="button" className="tg-btn tg-btn--primary" onClick={handleSendToGame}>
                  Enviar al juego
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Importar mapa desde archivo"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <label className="tg-field" style={{ marginTop: '0.5rem' }}>
                JSON del mapa
                <textarea
                  aria-label="JSON del mapa"
                  rows={8}
                  value={jsonText}
                  onChange={(e) => setJsonText(e.target.value)}
                  style={{ font: 'inherit', background: 'var(--tg-bg)', color: 'var(--tg-text)', border: '1px solid var(--tg-border)', borderRadius: 6, padding: '0.4rem' }}
                />
              </label>
              {ioMessage !== null && (
                <p data-io-message role="status" style={{ color: 'var(--tg-text-dim)', fontSize: '0.85rem' }}>
                  {ioMessage}
                </p>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  )
}

/** Comprobación mínima de forma MapData para importes parcialmente inválidos. */
function isMapDataShape(value: unknown): value is MapData {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return Array.isArray(v.stations)
}

export default MapEditor
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadMap, type GameMap } from '../../core/map'
import { GAME_MAP_STORAGE_KEY } from '../editor/MapEditor'
import { LineEditor, type EvaluationOutcome } from '../LineEditor'
import MatchView from '../MatchView'
import { InstructionsModal } from '../screens/InstructionsModal'
import { ResultScreen } from '../screens/ResultScreen'
import bogotaMap from '../../data/bogota.json'
import '../app.css'

/**
 * Lee el mapa que el Map_Editor haya exportado al juego (Req 13.11). Devuelve
 * el `GameMap` validado o `null` si no hay nada guardado o no es válido.
 */
function readGameMapFromStorage(): GameMap | null {
  let parsed: unknown
  try {
    const raw = window.localStorage.getItem(GAME_MAP_STORAGE_KEY)
    if (raw === null) return null
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  const result = loadMap(parsed)
  return result.ok ? result.map : null
}

/** Mapa por defecto del AVANCE: el Mapa_Bogotá v1 empaquetado. */
function loadDefaultMap(): GameMap | null {
  const result = loadMap(bogotaMap)
  return result.ok ? result.map : null
}

type Screen = 'inicio' | 'jugando' | 'resultado' | 'partida'

/**
 * Página del juego (ruta `/`), rediseñada como una app a pantalla completa con
 * pantallas separadas: Inicio (menú) → Juego → Resultado. Las instrucciones son
 * un modal que se lee y se acepta. El cálculo de `evaluate` vive en el
 * LineEditor (Modo_Evaluación del AVANCE), que eleva el resultado vía
 * `onEvaluate` para la pantalla de resultado dedicada.
 *
 * El encabezado "TransmiGraph" se conserva (prueba de humo de rutas).
 */
function GamePage() {
  const gameMap = useMemo(() => readGameMapFromStorage() ?? loadDefaultMap(), [])
  const [screen, setScreen] = useState<Screen>('inicio')
  const [showInstructions, setShowInstructions] = useState(false)
  const [outcome, setOutcome] = useState<EvaluationOutcome | null>(null)

  if (gameMap === null) {
    return (
      <div className="tg-app">
        <main className="tg-start">
          <h1>TransmiGraph</h1>
          <p className="tg-tagline">
            No hay un mapa válido para jugar. Crea uno en el editor de mapas.
          </p>
          <p className="tg-editor-link">
            <Link to="/editor">Ir al Editor de mapas</Link>
          </p>
        </main>
      </div>
    )
  }

  return (
    <div className="tg-app">
      {screen === 'inicio' && (
        <main className="tg-start">
          <h1>TransmiGraph</h1>
          <p className="tg-tagline">
            Un juego de redes de transporte sobre un grafo de Bogotá. Traza tus
            líneas sobre las avenidas y compite contra la ruta óptima.
          </p>
          <div className="tg-actions">
            <button
              type="button"
              className="tg-btn tg-btn--primary tg-btn--big"
              onClick={() => setScreen('jugando')}
            >
              Jugar
            </button>
            {/* Modo_Partida (Req 1.1): convive con «Jugar», no lo reemplaza. */}
            <button
              type="button"
              className="tg-btn tg-btn--big"
              onClick={() => setScreen('partida')}
            >
              Iniciar partida
            </button>
            <button
              type="button"
              className="tg-btn tg-btn--big"
              onClick={() => setShowInstructions(true)}
            >
              Cómo se juega
            </button>
          </div>
          <p className="tg-editor-link">
            ¿Quieres diseñar tu propio mapa?{' '}
            <Link to="/editor">Abrir el Editor de mapas</Link>
          </p>
        </main>
      )}

      {(screen === 'jugando' || screen === 'resultado') && (
        <>
          <header className="tg-topbar">
            <h1>TransmiGraph</h1>
            <span className="tg-spacer" />
            <button
              type="button"
              className="tg-btn tg-btn--ghost"
              onClick={() => setShowInstructions(true)}
            >
              ? Instrucciones
            </button>
            <button
              type="button"
              className="tg-btn"
              onClick={() => setScreen('inicio')}
            >
              Menú
            </button>
          </header>
          {/* El juego se mantiene montado para no perder las líneas trazadas
              al ver el resultado y volver a intentar. */}
          <LineEditor
            map={gameMap}
            hideResultPanel
            onEvaluate={(o) => {
              setOutcome(o)
              setScreen('resultado')
            }}
          />
          {screen === 'resultado' && outcome !== null && (
            <div className="tg-result-overlay">
              <ResultScreen
                outcome={outcome}
                onRetry={() => setScreen('jugando')}
                onMenu={() => setScreen('inicio')}
              />
            </div>
          )}
        </>
      )}

      {/* Modo_Partida (Req 1.2): MatchView trae su propia barra con «Menú», por
          eso NO se envuelve en el `tg-topbar` compartido. «Menú» vuelve a inicio. */}
      {screen === 'partida' && (
        <MatchView map={gameMap} onExit={() => setScreen('inicio')} />
      )}

      {showInstructions && (
        <InstructionsModal onClose={() => setShowInstructions(false)} />
      )}
    </div>
  )
}

export default GamePage
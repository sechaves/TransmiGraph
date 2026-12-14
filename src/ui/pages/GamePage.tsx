import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadMap, type GameMap } from '../../core/map'
import type { Line } from '../../core/expanded'
import { GAME_MAP_STORAGE_KEY } from '../editor/MapEditor'
import MatchView from '../MatchView'
import { LineEditor } from '../LineEditor'
import { guardarReferencia } from '../referenceStore'
import { InstructionsModal } from '../screens/InstructionsModal'
import { AuroraBackground } from '../anim/AuroraBackground'
import { GradientText } from '../anim/GradientText'
import { BlurFade } from '../anim/BlurFade'
import { ShimmerButton } from '../anim/ShimmerButton'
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

type Screen = 'inicio' | 'partida' | 'diseno'

/**
 * Logo de GitHub como SVG inline original (octocat/mark estándar), sin
 * depender de imágenes externas (Req 6.1). `viewBox` 0 0 24 24 y `fill`
 * heredado (`currentColor`) para que tome el color del enlace contenedor.
 */
function GitHubIcon() {
  return (
    <svg
      className="tg-github-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.05-.02-2.06-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.31-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 3-.4c1.02 0 2.05.14 3 .4 2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.87.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.49 5.93.43.37.81 1.1.81 2.22 0 1.6-.01 2.9-.01 3.29 0 .32.21.7.82.58A12 12 0 0 0 24 12.5C24 5.87 18.63.5 12 .5Z" />
    </svg>
  )
}

/**
 * Página del juego (ruta `/`), rediseñada como una app a pantalla completa con
 * un flujo simple de dos pantallas: Inicio (menú) → Partida (MatchView). Las
 * instrucciones son un modal que se lee y se acepta (Req 1.4). El antiguo
 * Modo_Evaluación (LineEditor + ResultScreen) se retiró de este flujo (Req 1.5,
 * 1.6); el LineEditor sigue disponible para la ruta `/editor`.
 *
 * El encabezado "TransmiGraph" se conserva (prueba de humo de rutas).
 */
function GamePage() {
  const gameMap = useMemo(() => readGameMapFromStorage() ?? loadDefaultMap(), [])
  const [screen, setScreen] = useState<Screen>('inicio')
  const [showInstructions, setShowInstructions] = useState(false)
  // Líneas vigentes del Modo_Diseño (Req 5): el LineEditor las eleva por
  // `onReady` cada vez que cambian, para que "Guardar como óptima" las capture.
  const [designLines, setDesignLines] = useState<readonly Line[]>([])
  // Aviso del guardado de la Red_Referencia (éxito o error en español, Req 4.2,
  // 5.4). `null` cuando no hay nada que mostrar.
  const [designNotice, setDesignNotice] = useState<string | null>(null)

  // Guarda las Líneas trazadas como Red_Referencia (Req 5). Delega TODO el flujo
  // (validación, serialización, persistencia y descarga) en `guardarReferencia`
  // y solo refleja el Aviso resultante.
  function handleGuardarReferencia(map: GameMap): void {
    const resultado = guardarReferencia(designLines, map)
    setDesignNotice(resultado.ok ? resultado.mensaje : resultado.error)
  }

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
          {/* Resplandor de fondo sutil y en movimiento (decorativo). */}
          <AuroraBackground />
          <div className="tg-start-content">
            <BlurFade delay={0.05}>
              <h1>
                <GradientText>TransmiGraph</GradientText>
              </h1>
            </BlurFade>
            <BlurFade delay={0.15}>
              <p className="tg-tagline">
                Un juego de redes de transporte sobre un grafo de Bogotá. Traza
                tus líneas sobre las avenidas y compite contra una red de referencia.
              </p>
            </BlurFade>
            <BlurFade delay={0.28} className="tg-actions">
              <ShimmerButton onClick={() => setScreen('partida')}>
                Iniciar partida
              </ShimmerButton>
              <button
                type="button"
                className="tg-btn tg-btn--big"
                onClick={() => setShowInstructions(true)}
              >
                Cómo se juega
              </button>
              <button
                type="button"
                className="tg-btn tg-btn--big"
                onClick={() => setScreen('diseno')}
              >
                Modo diseño
              </button>
            </BlurFade>
            <BlurFade delay={0.4}>
              <p className="tg-editor-link">
                ¿Quieres diseñar tu propio mapa?{' '}
                <Link to="/editor">Abrir el Editor de mapas</Link>
              </p>
            </BlurFade>
          </div>
          <a
            href="https://github.com/sechaves/TransmiGraph"
            target="_blank"
            rel="noopener noreferrer"
            className="tg-github-link"
          >
            <GitHubIcon />
            Código abierto
          </a>
          <footer className="tg-start-footer">
            © Sergio Chaves · Lizeth Rubiano · Kevin Burgos · Cristian Hernández
            {' · '}Matemáticas Discretas I
          </footer>
        </main>
      )}

      {/* Modo_Partida (Req 1.2): MatchView trae su propia barra con «Menú», por
          eso NO se envuelve en un `tg-topbar` compartido. «Menú» vuelve a inicio. */}
      {screen === 'partida' && (
        <MatchView map={gameMap} onExit={() => setScreen('inicio')} />
      )}

      {/* Modo diseño (TEMPORAL): Modo_Evaluación con el mapa completo para
          trazar y evaluar estrellas. Barra superior con «Menú» para volver. */}
      {screen === 'diseno' && (
        <>
          <header className="tg-topbar">
            <h1>TransmiGraph · Modo diseño</h1>
            <span className="tg-spacer" />
            {/* Guardar como óptima (Req 5.1): captura las Líneas trazadas como
                Red_Referencia. Solo existe en el Modo_Diseño. */}
            <button
              type="button"
              className="tg-btn tg-btn--ghost-white"
              onClick={() => handleGuardarReferencia(gameMap)}
            >
              Guardar como óptima
            </button>
            <button
              type="button"
              className="tg-btn tg-btn--ghost-white"
              onClick={() => setScreen('inicio')}
            >
              Menú
            </button>
          </header>
          {/* Aviso del guardado (Req 4.2, 5.4): éxito o referencia incompleta. */}
          {designNotice !== null && (
            <p className="tg-design-notice" role="status">
              {designNotice}
            </p>
          )}
          {/* onReady eleva las Líneas vigentes para capturarlas al guardar. */}
          <LineEditor map={gameMap} onReady={(s) => setDesignLines(s.lines)} />
        </>
      )}

      {showInstructions && (
        <InstructionsModal onClose={() => setShowInstructions(false)} />
      )}
    </div>
  )
}

export default GamePage

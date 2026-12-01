import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { loadMap, type GameMap } from '../../core/map'
import { GAME_MAP_STORAGE_KEY } from '../editor/MapEditor'
import { LineEditor } from '../LineEditor'
import bogotaMap from '../../data/bogota.json'

/**
 * Lee el mapa que el Map_Editor haya exportado al juego (Req 13.11).
 * Devuelve el `GameMap` validado o `null` si no hay nada guardado o el JSON
 * guardado no es un mapa válido. No lanza.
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

/**
 * Mapa por defecto para la demo del AVANCE: el Mapa_Bogotá v1 empaquetado en
 * `src/data/bogota.json`. Se usa cuando el Map_Editor no ha exportado ningún
 * mapa al juego, de modo que el Line_Editor (Task 10.2) funciona sin pasos
 * previos. Devuelve `null` solo si el JSON empaquetado dejara de ser válido.
 */
function loadDefaultMap(): GameMap | null {
  const result = loadMap(bogotaMap)
  return result.ok ? result.map : null
}

/**
 * Página del juego (ruta `/`). En Modo_Evaluación (AVANCE) monta el Line_Editor
 * sobre el mapa cargado: usa el que el Map_Editor exportó al juego (Req 13.11)
 * o, si no hay ninguno, el Mapa_Bogotá v1 por defecto para que la demo funcione.
 * El encabezado "TransmiGraph" se mantiene para la prueba de humo de rutas.
 */
function GamePage() {
  const gameMap = useMemo(
    () => readGameMapFromStorage() ?? loadDefaultMap(),
    [],
  )

  return (
    <main>
      <h1>TransmiGraph</h1>
      {gameMap === null ? (
        <p>No hay un mapa válido para jugar. Crea uno en el editor de mapas.</p>
      ) : (
        <section aria-label="Modo evaluación">
          <p>
            Traza tu red de líneas y evalúa cuántas estrellas obtiene frente al
            óptimo.
          </p>
          <LineEditor map={gameMap} />
        </section>
      )}
      <nav aria-label="Navegación principal">
        <Link to="/editor">Ir al Editor de mapas</Link>
      </nav>
    </main>
  )
}

export default GamePage

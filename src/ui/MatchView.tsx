// ui/MatchView.tsx — Pantalla de partida en vivo del Modo_Partida (Fase 1).
//
// Feature: transmigraph-partida. Task 3.1 (esqueleto con reloj corriendo y
// Board) + Task 4.2 (HUD real con velocidad/pausa/reinicio cableados).
//
// MatchView es el componente CONTENEDOR del Modo_Partida (Decisión D1 del
// diseño): orquesta el Game_Loop (`useGameLoop`) sobre un estado inicial creado
// con `createGame` y la Semilla fija, y DERIVA del `GameState` todo lo que el
// `Board` y el `MatchHUD` muestran. NO contiene lógica de juego: el avance del
// estado pasa EXCLUSIVAMENTE por `step` a través del hook (Req 9.1, 9.4).
// MatchView solo lee `state` y lo traduce a props del `Board`/`MatchHUD`, y
// cablea los callbacks del HUD a los controles del hook.
//
// Alcance de Task 4.2 (HUD cableado):
//   - Estado local de Velocidad_de_Partida (`speed` x1/x2) pasado a `useGameLoop`
//     (Req 8.2, 8.3).
//   - `MatchHUD` reemplaza al header mínimo: Reloj, control de velocidad, botón
//     Pausar/Reanudar (Req 8.4, 8.5), botón Reiniciar con la misma Semilla fija
//     (Req 8.6, reproducible) y botón «Menú».
//   - Indicador_de_Mayor_Espera: mayor ω entre los Pasajeros en espera, vía el
//     helper puro `maxOmega` de `./matchFormat` (Req 7.3, 7.4).
//
// Task 6.1 (Indicador_de_Espera_Por_Pasajero): se deriva `omegaByOrigin`
// (mayor ω por Estación origen de los Pasajeros 'waiting') y se pasa al Board
// de forma ADITIVA para que dibuje el adorno de espera (color/tamaño por ω). Es
// SOLO visual: superar 60 s NO declara derrota en Fase 1 (Req 10.1).
//
// Task 7.2 (trazado de Líneas en vivo): el gesto de arrastre del hook
// `useLineDraw` emite un `LineEdit` que se ENCOLA con `edit` del Game_Loop
// (`queueEdit`); el próximo `step` lo aplica y el Core recalcula rutas, mientras
// el Reloj sigue corriendo (Req 6.2, 6.3, 6.4, 9.3). MatchView no detiene el
// bucle al editar: la edición es diferida, no bloqueante.
//
// Fuera de alcance aquí (Fase 2): pantallas finales de derrota/victoria.

import { useMemo, useState, type JSX } from 'react'
import type { GameMap } from '../core/map'
import type { Passenger } from '../core/passengers'
import { createGame } from '../core/sim/step'
import { useGameLoop } from './useGameLoop'
import { useLineDraw } from './useLineDraw'
import { maxOmega as maxWaitingOmega } from './matchFormat'
import { MatchHUD } from './MatchHUD'
import { Board } from './Board'
import { useBusInterpolation } from './useBusInterpolation'
import { buildRevealTimes, revealedStationIds } from './revealSchedule'
import { computeViewBox } from './viewBox'
import { useAnimatedViewBox } from './useAnimatedViewBox'

/**
 * Semilla fija de la partida (Req 1.3). Coincide con `DEFAULT_EVALUATION_SEED`
 * del Modo_Evaluación (exportada por `LineEditor.tsx`, valor 12345) para que
 * ambas partidas sean reproducibles y comparables. Se declara aquí como
 * constante propia para no acoplar MatchView al LineEditor del otro modo.
 */
export const MATCH_SEED = 12345

export interface MatchViewProps {
  /** Mapa ya validado por `loadMap` (MatchView asume validez; no revalida). */
  map: GameMap
  /** Vuelve a la Pantalla_de_Inicio (botón «Menú»). */
  onExit: () => void
}

/**
 * Pantalla de partida en vivo. Crea el estado inicial reproducible con la
 * Semilla fija, corre el Game_Loop a la Velocidad_de_Partida seleccionada y
 * dibuja el `Board` y el `MatchHUD` a partir del `GameState`.
 *
 * Datos derivados del `state` (solo lectura, sin recálculo — Req 9.4):
 *   - `stage`   → `state.stage` (el Board dibuja exactamente V_k; el revelado
 *                 progresivo es automático al avanzar la Etapa, Req 3).
 *   - `lines`   → `state.lines`.
 *   - `passengers` → `state.passengers` filtrados a `status === 'waiting'`
 *                 (un Símbolo por Pasajero en espera, Req 4).
 *   - Reloj / mayor ω → derivados por el HUD vía helpers puros (Req 2, 7).
 */
export function MatchView({ map, onExit }: MatchViewProps): JSX.Element {
  // Estado inicial reproducible, sin Líneas al empezar (Req 1.3). `useMemo` lo
  // recrea solo si cambia el `map`, de modo que un re-render no reinicia la
  // partida.
  const initial = useMemo(() => createGame(MATCH_SEED, map, []), [map])

  // Velocidad_de_Partida local (x1/x2, Req 8.1). Se pasa al hook, que escala el
  // `dt` de cada frame; cambiarla no reinicia la partida (Req 8.2, 8.3).
  const [speed, setSpeed] = useState<1 | 2>(1)

  // Arranca corriendo: el hook agenda frames de rAF y avanza con `step`
  // (Req 1.4, 9.1). `running`/`setRunning` alternan Pausa (Req 8.4, 8.5) y
  // `reset` reemplaza el estado para reiniciar (Req 8.6).
  const { state, running, setRunning, reset, edit } = useGameLoop(initial, true, speed)

  // Trazado de Líneas en vivo (feature partida-trazado, Req 1–6, 9). El hook
  // `useLineDraw` traduce el Gesto_de_Trazado (agarre de Estación/Tramo →
  // encadenado → soltar) en uno o varios `LineEdit` y los emite por el callback
  // que recibe. Le pasamos `edit` del Game_Loop: así cada edición se ENCOLA con
  // `queueEdit` y la aplica el próximo `step`, sin detener el Reloj (el bucle de
  // rAF sigue corriendo). `visibleStations` (ver más abajo, Task 3.1) alimenta
  // el enganche tolerante; `handlers`, `ghostPolyline` y `candidateStationId`
  // se cablean al Board en Task 3.1.
  //
  // Nota: la lista de Estaciones enganchables se deriva de `state.stage` y del
  // revelado progresivo más abajo; aquí se declara el hook con una proyección
  // temporal que Task 3.1 reemplaza por la lista revelada.
  const visibleStations = useMemo(
    () =>
      map
        .visibleAt(state.stage)
        .map((s) => ({ id: s.id, x: s.x, y: s.y })),
    [map, state.stage],
  )
  const { handlers } = useLineDraw(map, state.lines, visibleStations, edit)

  // Buses interpolados (Req 5.1–5.4, 9.4). El hook corre su propio bucle de rAF,
  // lee `state.buses`/`map`/`state.lines` y devuelve `BusView[]` con la posición
  // de pantalla ya SUAVIZADA frame a frame; no muta el `GameState`. El Board
  // dibuja un Bus por cada entrada, resolviendo el color por su Línea.
  const busesView = useBusInterpolation(state.buses, map, state.lines)

  // Símbolos de Pasajero: solo los que están en espera (Req 4.2). Se proyectan
  // al tipo `Passenger` que el Board consume (id/origin/type/appearsAt); el
  // Board solo usa `origin`/`type` vía `waitingSymbols`. `SimPassenger.appearsAt`
  // es opcional de forma aditiva en el Core, así que se satura a 0 si falta.
  const waiting: Passenger[] = state.passengers
    .filter((p) => p.status === 'waiting')
    .map((p) => ({
      id: p.id,
      origin: p.origin,
      type: p.type,
      appearsAt: p.appearsAt ?? 0,
    }))

  // Mayor ω entre los Pasajeros en espera (0 si no hay), Req 7.3/7.4. El helper
  // puro recorre `state.passengers` e ignora los que no están 'waiting'.
  const maxOmega = maxWaitingOmega(state.passengers)

  // Indicador_de_Espera_Por_Pasajero (Task 6.1, Req 7.1, 7.2, 7.5): mayor ω por
  // Estación origen entre los Pasajeros en espera. El Board lo usa para dibujar
  // un adorno (color verde→ámbar→rojo y tamaño crecientes con ω) junto a cada
  // Símbolo. Es SOLO visual: superar 60 s NO declara derrota en Fase 1 (Req 10.1).
  // Un Pasajero 'waiting' espera en su `origin`, así que acumulamos el MÁXIMO ω
  // por origin. Se recalcula solo cuando cambian los Pasajeros del estado.
  const omegaByOrigin = useMemo(() => {
    const m = new Map<number, number>()
    for (const p of state.passengers) {
      if (p.status === 'waiting') {
        m.set(p.origin, Math.max(m.get(p.origin) ?? 0, p.omega))
      }
    }
    return m
  }, [state.passengers])

  // Revelado progresivo ESTACIÓN POR ESTACIÓN (ajuste de UX): el calendario de
  // aparición por Estación se calcula una vez por `map`; el conjunto revelado en
  // el instante vigente se deriva de `state.time`. Es SOLO visual (no toca el
  // modelo V_k/evaluate): el Board dibuja únicamente estas Estaciones y las
  // Avenidas/Símbolos cuyos extremos ya aparecieron, con el encuadre de V_k
  // completo para que no salte.
  const revealTimes = useMemo(() => buildRevealTimes(map), [map])
  const revealed = useMemo(
    () => revealedStationIds(revealTimes, state.time),
    [revealTimes, state.time],
  )

  // Encuadre con alejamiento gradual del zoom (Task 3.7, Req 2.1, 2.4). El
  // objetivo se deriva de V_k COMPLETO de la Etapa vigente, igual que hoy
  // (no toca el modelo); `useAnimatedViewBox` lo interpola de forma suave por
  // frame y el resultado se pasa al Board por la prop aditiva `viewBoxOverride`.
  // Es SOLO visual: no cambia qué Estaciones se dibujan ni el GameState.
  const targetViewBox = useMemo(
    () => computeViewBox(map.visibleAt(state.stage)),
    [map, state.stage],
  )
  const viewBox = useAnimatedViewBox(targetViewBox)

  return (
    <div className="tg-play">
      <MatchHUD
        time={state.time}
        speed={speed}
        running={running}
        maxOmega={maxOmega}
        onSpeed={setSpeed}
        onToggleRun={() => setRunning(!running)}
        onReset={() => reset(createGame(MATCH_SEED, map, []))}
        onExit={onExit}
      />

      <div className="tg-play-map">
        <Board
          map={map}
          stage={state.stage}
          revealedStationIds={revealed}
          lines={state.lines}
          passengers={waiting}
          omegaByOrigin={omegaByOrigin}
          buses={busesView}
          onStationPointerDown={handlers.onStationPointerDown}
          onBoardPointerMove={handlers.onBoardPointerMove}
          onBoardPointerUp={handlers.onBoardPointerUp}
          viewBoxOverride={viewBox}
          ariaLabel="Mapa de la partida en vivo"
        />
      </div>
    </div>
  )
}

export default MatchView

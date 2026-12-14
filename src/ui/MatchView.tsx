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

import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react'
import type { GameMap, ShapeType } from '../core/map'
import type { Passenger } from '../core/passengers'
import type { LineEdit } from '../core/lines'
import { NOTICE_MESSAGES } from '../core/lines'
import { createGame } from '../core/sim/step'
import { useGameLoop } from './useGameLoop'
import { useLineDraw } from './useLineDraw'
import { maxOmega as maxWaitingOmega } from './matchFormat'
import { MatchHUD } from './MatchHUD'
import { MatchEndScreen } from './screens/MatchEndScreen'
import { cargarReferencia } from './referenceStore'
import { Board } from './Board'
import { BUS_IMAGE_HREFS } from './busTextures'
import { LinePanel } from './LinePanel'
import { BusTooltip } from './BusTooltip'
import { useBusInterpolation } from './useBusInterpolation'
import { buildRevealTimes, revealedStationIds } from './revealSchedule'
import { computeViewBox } from './viewBox'
import { useAnimatedViewBox } from './useAnimatedViewBox'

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
  // Semilla aleatoria por partida (K4): cada montaje elige una Semilla de 32
  // bits nueva, así los Pasajeros no aparecen siempre en el mismo orden. El
  // reinicio (botón «Reiniciar») genera otra Semilla distinta.
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 32))

  // Red_Referencia para las Estrellas finales (feature optimo-referencia, Req
  // 7.1, 7.4). Se carga UNA sola vez al montar (`cargarReferencia` lee
  // localStorage y, si no hay, el Archivo_Referencia versionado). Si devuelve
  // `undefined` (p. ej. placeholder vacío) la partida evalúa en MODO CLÁSICO;
  // `createGame` es ADITIVO ante `{ reference: undefined }`. Pasamos esta misma
  // referencia en TODAS las creaciones del juego (inicial, Reiniciar del HUD y
  // reinicio de la pantalla final) para que el óptimo sea coherente.
  const reference = useMemo(() => cargarReferencia(), [])

  // Estado inicial sin Líneas al empezar (Req 1.3). `useMemo` lo recrea solo si
  // cambia la `seed`, el `map` o la `reference`, de modo que un re-render no
  // reinicia la partida.
  const initial = useMemo(
    () => createGame(seed, map, [], { reference }),
    [seed, map, reference],
  )

  // Precarga de las texturas de Bus al montar: crea una `Image()` por cada
  // color para que el navegador descargue/decodifique los PNG ANTES de que
  // aparezca el primer Bus. Sin esto, el primer Bus de un color recién creado
  // tardaba ~1-2 s en mostrar su textura mientras el PNG se descargaba.
  useEffect(() => {
    const imgs = BUS_IMAGE_HREFS.map((href) => {
      const img = new Image()
      img.src = href
      return img
    })
    // Mantener referencia hasta el desmontaje (evita GC prematuro de la carga).
    return () => {
      imgs.length = 0
    }
  }, [])

  // Velocidad_de_Partida local (x1/x2, Req 8.1). Se pasa al hook, que escala el
  // `dt` de cada frame; cambiarla no reinicia la partida (Req 8.2, 8.3).
  const [speed, setSpeed] = useState<1 | 2>(1)

  // «Ver mapa»: oculta el modal de fin de partida para inspeccionar el mapa
  // final en pausa. El juego ya está detenido (outcome !== 'playing'), así que
  // solo se oculta el overlay; un botón flotante lo vuelve a mostrar.
  const [endHidden, setEndHidden] = useState(false)

  // Bus bajo el cursor (feature mejoras-visual, S5, Req 5.6). `null` cuando no
  // hay hover; el Board lo fija vía `onBusMouseEnter`/`onBusMouseLeave`. Cuando
  // no es `null`, MatchView dibuja un `BusTooltip` con los Pasajeros a bordo.
  const [hoveredBusId, setHoveredBusId] = useState<number | null>(null)

  // Línea SELECCIONADA en partida (feature edicion-partida, Fase 2). `null` sin
  // selección (comportamiento por defecto: el gesto desempata por menor id). Al
  // seleccionar, el Board la resalta con su propio color, el gesto de
  // crear/extender opera sobre ella en Estaciones de cruce, y el panel muestra
  // las acciones de borrar/acortar. El color es solo ayuda visual: como se
  // deriva del id (LINE_COLORS[id % 12]) no hay dos Líneas del mismo color, así
  // que seleccionar "por color" equivale a seleccionar por id.
  const [selectedLineId, setSelectedLineId] = useState<number | null>(null)

  // Arranca corriendo: el hook agenda frames de rAF y avanza con `step`
  // (Req 1.4, 9.1). `running`/`setRunning` alternan Pausa (Req 8.4, 8.5) y
  // `reset` reemplaza el estado para reiniciar (Req 8.6).
  const { state, running, setRunning, reset, edit } = useGameLoop(initial, true, speed)

  // Trazado de Líneas en vivo (feature partida-trazado, Req 1–6, 9). El hook
  // `useLineDraw` traduce el Gesto_de_Trazado (agarre de Estación/Tramo →
  // encadenado → soltar) en uno o varios `LineEdit` y los emite por el callback
  // que recibe. Le pasamos `queueEdit` (ver abajo): cada edición se ENCOLA con
  // `edit` del Game_Loop y la aplica el próximo `step`, sin detener el Reloj (el
  // bucle de rAF sigue corriendo). El hook se declara más abajo, tras derivar
  // `visibleStations` del revelado progresivo (Task 3.1).

  // Animación de confirmación de trazo (Task 3.2, Req 7.1-7.3). `confirmingLineId`
  // es un estado EFÍMERO que marca durante ≤400ms el grupo de la Línea que
  // acaba de cambiar por un edit propio. No pausa el loop de rAF: es solo una
  // clase CSS en el Board. El temporizador se limpia en el desmontaje.
  const [confirmingLineId, setConfirmingLineId] = useState<number | null>(null)
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Toast de Avisos de edición rechazada (K7, Req 7). Cuando `state.lastNotices`
  // crece respecto al render anterior, se muestra el texto del Aviso más
  // reciente durante 3 000 ms. El texto se toma de `NOTICE_MESSAGES` por su
  // código, sin duplicar cadenas (Req 7.5).
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevNoticesLen = useRef<number>(0)
  // Firma de las Líneas antes del próximo edit propio, para detectar qué Línea
  // cambió (o cuál es la nueva de un `create`) cuando `state.lines` se actualice.
  const pendingConfirm = useRef<{ before: Set<number>; target: number | null } | null>(null)

  const markConfirming = useCallback((lineId: number): void => {
    if (confirmTimer.current !== null) clearTimeout(confirmTimer.current)
    setConfirmingLineId(lineId)
    confirmTimer.current = setTimeout(() => {
      setConfirmingLineId(null)
      confirmTimer.current = null
    }, 400)
  }, [])

  // Limpieza de los temporizadores al desmontar (Req 7: no fugar timers).
  useEffect(() => {
    return () => {
      if (confirmTimer.current !== null) clearTimeout(confirmTimer.current)
      if (toastTimer.current !== null) clearTimeout(toastTimer.current)
    }
  }, [])

  // Toast de Avisos (K7, Req 7.1-7.3): al crecer `state.lastNotices`, muestra el
  // texto del último Aviso y lo oculta a los 3 000 ms; cancela cualquier timer
  // previo antes de armar el nuevo.
  useEffect(() => {
    const notices = state.lastNotices ?? []
    if (notices.length > prevNoticesLen.current) {
      const last = notices[notices.length - 1]
      setToast(NOTICE_MESSAGES[last.code])
      if (toastTimer.current !== null) clearTimeout(toastTimer.current)
      toastTimer.current = setTimeout(() => {
        setToast(null)
        toastTimer.current = null
      }, 3000)
    }
    prevNoticesLen.current = notices.length
  }, [state.lastNotices])

  // `queueEdit` reenvía cada `LineEdit` del hook a `edit` del Game_Loop
  // (`queueEdit`) y deja constancia del estado de Líneas PREVIO para la
  // animación de confirmación. El hook ya emite los `extend` del encadenado EN
  // ORDEN (uno por estación, origen = Punta), invocando este callback una vez
  // por edit; aquí solo se reenvía y se registra el objetivo a confirmar. Para
  // `create` el id lo asigna el Core: se detecta como la Línea nueva al observar
  // `state.lines`.
  const queueEdit = useCallback(
    (e: LineEdit): void => {
      const before = new Set(state.lines.map((l) => l.id))
      const target = e.type === 'create' ? null : e.line
      pendingConfirm.current = { before, target }
      edit(e)
    },
    [edit, state.lines],
  )

  // Acciones de edición sobre la Línea seleccionada (feature edicion-partida,
  // Fase 2). Encolan `delete`/`shorten` por el MISMO mecanismo `queueEdit` que
  // el gesto de trazado; el Core los aplica en el próximo `step` (borrado
  // diferido/retirada, BUS_ON_SEGMENT, etc.), y sus Avisos ya los muestra el
  // toast. No detienen el Reloj.
  const handleDeleteLine = useCallback(
    (id: number): void => {
      queueEdit({ type: 'delete', line: id })
      // El borrado pasa a retirada; se deselecciona para no dejar acciones sobre
      // una Línea que ya no está en `state.lines`.
      setSelectedLineId(null)
    },
    [queueEdit],
  )

  const handleShortenLine = useCallback(
    (id: number, end: 'head' | 'tail'): void => {
      queueEdit({ type: 'shorten', line: id, end })
    },
    [queueEdit],
  )

  // Selección EFECTIVA: `selectedLineId` solo si la Línea sigue existiendo en
  // `state.lines`. Si desapareció (se borró/retiró), la selección efectiva es
  // `null` sin necesidad de un efecto que mute el estado (así el panel no
  // muestra acciones huérfanas y el Board no resalta una Línea inexistente).
  // Se deriva en vez de guardarse para evitar renders en cascada.
  const effectiveSelectedId = useMemo(
    () =>
      selectedLineId !== null && state.lines.some((l) => l.id === selectedLineId)
        ? selectedLineId
        : null,
    [selectedLineId, state.lines],
  )

  // Buses interpolados (Req 5.1–5.4, 9.4). El hook corre su propio bucle de rAF,
  // lee `state.buses`/`map`/`state.lines` y devuelve `BusView[]` con la posición
  // de pantalla ya SUAVIZADA frame a frame; no muta el `GameState`. El Board
  // dibuja un Bus por cada entrada, resolviendo el color por su Línea.
  const busesView = useBusInterpolation(state.buses, map, state.lines)

  // Fase 3 (arreglo visual del transbordo): Pasajeros A BORDO por Bus, para que
  // se vean VIAJANDO sobre el Bus que los lleva (antes solo aparecían en el
  // tooltip al pasar el ratón). Mapa `busId → tipos destino de los Pasajeros a
  // bordo`, que el Board dibuja como pequeños Símbolos junto al rectángulo del
  // Bus. Es SOLO visual: se deriva de `state.passengers` (status 'onboard', con
  // `p.bus` = id del Bus) sin tocar la simulación. Se recalcula al cambiar los
  // Pasajeros del estado.
  const onboardByBus = useMemo(() => {
    const m = new Map<number, ShapeType[]>()
    for (const p of state.passengers) {
      if (p.status === 'onboard' && p.bus !== null) {
        const list = m.get(p.bus)
        if (list === undefined) m.set(p.bus, [p.type])
        else list.push(p.type)
      }
    }
    return m
  }, [state.passengers])

  // Símbolos de Pasajero en espera (Req 4.2). Se proyectan al tipo `Passenger`
  // que el Board consume (id/origin/type/appearsAt); el Board solo usa
  // `origin`/`type` vía `waitingSymbols` para POSICIONAR el símbolo.
  //
  // Fase 3 (feature edicion-partida — arreglo visual del transbordo): el Board
  // dibuja cada Símbolo en la Estación del campo `origin`. Para que el Pasajero
  // se vea DONDE REALMENTE ESPERA (su origen al aparecer, o la Estación de
  // TRANSBORDO intermedia tras bajarse), se proyecta `p.at` (la Estación de
  // espera real del simulador) en ese campo, NO `p.origin` (inmutable). Así, al
  // subir al primer bus (`status='onboard'`, excluido por el filtro) el símbolo
  // deja de verse en el origen, y al bajar a esperar el transbordo
  // (`status='waiting'`, `at=intermedia`) reaparece en la intermedia, no en el
  // origen. Es SOLO visual: no toca `evaluate`/outcome ni la acumulación de ω.
  // `p.at` es `null` solo para onboard/delivered (ya excluidos por el filtro).
  const waiting: Passenger[] = state.passengers
    .filter((p) => p.status === 'waiting' && p.at !== null)
    .map((p) => ({
      id: p.id,
      origin: p.at as number, // posición de espera real (origen o transbordo)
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
  // Fase 3 (arreglo visual del transbordo): el adorno de espera ω se indexa por
  // la Estación donde el Pasajero REALMENTE espera (`p.at`), no por su `origin`
  // inmutable, para que el indicador siga al Pasajero a la Estación de
  // transbordo en lugar de quedarse en el origen. El Board sigue recibiendo el
  // mapa en la prop `omegaByOrigin`, cuyas claves ahora son estaciones de espera
  // (`at`), coherentes con la posición de los Símbolos de `waiting` de arriba.
  // Se recalcula solo cuando cambian los Pasajeros del estado.
  const omegaByOrigin = useMemo(() => {
    const m = new Map<number, number>()
    for (const p of state.passengers) {
      if (p.status === 'waiting' && p.at !== null) {
        m.set(p.at, Math.max(m.get(p.at) ?? 0, p.omega))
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

  // Estaciones enganchables del Gesto_de_Trazado (Task 3.1, Req 6.5): V_k de la
  // Etapa vigente INTERSECADO con el revelado progresivo, proyectadas a
  // `{id,x,y}` con `map.stations`. Solo las Estaciones ya visibles enganchan.
  const visibleStations = useMemo(
    () =>
      map
        .visibleAt(state.stage)
        .filter((s) => revealed.has(s.id))
        .map((s) => ({ id: s.id, x: s.x, y: s.y })),
    [map, state.stage, revealed],
  )

  // Trazado en vivo: el hook traduce el gesto en `LineEdit`(s) que `queueEdit`
  // encola en orden. `ghostPolyline` y `candidateStationId` se dibujan en el
  // Board durante el gesto; se retiran al soltar (el hook devuelve `null`).
  const { ghostPolyline, candidateStationId, handlers } = useLineDraw(
    map,
    state.lines,
    visibleStations,
    queueEdit,
    effectiveSelectedId,
  )

  // Observa cambios en `state.lines` tras un edit propio para disparar la
  // animación de confirmación (Task 3.2, Req 7.1). Para `create` la Línea a
  // confirmar es la NUEVA (presente ahora y no antes); para `extend`/`insert`
  // es la propia Línea editada. Si no hubo cambio real (el Core rechazó el edit
  // con un Aviso), no se anima nada y se descarta el pendiente.
  useEffect(() => {
    const pending = pendingConfirm.current
    if (pending === null) return
    const current = state.lines.map((l) => l.id)
    const currentSet = new Set(current)
    let lineId: number | null = pending.target
    if (lineId === null) {
      // `create`: la Línea nueva es el id presente ahora y ausente antes.
      const added = current.find((id) => !pending.before.has(id))
      lineId = added ?? null
    } else if (!currentSet.has(lineId)) {
      // El Core rechazó la edición (p. ej. RETIRING): la Línea no está → no animar.
      lineId = null
    }
    pendingConfirm.current = null
    if (lineId !== null) markConfirming(lineId)
  }, [state.lines, markConfirming])

  // Zoom coordinado con el revelado (feature mejoras-visual, S8, Req 8.1-8.4).
  // El objetivo del encuadre se deriva de las Estaciones YA REVELADAS (V_k de la
  // Etapa vigente INTERSECADO con el revelado progresivo), de modo que el
  // encuadre arranque cerrado sobre las primeras Estaciones y se expanda a
  // medida que aparecen nuevas, en lugar de saltar de golpe por Etapa. Si el
  // filtrado queda vacío (aún no se reveló ninguna Estación de la Etapa), se usa
  // V_k COMPLETO como fallback para no producir un viewBox inválido (Req 8.2).
  // `useAnimatedViewBox` lo interpola suavemente por frame y el resultado se
  // pasa al Board por la prop aditiva `viewBoxOverride`. Es SOLO visual: no
  // cambia qué Estaciones se dibujan ni el GameState.
  const targetViewBox = useMemo(() => {
    const revealedStations = map
      .visibleAt(state.stage)
      .filter((s) => revealed.has(s.id))
    return revealedStations.length > 0
      ? computeViewBox(revealedStations)
      : computeViewBox(map.visibleAt(state.stage))
  }, [map, state.stage, revealed])
  const viewBox = useAnimatedViewBox(targetViewBox)

  // Datos del tooltip de Bus (feature mejoras-visual, S5, Req 5.7). Cuando hay
  // un Bus con hover, se derivan los Pasajeros a bordo de ese Bus
  // (`state.passengers.filter(p => p.bus === hoveredBusId)`) y su posición en
  // `busesView`. OJO: `bus.x/bus.y` están en coordenadas del MAPA/SVG, no de
  // pantalla; para un panel `position: fixed` no son exactas, pero bastan para
  // esta etapa (se posiciona cerca del Bus). Si el Bus ya no está (p. ej. salió
  // de pantalla), `busView` es `undefined` y no se dibuja el tooltip.
  const hoveredBusView =
    hoveredBusId === null ? undefined : busesView.find((b) => b.id === hoveredBusId)
  const hoveredPassengers =
    hoveredBusId === null
      ? []
      : state.passengers.filter((p) => p.bus === hoveredBusId)
  const hoveredPassengerTypes = hoveredPassengers.map((p) => p.type)

  return (
    <div className="tg-play">
      <MatchHUD
        time={state.time}
        speed={speed}
        running={running}
        maxOmega={maxOmega}
        onSpeed={setSpeed}
        onToggleRun={() => setRunning(!running)}
        onReset={() => {
          const newSeed = Math.floor(Math.random() * 2 ** 32)
          setSeed(newSeed)
          reset(createGame(newSeed, map, [], { reference }))
        }}
        onExit={onExit}
      />

      <div className="tg-match-layout">
        <LinePanel
          lines={state.lines}
          buses={busesView}
          selectedLineId={effectiveSelectedId}
          onSelectLine={setSelectedLineId}
          onDeleteLine={handleDeleteLine}
          onShortenLine={handleShortenLine}
          retiringLineIds={state.retiring}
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
            onboardByBus={onboardByBus}
            onStationPointerDown={handlers.onStationPointerDown}
            onLineSegmentPointerDown={handlers.onLineSegmentPointerDown}
            onBoardPointerMove={handlers.onBoardPointerMove}
            onBoardPointerUp={handlers.onBoardPointerUp}
            ghostPolyline={ghostPolyline}
            candidateStationId={candidateStationId}
            confirmingLineId={confirmingLineId}
            selectedLineId={effectiveSelectedId}
            retiringLineIds={state.retiring}
            viewBoxOverride={viewBox}
            onBusMouseEnter={setHoveredBusId}
            onBusMouseLeave={() => setHoveredBusId(null)}
            ariaLabel="Mapa de la partida en vivo"
          />

          {hoveredBusView !== undefined && (
            <BusTooltip
              passengerCount={hoveredPassengers.length}
              passengerTypes={hoveredPassengerTypes}
              x={hoveredBusView.x}
              y={hoveredBusView.y}
            />
          )}
        </div>
      </div>

      {state.outcome !== 'playing' && !endHidden && (
        <MatchEndScreen
          outcome={state.outcome}
          result={state.result ?? null}
          time={state.time}
          onRestart={() => {
            const newSeed = Math.floor(Math.random() * 2 ** 32)
            setSeed(newSeed)
            setEndHidden(false)
            reset(createGame(newSeed, map, [], { reference }))
          }}
          onMenu={onExit}
          onViewMap={() => setEndHidden(true)}
        />
      )}

      {/* Al pulsar «Ver mapa» se oculta el modal final para inspeccionar el mapa
          ganador/perdedor en pausa; este botón flotante devuelve el resultado. */}
      {state.outcome !== 'playing' && endHidden && (
        <div className="tg-match-end-paused">
          <span className="tg-pause-pill" role="status">
            <span className="tg-pause-dot" aria-hidden="true" />
            Partida terminada · en pausa
          </span>
          <button
            type="button"
            className="tg-btn tg-btn--primary tg-match-end-reopen"
            onClick={() => setEndHidden(false)}
          >
            Ver resultado
          </button>
        </div>
      )}

      {toast !== null && <div className="tg-toast">{toast}</div>}
    </div>
  )
}

export default MatchView

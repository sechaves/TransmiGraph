# Bugfix Requirements Document

## Introduction

En el Modo_Partida de TransmiGraph los Pasajeros aparecen en las Estaciones pero NUNCA abordan: por más que un Bus cruce la Estación donde espera un Pasajero, el Bus "sigue derecho" y el Pasajero se queda esperando indefinidamente (hasta que ω supera el límite de espera y se pierde la partida). El comportamiento esperado es el de Mini Metro (mecánica fiel, identidad propia): cuando un Bus pasa por una Estación, sube a los Pasajeros cuya Ruta óptima sigue por esa Línea en el sentido correcto, los lleva por el trayecto y los baja en su destino (una Estación de su Tipo) o en un Transbordo.

El motor `src/core/sim/step.ts` SÍ contiene la lógica de abordaje (`processArrivals` → `boardAtStation`/`board`, con entregas y descensos). Por tanto el bug NO es "falta la lógica", sino que algo impide que el abordaje se dispare o que la condición de abordaje se cumpla. La causa raíz exacta debe descubrirse en la fase de exploración (ver hipótesis en el diseño). Este bugfix exige, como garantía principal, una prueba que verifique el abordaje de forma INDEPENDIENTE de la velocidad del Bus.

Decisión del usuario: SIN límite de capacidad — el Bus sube a TODOS los Pasajeros elegibles en la Estación, sin tope.

## Bug Analysis

### Current Behavior (Defect)

Comportamiento observado hoy en el Modo_Partida cuando un Bus cruza la Estación de un Pasajero que espera:

1.1 WHEN un Pasajero está 'waiting' en una Estación y su Ruta óptima en H sigue por una Línea, Y un Bus de esa Línea cruza esa Estación en el sentido correcto (camino) o en cualquier sentido (ciclo), THEN el sistema NO sube al Pasajero: el Pasajero permanece 'waiting' tras el paso del Bus (el Bus "sigue derecho").

1.2 WHEN transcurre el Tiempo_de_Juego real de una partida con la velocidad de Bus vigente, THEN el sistema casi nunca registra llegadas de Buses a Estaciones (los Buses rara vez CRUZAN una Estación), de modo que `processArrivals` apenas corre y ningún Pasajero aborda, acumulando ω hasta la derrota.

1.3 WHEN un Pasajero aparece en una Estación antes de que exista una Línea que lo conecte con su Tipo destino, THEN su `route` puede quedar sin recalcularse a tiempo y no aborda aun cuando luego exista un Bus que lo recogería.

### Expected Behavior (Correct)

Comportamiento correcto que el arreglo debe garantizar (cada clase corresponde a la misma condición de la sección anterior):

2.1 WHEN un Pasajero está 'waiting' en una Estación y su Ruta óptima en H sigue por una Línea, Y un Bus activo de esa Línea cruza esa Estación en el sentido correcto (camino) o en cualquier sentido (ciclo), THEN el sistema SHALL subir al Pasajero (pasa a 'onboard'), o entregarlo ('delivered') si su destino está en el trayecto, SIN aplicar ningún límite de capacidad (sube a TODOS los Pasajeros elegibles en la Estación).

2.2 WHEN un Bus cruza una o más Estaciones durante el avance del Tiempo_de_Juego, THEN el sistema SHALL evaluar el abordaje de forma robusta para cada cruce, de modo que el abordaje ocurra siempre que exista el cruce, con independencia de la velocidad del Bus.

2.3 WHEN un Pasajero 'waiting' sube a un Bus y el Bus llega a una Estación de su Tipo destino, THEN el sistema SHALL entregar al Pasajero ('delivered'); y WHEN la Ruta óptima del Pasajero exige Transbordo en una Estación intermedia, THEN el sistema SHALL bajarlo a 'waiting' en esa Estación con su Ruta recalculada para que aborde el siguiente Bus correcto.

### Unchanged Behavior (Regression Prevention)

Comportamiento existente que el arreglo NO debe alterar:

3.1 WHEN un Pasajero 'waiting' NO tiene Ruta que use la Línea del Bus que cruza su Estación (o no tiene Ruta alguna), THEN el sistema SHALL CONTINUAR dejándolo 'waiting' (no sube a un Bus que no lo acerca a su Tipo).

3.2 WHEN un Bus_en_Retirada ('retiring') cruza una Estación, THEN el sistema SHALL CONTINUAR sin subir Pasajeros nuevos a ese Bus (solo entrega/baja a los que ya lleva).

3.3 WHEN se evalúan las entregas, los descensos por Transbordo/falta de Ruta, la retirada de Buses, el recálculo de Rutas de los que esperan, el incremento de ω y el desenlace (derrota/victoria con `evaluate`), THEN el sistema SHALL CONTINUAR produciendo exactamente los mismos resultados que hoy para toda entrada que no active la condición del bug (V_k, `evaluate`, Dijkstra, |V₁| = 3 y el determinismo se preservan).

3.4 WHEN la partida avanza sin que ningún Bus cruce la Estación de un Pasajero elegible, THEN el sistema SHALL CONTINUAR con el Pasajero 'waiting' y su ω incrementándose como hasta ahora (el arreglo no fabrica abordajes sin cruce real de Bus).

# Balance del juego (Task 14.2)

**Responsable:** Equipo (juega y decide) · **Asistente:** aplica los valores en el Core y los
registra aquí · **Requisitos:** 14.4, 19.

Esta es la **plantilla** para fijar el balance del Mapa_Bogotá completo. El Equipo juega
partidas de **390 s** (6,5 min) sobre el mapa real (Task 14.1) y decide los tres parámetros de
abajo. El Asistente cambia entonces las constantes del Core y rellena la columna «Valor final»
y las «Observaciones».

> **Todavía no se han cambiado las constantes del Core.** Mientras el Equipo no entregue los
> valores jugados, el Core mantiene los **valores iniciales** de esta tabla. No modifiques el
> Core por tu cuenta: eso es la sub-tarea 14.2 y lo hace el Asistente con los valores del Equipo.

## Parámetros de balance

| Parámetro          | Qué controla                                                        | Constante del Core                              | Valor inicial                               | Valor final tras jugar | Observaciones |
| ------------------ | ------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------- | ---------------------- | ------------- |
| Tasa_de_Aparición  | Media de Pasajeros por Estación_Visible (menor = más Pasajeros).    | `SPAWN_MEAN_S` en `src/core/passengers.ts`      | **1 cada 20 s** (`SPAWN_MEAN_S = 20`)       | 1 cada 40 s (SPAWN_MEAN_S = 40) |               |
| Velocidad_Bus      | Cuadritos que avanza un Bus por segundo (mayor = Buses más rápidos).| `BUS_SPEED` en `src/core/sim/step.ts`           | **1 Cuadrito/s** (`BUS_SPEED = 100`)        | 100 Cuadritos/s (BUS_SPEED = 100) |               |
| Umbrales (r → ★)   | Razón `r = S_H / S*` que separa 3★ / 2★ / 1★ / 0★.                   | `DEFAULT_THRESHOLDS` en `src/core/evaluate.ts`  | **r ≤ 1,10 → 3★; ≤ 1,25 → 2★; ≤ 1,50 → 1★** | _(pendiente)_          |               |

Umbrales iniciales en detalle (`DEFAULT_THRESHOLDS`):

```ts
{ three: 1.1, two: 1.25, one: 1.5 }   // r > 1.5 (o algún d_H = ∞) ⇒ 0★
```

## Cómo fijar cada valor

1. **Jugar** varias partidas completas de 390 s sobre el Mapa_Bogotá completo con distintas
   Semillas.
2. Anotar qué se siente: ¿aparecen demasiados/pocos Pasajeros? ¿los Buses llegan a tiempo?
   ¿sacar 3★ es imposible o trivial?
3. Decidir los tres valores y anotarlos en la columna «Valor final» con una nota en
   «Observaciones» (p. ej. «3★ exigía red casi óptima; subimos el umbral a 1,15»).
4. El **Asistente** edita la constante correspondiente del Core, actualiza esta tabla y
   reejecuta las pruebas.

## Guía rápida de ajuste

- **Más Pasajeros** → bajar `SPAWN_MEAN_S` (p. ej. 15 s = 1 cada 15 s). **Menos** → subirlo.
- **Buses más rápidos** → subir `BUS_SPEED` (recorrer una Avenida de Peso `w` tarda
  `w / BUS_SPEED` s). Afecta a los tiempos de entrega y al plazo de retirada de Líneas.
- **3★ más fácil** → subir el umbral `three` (p. ej. 1,15). **Más difícil** → bajarlo.
  Mantén `three < two < one` (no cruzar los umbrales).

## Tras cambiar las constantes

- `npm test` — algunas pruebas del Core fijan valores esperados a partir de estas constantes
  (p. ej. las de umbrales en `evaluate.test.ts` y las temporales en
  `passengers.temporal.property.test.ts`). Si cambian los valores, hay que **actualizar esas
  pruebas** para que sigan reflejando la constante, no un número mágico.
- `npm run lint` y `npm run build` en verde.
- Guardar evidencia (capturas de partidas, tabla final) en `docs/evidencias/HU-14/`.

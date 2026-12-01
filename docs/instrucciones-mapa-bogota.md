# Instrucciones: diseñar el Mapa_Bogotá v1 en `/editor`

**Responsable:** Sergio · **Task:** 9.1 · **Requisitos:** 14.1, 14.5

Esta guía explica, paso a paso, cómo diseñar el **Mapa_Bogotá v1** (de 20 a 25 Estaciones)
en el editor de mapas y exportarlo a `src/data/bogota.json`.

> **Importante — el `bogota.json` actual es un PLACEHOLDER.**
> El archivo `src/data/bogota.json` que hay ahora en el repositorio es provisional: lo generó
> el Asistente solo para no bloquear el resto del pipeline (Tasks 9.2, 10, 11…). Tiene 22
> Estaciones genéricas sobre una cuadrícula y **no** corresponde a la geografía real de Bogotá.
> **Debes sustituirlo** por tu diseño real hecho sobre la imagen de Bogotá en `/editor`.
> Cuando lo reemplaces, hay que **actualizar las pruebas y el snapshot de la Task 9.2**
> (el snapshot guardado quedará obsoleto y habrá que regenerarlo).

---

## 0. Abrir el editor

1. Arranca el servidor de desarrollo: `npm run dev`.
2. Abre el navegador en la ruta `/editor` (por ejemplo `http://localhost:5173/editor`).
3. Verás el lienzo con el fondo de **OpenStreetMap** (con su atribución) sobre el que vas
   a calcar la red. Las Estaciones se ajustan automáticamente a una **Cuadrícula de Cuadritos
   enteros** (snap), así que no tienes que cuadrar coordenadas a mano.

## 1. Colocar, mover y borrar Estaciones

- **Colocar:** haz clic en el lienzo donde quieras una Estación. Queda ajustada al Cuadrito
  entero más cercano.
- **Mover:** arrastra una Estación existente; al soltar, se reajusta al Cuadrito entero.
- **Borrar:** selecciona una Estación y usa la acción de borrar. Al borrar una Estación se
  eliminan también **todas sus Avenidas** (las aristas que la tocaban).

> Deja **separación suficiente** entre Estaciones. El Peso de cada Avenida es
> `round(distancia euclídea)` y **debe ser ≥ 1**. Si pones dos Estaciones casi encima, el
> Peso redondea a 0 y la validación lo rechaza (`WEIGHT_TOO_SMALL`). Una separación de varios
> Cuadritos basta y sobra.

## 2. Asignar Tipo y Etapa a cada Estación

Cada Estación tiene un **Tipo** (forma) y una **Etapa** (número).

- **Tipo** — uno de: `circle` ●, `square` ■, `triangle` ▲, `star` ★, `diamond` ◆.
  Asígnalos **a mano** para que los viajes entre Tipos distintos sean largos (Req 14.3):
  por ejemplo, **portales = `square` ■**, **troncales = `circle` ●**, **universidades = `star` ★**,
  y reparte `triangle` ▲ y `diamond` ◆ por zonas alejadas. La idea es que ir de un Tipo a
  otro obligue a cruzar buena parte del mapa.
- **Etapa** — entero ≥ 1. Las Etapas controlan el revelado progresivo del mapa. Usa Etapas
  **contiguas** desde 1 (1, 2, 3, …) sin saltarte números.

### Reglas que la validación en vivo exige para la Etapa 1

- La **Etapa 1 debe tener EXACTAMENTE 3 Estaciones** (ni más ni menos).
- Esas 3 Estaciones deben sumar **al menos 2 Tipos distintos**.

## 3. Unir Avenidas (aristas)

- Conecta dos Estaciones para crear una **Avenida**. Las Líneas del juego solo podrán
  recorrer Avenidas, así que la red de Avenidas es el "callejero" sobre el que después se
  trazan las Líneas.
- No necesitas poner Pesos: el Peso de cada Avenida lo calcula `loadMap` como
  `round(distancia euclídea)` entre sus extremos.

### Conexidad por Etapa (clave)

Para **cada** Etapa `k`, el subgrafo formado por **todas las Estaciones de Etapa ≤ k**
(`G[V_k]`) debe ser **conexo** (todas alcanzables entre sí usando solo Avenidas cuyos dos
extremos también estén en esa Etapa o anteriores). En la práctica: cada vez que añadas
Estaciones de una Etapa nueva, **conéctalas con alguna Estación ya existente** de una Etapa
igual o anterior, y entre ellas, de modo que no quede ningún grupo aislado.

## 4. Validación en vivo

El editor valida el mapa en tiempo real con `loadMap` y te muestra el primer error que
encuentre, en español. Los errores posibles y su causa:

| Mensaje / código        | Qué significa                                                        |
| ----------------------- | ------------------------------------------------------------------- |
| `BAD_STRUCTURE`         | Falta un campo o un tipo de dato es inválido.                        |
| `DUPLICATE_ID`          | Dos Estaciones tienen el mismo id.                                   |
| `MISSING_STATION`       | Una Avenida apunta a un id que no existe.                            |
| `WEIGHT_TOO_SMALL`      | Dos Estaciones están tan juntas que el Peso redondea a < 1.         |
| `STAGE1_COUNT`          | La Etapa 1 no tiene exactamente 3 Estaciones.                        |
| `STAGE1_TYPES`          | La Etapa 1 tiene menos de 2 Tipos distintos.                         |
| `DISCONNECTED_STAGE`    | Algún `G[V_k]` no es conexo.                                         |

Cuando el editor **no muestre ningún error**, el mapa es válido en todas las Etapas.

## 5. Exportar y reemplazar `src/data/bogota.json`

1. Cuando el mapa esté listo y válido, usa **Exportar JSON** en el editor.
2. El JSON tiene este formato (sin Pesos; los calcula `loadMap`):

   ```json
   {
     "stations": [{ "id": 0, "x": 0, "y": 0, "type": "circle", "stage": 1 }],
     "edges":    [{ "u": 0, "v": 1 }]
   }
   ```

3. **Guarda el contenido exportado en `src/data/bogota.json`**, reemplazando el placeholder
   por completo.
4. (Opcional) El botón **"Enviar al juego"** carga el JSON directamente en el juego para
   probarlo sin recargar.

> El JSON **no admite comentarios ni claves extra**: `loadMap` solo acepta `stations` y `edges`
> con sus campos. Por eso el carácter "provisional" del placeholder se documenta aquí y en
> `docs/historias-usuario/HU-09.md`, no dentro del propio `bogota.json`.

## 6. Después de sustituir el placeholder

- Las **pruebas de la Task 9.2** (`loadMap` sobre `bogota.json` + **snapshot** del mapa
  cargado) deben **volver a ejecutarse**; el snapshot anterior quedará obsoleto y hay que
  **regenerarlo** (`vitest` lo actualiza al correr con la opción de actualizar snapshots).
- Corre el **Checkpoint 9.3**: `npm test`, `npm run lint` y `npm run build` en verde.

---

## Checklist de validación del Mapa_Bogotá v1

- [ ] Hay entre **20 y 25 Estaciones** en total.
- [ ] La **Etapa 1 tiene exactamente 3 Estaciones**.
- [ ] Esas 3 Estaciones de la Etapa 1 suman **≥ 2 Tipos distintos**.
- [ ] Las Etapas son **contiguas desde 1** (1, 2, 3, … sin saltos).
- [ ] Cada Estación tiene **Tipo y Etapa** asignados.
- [ ] Los **Tipos** están repartidos para que los viajes entre Tipos distintos sean largos
      (portal ■, troncal ●, universidad ★, y ▲/◆ repartidos).
- [ ] Ninguna pareja de Estaciones está tan junta que su **Peso** redondee a **< 1**.
- [ ] Toda Estación referida por una Avenida **existe** (ids correctos).
- [ ] **Cada `G[V_k]` es conexo** para `k = 1 … m`.
- [ ] El **editor no muestra ningún error** de validación.
- [ ] El JSON exportado reemplazó por completo `src/data/bogota.json` (ya **no** es el placeholder).
- [ ] Se **regeneró el snapshot** y `npm test`, `npm run lint`, `npm run build` están en verde.

---

# Mapa de Bogotá completo (Task 14)

**Responsable:** Sergio · **Task:** 14.1 · **Requisitos:** 14.1, 14.2, 14.3

Esta sección explica cómo pasar del **Mapa_Bogotá v1** (20–25 Estaciones, Task 9) al
**Mapa_Bogotá completo** (unas **50 Estaciones** y unas **80 Avenidas**, Task 14) usando el
mismo `/editor`. Todo lo de las secciones 0–5 de arriba sigue valiendo (colocar/mover/borrar
Estaciones, snap a Cuadritos enteros, validación en vivo, exportar JSON). Aquí solo se añade
lo específico del mapa completo.

> **El `bogota.json` actual sigue siendo un PLACEHOLDER (v1).** El repositorio tiene el
> Mapa_Bogotá **v1** (22 Estaciones) en `src/data/bogota.json`. Para la Task 14 **debes
> ampliarlo o rehacerlo** hasta el mapa completo y volver a **exportar reemplazando** ese
> archivo. No hace falta empezar de cero: el botón **Importar JSON** del editor carga la v1
> y la sigues editando encima.

## 14.A. Objetivo de tamaño

- **~50 Estaciones** y **~80 Avenidas** en total (Req 14.2). No tiene que ser exacto:
  apunta a ese orden de magnitud. Con ~50 Estaciones y ~80 Avenidas la red deja de ser un
  árbol y aparecen rutas alternativas, que es lo que hace interesante trazar Líneas.
- Mantén **separación suficiente** entre Estaciones para que ningún Peso redonde a `< 1`
  (`WEIGHT_TOO_SMALL`). Con 50 Estaciones es fácil amontonarlas: usa buena parte del lienzo.

## 14.B. Etapas y ritmo de revelado (clave para que quepa en la partida)

El revelado avanza una Etapa cada **7 s** de Tiempo_de_Juego, y la Duración_de_Partida es de
**390 s**. La última Etapa `m` debe revelarse con margen para jugarse: la condición dura es

```
(m − 1) · 7 ≤ 390   ⇒   m ≤ 56
```

Esa cota (56) es el techo teórico, **no** el objetivo. Para un ritmo jugable, reparte las ~50
Estaciones en **unas 10–16 Etapas**:

- La **Etapa 1** debe tener **EXACTAMENTE 3 Estaciones** con **≥ 2 Tipos distintos** (igual
  que en la v1; la validación lo exige: `STAGE1_COUNT`, `STAGE1_TYPES`).
- Las Etapas deben ser **contiguas desde 1** (1, 2, 3, … sin saltos).
- Reparte el resto de Estaciones en bloques pequeños (p. ej. 3–5 por Etapa). Con 13 Etapas la
  última se revela a `(13−1)·7 = 84 s`, dejando más de 300 s de juego: ritmo cómodo.
- Evita acercarte a `m = 56`: si cada Etapa trae una sola Estación, la última se revelaría a
  `385 s` y casi no habría tiempo para enrutar a los últimos Pasajeros.

> Regla práctica: **menos Etapas = revelado más rápido = más tiempo de juego por Etapa.**
> 10–16 Etapas es el punto dulce para ~50 Estaciones.

## 14.C. Asignar Tipos para provocar viajes largos (Req 14.3)

El Tipo se asigna **a mano** para que ir de un Tipo a otro obligue a cruzar el mapa:

- **Portales** en los **extremos** del mapa → `square` ■ (que los viajes a un portal sean
  largos desde el centro).
- **Troncales** del eje central → `circle` ●.
- **Universidades** dispersas → `star` ★.
- Reparte `triangle` ▲ y `diamond` ◆ por **zonas alejadas** entre sí.

La idea es la misma que en la v1 pero a mayor escala: coloca cada Tipo concentrado en una
región distinta, de modo que un Pasajero que pide un Tipo tenga su destino lejos de su origen.
Eso hace que `d*_k` sea grande y que trazar buenas Líneas importe.

## 14.D. Conexidad por Etapa

Para **cada** Etapa `k`, el subgrafo `G[V_k]` (todas las Estaciones de Etapa ≤ k con las
Avenidas entre ellas) debe ser **conexo** (`DISCONNECTED_STAGE` si no lo es). Al añadir cada
bloque de Estaciones nuevas, **conéctalo con alguna Estación ya existente** de una Etapa igual
o anterior. La validación en vivo del editor marca la primera Etapa que quede desconectada.

## 14.E. Exportar y reemplazar

1. Cuando el editor **no muestre ningún error**, pulsa **Exportar JSON**.
2. **Guarda el contenido en `src/data/bogota.json`**, reemplazando por completo la v1.
3. El formato es el mismo de la sección 5 (solo `stations` y `edges`, sin Pesos; los calcula
   `loadMap`). Sin comentarios ni claves extra.

## 14.F. Después de reemplazar (pruebas 14.3 y balance 14.2)

- Las pruebas de `loadMap` sobre `bogota.json` (Task 14.3) comprueban que el mapa carga, que
  `G[V_k]` es conexo para **cada** Etapa `k` y que `(m − 1) · 7 ≤ 390`. Si usaste un snapshot,
  quedará **obsoleto**: regéneralo y reejecuta las pruebas:

  ```
  npx vitest -u        # regenera snapshots obsoletos
  npm test             # vuelve a correr toda la suite
  ```

- **Balance (Task 14.2):** con el mapa real cargado, el Equipo juega partidas de 390 s y fija
  la Tasa_de_Aparición, la velocidad de los Buses y los umbrales de Estrellas. Esos valores
  van en las constantes del Core y se registran en `docs/balance.md`. Los detalles están en
  `docs/balance.md` y en `docs/historias-usuario/HU-14.md`.

## Checklist del Mapa_Bogotá completo (Task 14.1)

- [ ] Hay **~50 Estaciones** y **~80 Avenidas** en total.
- [ ] La **Etapa 1 tiene exactamente 3 Estaciones** con **≥ 2 Tipos distintos**.
- [ ] Las Etapas son **contiguas desde 1** y hay **unas 10–16** (y en todo caso `m ≤ 56`).
- [ ] `(m − 1) · 7 ≤ 390` se cumple con margen para jugar.
- [ ] Los **Tipos** están repartidos por zonas para que los viajes entre Tipos sean largos
      (portales ■ en los extremos, troncales ●, universidades ★, y ▲/◆ dispersos).
- [ ] Ninguna pareja de Estaciones está tan junta que su **Peso** redondee a **< 1**.
- [ ] **Cada `G[V_k]` es conexo** para `k = 1 … m`.
- [ ] El **editor no muestra ningún error** de validación.
- [ ] El JSON exportado **reemplazó** `src/data/bogota.json` (ya no es la v1).
- [ ] Se **regeneró el snapshot** (`npx vitest -u`) y `npm test`, `npm run lint`,
      `npm run build` están en verde.

# Evidencias de las HU

Cuando se cierra una HU, su evidencia se guarda en `docs/evidencias/HU-XX/`, donde XX es el número de la HU con dos dígitos (Req 2.4). Por ejemplo, la de la HU-02 va en `docs/evidencias/HU-02/`. La sección "Evidencia" de cada HU (`docs/historias-usuario/`) dice qué se espera.

## Qué guardar

- **Capturas** (`.png`) de lo que se ve en pantalla: el Board, el editor, el HUD o las pantallas finales.
- **Salida de pruebas** (`.txt`) de `npm test` y, si aplica, de `npm run lint` y `npm run build`. En PowerShell, con la carpeta ya creada: `npm test 2>&1 | Out-File -Encoding utf8 docs\evidencias\HU-02\npm-test.txt`.
- **Enlaces** en un `enlaces.md`: el Issue, el Pull Request (`Closes #N`) y, según la HU, la URL de Vercel o el Video.

Usa nombres en minúsculas, sin espacios y que digan qué contienen, por ejemplo `board-etapa-1.png`, `npm-test.txt` o `enlaces.md`.

## Checklist de cierre por HU (para el Equipo)

El código y las pruebas de las HU-02 a HU-16 ya están en el repositorio (ver el estado en
[`../reparto.md`](../reparto.md)). Lo que falta es **humano**: cerrar cada Issue/PR en GitHub y
dejar su evidencia. El Asistente no ejecuta `git` ni `gh`; esto lo hace el Equipo.

Para cerrar una HU, crea `docs/evidencias/HU-XX/` y guarda:

- [ ] **Pruebas en verde** (`npm-test.txt`): salida de `npm test` (y, si aplica, `npm run lint`
      y `npm run build`). En PowerShell, con la carpeta creada:
      `npm test 2>&1 | Out-File -Encoding utf8 docs\evidencias\HU-XX\npm-test.txt`.
- [ ] **Capturas de la demo** (`.png`) de la parte que entrega esa HU: el Board, el `/editor`,
      el HUD, el botón Evaluar o las pantallas finales, según corresponda. La sección
      "Evidencia" de cada HU en [`../historias-usuario/`](../historias-usuario/) dice qué se espera.
- [ ] **Enlaces** (`enlaces.md`): el Issue `#N`, el Pull Request con `Closes #N` y, según la HU,
      la URL de Vercel (despliegue) o del Video.

Casos especiales:

- **HU-09 y HU-14 (mapa):** añadir una captura del Mapa de Bogotá en el `/editor` y confirmar
  que `src/data/bogota.json` está exportado.
- **HU-14 (balance):** adjuntar la tabla final de [`../balance.md`](../balance.md) con los
  valores jugados y capturas de partidas.
- **HU-15 (documento):** registrar en [`../uso-ia.md`](../uso-ia.md) quién revisó el documento
  matemático (sub-tarea 15.3).
- **HU-16 (video y cierre):** guardar el guion final o notas y una captura del Video, y
  comprobar que las URLs de Vercel y del Video están pegadas en el `README.md`.

Al mezclar cada Pull Request con `Closes #N`, el Issue se cierra y la tarjeta del GitHub Project
pasa a **Hecho**; así el tablero queda con **todas las HU cerradas** con su evidencia (Req 21.5).

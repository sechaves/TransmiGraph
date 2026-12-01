# Configuración de GitHub y Vercel (para Sergio)

Esta guía la ejecuta **Sergio** porque todo requiere su inicio de sesión en
GitHub y en Vercel. El Asistente no tiene acceso a esas cuentas, así que dejó
listos los archivos (`vercel.json`, `scripts/crear-issues.ps1`) y estas
instrucciones; aquí solo tienes que seguir los pasos y hacer los clics.

Repositorio: **`sechaves/TransmiGraph`**. App: Vite + React 19 + TypeScript,
SPA sin backend, build `npm run build` → carpeta `dist/`, rutas `/` y `/editor`.

Orden recomendado: **A → B → C → D → E**, y **F** queda como flujo de trabajo
permanente del equipo.

---

## A. Primer commit y push al repositorio

Todavía no hay nada subido. Desde la raíz del repo, en PowerShell:

1. Verifica que el remoto apunta al repo correcto:
   ```powershell
   git remote -v
   ```
   Si no aparece `origin  https://github.com/sechaves/TransmiGraph.git`, agrégalo:
   ```powershell
   git remote add origin https://github.com/sechaves/TransmiGraph.git
   ```
2. Revisa qué se va a subir (el `.gitignore` ya excluye los dos PDF, `node_modules` y `dist`):
   ```powershell
   git status
   ```
3. Agrega los archivos y haz el commit:
   ```powershell
   git add .
   git commit -m "Scaffold del proyecto y configuracion inicial"
   ```
4. Sube la rama principal:
   ```powershell
   git push -u origin main
   ```
   Si tu rama local se llama `master`, usa `git push -u origin master` (o renómbrala antes con `git branch -M main`).

---

## B. Crear los Issues de las historias de usuario

Las 16 HU están redactadas en `docs/historias-usuario/HU-02.md` … `HU-17.md`.
Hay dos caminos: con el script (rápido) o a mano.

### B.1 Opción con script (recomendada)

Requiere **GitHub CLI** (`gh`): instálalo desde <https://cli.github.com/> si no lo tienes.

1. Autentícate una sola vez:
   ```powershell
   gh auth login
   ```
   Elige **GitHub.com** → **HTTPS** → autenticación por navegador, y acepta.
2. Haz un ensayo que **no toca la red** y revisa los títulos y archivos que se usarían:
   ```powershell
   .\scripts\crear-issues.ps1 -DryRun
   ```
3. Crea los Issues de verdad (crea la etiqueta `historia-usuario` si falta y un Issue por HU):
   ```powershell
   .\scripts\crear-issues.ps1
   ```
4. (Opcional) Si ya creaste el Project del paso C y sabes su número `N`, puedes
   crear los Issues y agregarlos al tablero de una vez:
   ```powershell
   .\scripts\crear-issues.ps1 -ProjectNumber N
   ```

El script toma la **primera línea** de cada archivo (sin el `# `) como título del
Issue y el archivo completo como cuerpo, y le pone la etiqueta `historia-usuario`.
Ignora `README.md`: solo procesa `HU-*.md`.

### B.2 Opción a mano (sin CLI)

Por cada archivo `docs/historias-usuario/HU-XX.md`:

1. Abre <https://github.com/sechaves/TransmiGraph/issues> y haz clic en **New issue**.
2. Si aparece el selector de plantillas, elige **Historia de usuario** (`historia-usuario.md`).
   Si no, usa **Open a blank issue**.
3. Copia la **primera línea** del archivo (por ejemplo `HU-02: Modelo del mapa y validación`) como **título**, sin el `# `.
4. Pega el **resto del archivo** en el cuerpo.
5. En la barra derecha, en **Labels**, marca `historia-usuario` (créala la primera vez con **Edit labels → New label**, nombre `historia-usuario`).
6. Haz clic en **Submit new issue**.

Anota el número `#N` que GitHub asigna a cada Issue: lo necesitarás en los PR (paso F).

---

## C. Crear el GitHub Project (tablero) y vincularlo al repo

Objetivo: un tablero con las columnas **Backlog**, **En progreso**, **En revisión** y **Hecho**, enlazado al repo, con una tarjeta por cada HU.

1. Entra a <https://github.com/sechaves/TransmiGraph>.
2. En la barra superior del repo, haz clic en la pestaña **Projects**.
3. Haz clic en **Link a project** → **New project** (o ve a <https://github.com/users/sechaves/projects> y **New project**).
4. Elige la plantilla **Board** (tablero de columnas) y dale un nombre, por ejemplo `TransmiGraph`. Clic en **Create project**.
5. El tablero Board viene con las columnas por defecto **Todo**, **In Progress** y **Done**. Ajústalas a las del plan:
   - Renombra una columna: haz clic en su título (los tres puntos **⋯** de la columna → **Rename column** o edita el valor del campo **Status**).
   - Deja exactamente estas cuatro, en este orden: **Backlog**, **En progreso**, **En revisión**, **Hecho**.
   - Para agregar o quitar: usa **+ Add column** / el menú **⋯ → Delete**. En Projects, las columnas del Board son los valores del campo **Status**; también puedes editarlas en **⋯ (arriba a la derecha) → Settings → Status**.
6. Vincula el tablero al repositorio si no quedó enlazado en el paso 3: en el tablero, **⋯ → Settings → Manage access / Linked repositories** y agrega `sechaves/TransmiGraph`. (Enlazarlo desde la pestaña **Projects** del repo, como en el paso 2–3, ya lo deja vinculado.)
7. Agrega las HU como tarjetas:
   - **Si usaste el script con `-ProjectNumber N`** (paso B.4), las HU ya están en el tablero; solo arrástralas a **Backlog**.
   - **Si no**, en el tablero haz clic en **+ Add item** (abajo), escribe `#` y busca cada Issue de HU por su número o título, y añádelo. Repite para las 16 HU.
8. Coloca todas las tarjetas en la columna **Backlog** para empezar. El número `N` del Project aparece en la URL del tablero (`.../projects/N`): guárdalo por si corres el script con `-ProjectNumber`.

---

## D. Conectar Vercel y desplegar

El archivo `vercel.json` ya está en el repo y reescribe todas las rutas a
`/index.html`, para que `/editor` y cualquier ruta de React Router funcionen al
recargar la página.

1. Entra a <https://vercel.com> e inicia sesión **con tu cuenta de GitHub**.
2. En el panel, haz clic en **Add New…** → **Project**.
3. En **Import Git Repository**, busca **`sechaves/TransmiGraph`** y haz clic en **Import**.
   - Si no aparece, haz clic en **Adjust GitHub App Permissions** (o **Configure GitHub App**) y dale acceso de Vercel a ese repositorio.
4. En **Configure Project**, revisa:
   - **Framework Preset:** **Vite** (Vercel suele detectarlo solo).
   - **Build Command:** `npm run build`.
   - **Output Directory:** `dist`.
   - **Install Command:** déjalo por defecto (`npm install`).
   - No hace falta ninguna variable de entorno (la app no tiene backend).
5. Haz clic en **Deploy** y espera a que termine el build.
6. Cuando aparezca **Congratulations / Visit**, abre la URL pública (algo como
   `https://transmigraph.vercel.app`) y comprueba que carga `/` y que al entrar a
   `/editor` y recargar **no** da 404 (eso confirma que `vercel.json` funciona).
7. **Copia la URL pública**: la pegarás en el README en el paso E.

A partir de aquí, cada push a `main` dispara un despliegue de producción y cada
Pull Request genera un **Preview Deployment** con su propia URL.

---

## E. Pegar la URL de Vercel en el README (lo hace Sergio)

Con la URL del paso D:

1. Abre `README.md` en la raíz del repo.
2. Añade el enlace al despliegue, por ejemplo:
   ```markdown
   # TransmiGraph

   Juego web tipo Mini Metro sobre un mapa inspirado en Bogotá y TransMilenio.

   - **Demo (Vercel):** https://TU-URL.vercel.app
   ```
3. Commit y push:
   ```powershell
   git add README.md
   git commit -m "docs: agregar URL de Vercel al README"
   git push
   ```

(El enlace al Video se agrega más adelante, en la Task 16.)

---

## F. Flujo de trabajo por HU (rama → PR → evidencia)

Para cada historia de usuario, el equipo sigue este ciclo:

1. **Rama por HU** a partir de `main`:
   ```powershell
   git switch -c hu-02-modelo-mapa
   ```
   (usa un nombre corto que identifique la HU).
2. Trabaja, haz commits pequeños y sube la rama:
   ```powershell
   git push -u origin hu-02-modelo-mapa
   ```
3. Abre un **Pull Request** hacia `main`. En la **descripción** incluye
   `Closes #N`, donde `N` es el número del Issue de esa HU, para que el Issue se
   cierre automáticamente al mezclar el PR (Req 2.3). Mueve la tarjeta del Project
   a **En revisión**.
4. Guarda la **evidencia** del cumplimiento en `docs/evidencias/HU-XX/` (capturas,
   salida de `npm test`, enlaces), donde `XX` es el número de la HU con dos
   dígitos (Req 2.4).
5. Antes de pedir revisión, asegúrate de que `npm test`, `npm run lint` y
   `npm run build` están en verde.
6. Tras aprobar y mezclar el PR, la tarjeta pasa a **Hecho** y el Issue queda
   cerrado por el `Closes #N`.

---

## Resumen de archivos que dejó listos el Asistente

- `vercel.json` — rewrite de SPA: todas las rutas → `/index.html`.
- `scripts/crear-issues.ps1` — crea la etiqueta y un Issue por HU; admite `-ProjectNumber` y `-DryRun`.
- `docs/configuracion-github-vercel.md` — esta guía.

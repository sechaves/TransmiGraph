// ui/busTextures.ts — Texturas de los Buses por color de troncal.
//
// Módulo SIN componentes (helpers puros + constantes): vive aparte de Board.tsx
// para no violar `react-refresh/only-export-components` (un archivo de
// componentes no debe exportar también constantes/funciones).
//
// Cada color de `LINE_COLORS` (ids 0-9) tiene su propia imagen en
// `public/buses/`, que Vite sirve en `/buses/<color>.png`. El Bus elige la
// textura según el color de su Línea; si el color no está en el mapa, cae a la
// textura roja por defecto. Las imágenes apuntan a la IZQUIERDA (ver
// BUS_IMAGE_BASE_ROTATION en Board.tsx).
export const BUS_IMAGE_BY_COLOR: Readonly<Record<string, string>> = {
  '#e6194b': '/buses/rojo.png',
  '#3cb44b': '/buses/verde.png',
  '#4363d8': '/buses/azul.png',
  '#f58231': '/buses/naranja.png',
  '#911eb4': '/buses/morado.png',
  '#42d4f4': '/buses/cian.png',
  '#f032e6': '/buses/magenta.png',
  '#bfef45': '/buses/lima.png',
  '#fabed4': '/buses/rosa.png',
  '#469990': '/buses/teal.png',
}

// Textura de reserva cuando el color del Bus no tiene imagen propia (p. ej.
// colores de la paleta fuera de los ids 0-9, o un color personalizado).
export const BUS_IMAGE_FALLBACK = '/buses/rojo.png'

// Lista de todas las texturas de Bus, para precargarlas (evita que el primer
// Bus de cada color aparezca sin imagen mientras el PNG se descarga).
export const BUS_IMAGE_HREFS: readonly string[] = Object.values(BUS_IMAGE_BY_COLOR)

// Resuelve la textura de un Bus a partir del color de su Línea (normalizado a
// minúsculas para tolerar mayúsculas en el hex).
export function busImageForColor(color: string): string {
  return BUS_IMAGE_BY_COLOR[color.toLowerCase()] ?? BUS_IMAGE_FALLBACK
}

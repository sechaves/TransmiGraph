// Setup solo del proyecto jsdom: agrega los matchers de jest-dom a Vitest y
// desmonta los componentes montados tras cada prueba (RTL no hace auto-cleanup
// cuando Vitest corre sin globals), para que los renders no se acumulen entre
// pruebas y aparezcan elementos duplicados.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})
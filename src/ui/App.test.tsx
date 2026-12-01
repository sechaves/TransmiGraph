import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App (prueba de humo de rutas)', () => {
  // Req 1.6: renderizar la Game_App en `/` y en `/editor` sin lanzar errores.
  it('monta la página de juego en la ruta /', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('heading', { name: 'TransmiGraph' }),
    ).toBeInTheDocument()
  })

  it('monta el Map_Editor en la ruta /editor', () => {
    render(
      <MemoryRouter initialEntries={['/editor']}>
        <App />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('heading', { name: 'Editor de mapas' }),
    ).toBeInTheDocument()
  })
})

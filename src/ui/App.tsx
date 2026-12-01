import { Route, Routes } from 'react-router-dom'
import EditorPage from './pages/EditorPage'
import GamePage from './pages/GamePage'

/**
 * Define las rutas de la Game_App: `/` para el juego y `/editor` para el
 * Map_Editor. No incluye el Router para poder montarlo con distintos routers
 * (BrowserRouter en producción, MemoryRouter en las pruebas). Req 1.5.
 */
function App() {
  return (
    <Routes>
      <Route path="/" element={<GamePage />} />
      <Route path="/editor" element={<EditorPage />} />
    </Routes>
  )
}

export default App

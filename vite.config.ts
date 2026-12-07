/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        // Core: TypeScript puro, sin DOM (Req 4.3)
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/core/**/*.test.ts'],
        },
      },
      {
        // UI: React + SVG con jsdom + React Testing Library (Req 1.3)
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          // `.test.tsx` para componentes React y `.test.ts` para lógica pura
          // de UI (p. ej. `lineOffsets.ts`), que no monta DOM pero vive en src/ui.
          include: ['src/ui/**/*.test.tsx', 'src/ui/**/*.test.ts'],
          setupFiles: ['./src/ui/test-setup.ts'],
        },
      },
    ],
  },
})

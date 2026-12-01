import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // Req 4: el Core es TypeScript puro y no puede importar la UI ni React.
    files: ['src/core/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              message: 'El Core (src/core) no puede importar React (Req 4).',
            },
            {
              name: 'react-dom',
              message: 'El Core (src/core) no puede importar react-dom (Req 4).',
            },
          ],
          patterns: [
            {
              group: ['**/ui/**', '**/ui', '../ui', '../ui/**'],
              message:
                'El Core (src/core) no puede importar desde src/ui (Req 4).',
            },
          ],
        },
      ],
    },
  },
])

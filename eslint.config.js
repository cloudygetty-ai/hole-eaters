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
    rules: {
      // Allow an intentionally-discarded destructured/parameter binding to be named `_foo`
      // instead of forcing an eslint-disable comment at every such call site.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
    },
  },
  {
    // Test-only mock of Supabase's wire protocol: RPC args and DB rows are
    // intentionally untyped (it mirrors an untyped JSON API), so `any` here
    // models the real shape better than a cast-laden `unknown` would.
    files: ['e2e/fake-backend.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
])

import { defineConfig } from 'vitest/config';

// `vitest run --mode unit` (npm run test:unit) pula os testes de banco.
// Definido aqui, e não na linha de comando, para funcionar igual no PowerShell e no bash.
export default defineConfig(({ mode }) => ({
  test: {
    env: mode === 'unit' ? { SKIP_DB_TESTS: '1' } : {},
  },
}));

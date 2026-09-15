import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: {
    // App.jsx usa __APP_VERSION__ definita da Vite: nei test serve un valore
    __APP_VERSION__: JSON.stringify('test'),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
    // I test di render usano React; i servizi sono puri
    globals: false,
  },
});

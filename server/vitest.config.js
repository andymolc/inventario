import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./test/global-setup.js'],
    setupFiles: ['./test/setup.js'],
    // Todos los archivos comparten la base inventario_test: se ejecutan de a uno.
    fileParallelism: false,
  },
});

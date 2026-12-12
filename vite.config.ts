/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Plain static build: Render serves dist/, the Android shell loads the same site.
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: { target: 'es2020', sourcemap: true },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
    globals: false,
  },
});

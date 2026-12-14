import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const rawBase = env.VITE_BASE_PATH?.trim() || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base: normalizedBase,
    plugins: [react(), tailwindcss()],
    worker: {
      format: 'es',
    },
    optimizeDeps: {
      exclude: ['ooz-wasm'],
    },
    build: {
      target: 'es2022',
      sourcemap: false,
    },
  };
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 3000 }, test: { include: ['tests/**/*.test.ts'], testTimeout: 300000 }, server: { port: 5199, strictPort: true } });

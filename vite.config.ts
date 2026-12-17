import { defineConfig } from 'vite';
import { pwa } from './build/pwa-plugin';

// Base path: BASE_PATH env or `vite build --base=/play/gravity-flip/`. Defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [pwa('gravity-flip')],
  server: { host: '127.0.0.1', port: 5741, strictPort: true },
  preview: { host: '127.0.0.1', port: 5742, strictPort: true },
});

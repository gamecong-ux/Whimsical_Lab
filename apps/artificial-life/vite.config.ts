import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // index.html は生命圏（デモ）、lab.html はこれまでの実験室
  build: { rollupOptions: { input: ['index.html', 'lab.html'] } },
  server: { port: 5196, strictPort: true },
});

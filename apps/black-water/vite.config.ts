import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Web 版（Cloudflare Pages）として公開する。dist/ をそのまま配信する。
export default defineConfig({
  plugins: [react()],
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build must run straight from disk (file://), where browsers refuse to load
// module scripts from separate files. So all JS and CSS are inlined into
// dist/index.html, and the remaining assets (the BGM) use relative paths.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
});

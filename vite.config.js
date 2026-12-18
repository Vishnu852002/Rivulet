import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveBuildMeta } from './scripts/sync-version.mjs';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const { buildNumber, commit } = resolveBuildMeta();

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_NUMBER__: JSON.stringify(buildNumber),
    __COMMIT_HASH__: JSON.stringify(commit),
  },
  server: {
    port: 5173,
    watch: {
      ignored: ['**/bin/**', '**/release/**', '**/target/**', '**/src-tauri/**'],
    },
  },
});

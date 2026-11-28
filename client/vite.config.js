import { readFileSync, writeFileSync } from 'node:fs';
// Public build assets only; the server negotiates these .gz files.
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'public-asset-gzip',
    // Compress the files Vite actually wrote. Compressing during generateBundle
    // captured unfinished code (__VITE_PRELOAD__) and broke lazy-loaded OCR.
    writeBundle(options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(fileName)) continue;
        const file = join(options.dir, fileName);
        writeFileSync(file + '.gz', gzipSync(readFileSync(file)));
      }
    },
  }],
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});

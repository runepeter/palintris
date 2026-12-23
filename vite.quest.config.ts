import { readdirSync, readFileSync, statSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** VR-klienten får eget domene, så siden må ligge på roten av bygget. */
const serveAtRoot: Plugin = {
  name: 'quest-index',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['quest.html'];
    if (page !== undefined) page.fileName = 'index.html';
  },
};

/** Filene appen på brillene trenger. De ligger utenfor `public`, så webspillet ikke får dem. */
const questApp: Plugin = {
  name: 'quest-app',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' }],
  generateBundle() {
    for (const file of readdirSync('quest-app/site', { recursive: true, encoding: 'utf8' })) {
      const path = `quest-app/site/${file}`;
      if (!file.endsWith('.DS_Store') && statSync(path).isFile()) this.emitFile({ type: 'asset', fileName: file, source: readFileSync(path) });
    }
  },
};

/** Eget bygg, slik at merge til main ikke publiserer VR-klienten sammen med webspillet. */
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [serveAtRoot, questApp],
  build: {
    outDir: 'dist-quest',
    target: 'ES2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: 'quest.html' },
  },
  server: { host: '127.0.0.1', port: 5180, strictPort: true, open: false },
  preview: { host: '127.0.0.1', port: 5181, strictPort: true },
});

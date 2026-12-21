import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
// @ts-expect-error modul JavaScript biasa
import { HEADER_ISOLASI, layaniApi } from './server/rute.js';

const BERKAS_PUBLIK = ['/manifest.webmanifest', '/ikon.svg', '/ikon-192.png', '/ikon-512.png'];

function apiLokal(): Plugin {
  return {
    name: 'api-lokal',
    configureServer(server) {
      if (existsSync('.env')) process.loadEnvFile('.env');
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) void layaniApi(req, res);
        else next();
      });
    },
  };
}

function pekerjaLayanan(): Plugin {
  return {
    name: 'pekerja-layanan',
    apply: 'build',
    generateBundle(_, bundle) {
      const daftar = ['/', ...BERKAS_PUBLIK, ...Object.keys(bundle).filter((n) => n.startsWith('assets/')).map((n) => `/${n}`)];
      const versi = createHash('sha256').update(daftar.join()).digest('hex').slice(0, 12);
      const kode = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSI__', versi)
        .replace("['__DAFTAR__']", JSON.stringify(daftar));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: kode });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiLokal(), pekerjaLayanan()],
  server: { port: 8107, headers: HEADER_ISOLASI },
});

import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEADER_ISOLASI, layaniApi } from './rute.js';

const AKAR = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(AKAR, 'dist');
const PORT = Number(process.env.PORT ?? 8107);

if (existsSync(join(AKAR, '.env'))) process.loadEnvFile(join(AKAR, '.env'));
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('Folder dist belum ada. Jalankan "npm run build" dulu.');
  process.exit(1);
}

const JENIS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/')) return await layaniApi(req, res);
    // Link pendek: sama dengan rewrite /f/:kode di vercel.json.
    if (req.url.startsWith('/f/')) {
      req.url = `/api/pendek?kode=${encodeURIComponent(req.url.slice(3).split(/[/?#]/)[0])}`;
      return await layaniApi(req, res);
    }
    let jalur = decodeURIComponent(req.url.split('?')[0]);
    if (jalur === '/' || jalur === '/pengaturan') jalur = '/index.html';
    const berkas = normalize(join(DIST, jalur));
    if (!berkas.startsWith(DIST + sep)) return res.writeHead(403).end();
    const isi = await readFile(berkas);
    res
      .writeHead(200, {
        ...HEADER_ISOLASI,
        'Content-Type': JENIS[extname(berkas)] ?? 'application/octet-stream',
        'Cache-Control': jalur.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      })
      .end(isi);
  } catch (e) {
    const tidakAda = e.code === 'ENOENT' || e.code === 'EISDIR' || e instanceof URIError;
    if (!tidakAda) console.error(e);
    if (!res.headersSent) res.writeHead(tidakAda ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(tidakAda ? 'Halaman tidak ditemukan' : 'Server bermasalah');
  }
});

// Hanya localhost: browser memblokir kamera di alamat LAN tanpa HTTPS, jadi membuka port ke jaringan tidak ada gunanya.
server.listen(PORT, 'localhost', () => {
  console.log(`Booth:      http://localhost:${PORT}/`);
  console.log(`Pengaturan: http://localhost:${PORT}/pengaturan`);
});

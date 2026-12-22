import { callback, mulai, pasang, putus, status, tautanPasang, token } from './drive.js';

// Peta ini meniru folder api/ supaya alamatnya sama di komputer lokal dan di Vercel.
const RUTE = {
  'GET /api/drive/status': status,
  'GET /api/drive/mulai': mulai,
  'GET /api/drive/callback': callback,
  'POST /api/drive/token': token,
  'POST /api/drive/putus': putus,
  'POST /api/drive/tautan': tautanPasang,
  'GET /api/drive/pasang': pasang,
};

export const HEADER_ISOLASI = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export async function layaniApi(req, res) {
  const jalur = req.url.split('?')[0];
  const penangan = RUTE[`${req.method} ${jalur}`];
  if (!penangan) {
    res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"kode":"tidak_ada"}');
    return;
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v) headers.set(k, String(v));
  const jawab = await penangan(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers }));
  const keluar = Object.fromEntries(jawab.headers);
  const kuki = jawab.headers.getSetCookie();
  if (kuki.length) keluar['set-cookie'] = kuki;
  res.writeHead(jawab.status, keluar).end(Buffer.from(await jawab.arrayBuffer()));
}

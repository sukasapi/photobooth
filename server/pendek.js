import { randomInt } from 'node:crypto';
import { asal, tersambung } from './drive.js';
import { gudang, perintah } from './gudang.js';

// Tanpa 0, o, 1, i, l: huruf yang mudah tertukar saat diketik dari layar.
const HURUF = 'abcdefghjkmnpqrstuvwxyz23456789';
const PANJANG = 8;
const UMUR = 365 * 24 * 60 * 60;
const POLA_KODE = new RegExp(`^[${HURUF}]{${PANJANG}}$`);
const POLA_ID = /^[\w-]{10,100}$/;
const TUJUAN = {
  folder: (id) => `https://drive.google.com/drive/folders/${id}`,
  berkas: (id) => `https://drive.google.com/file/d/${id}/view`,
};

const kodeAcak = () => Array.from({ length: PANJANG }, () => HURUF[randomInt(HURUF.length)]).join('');
const tujuanSah = (jenis, id) => typeof jenis === 'string' && Object.hasOwn(TUJUAN, jenis) && typeof id === 'string' && POLA_ID.test(id);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function halaman(status, judul, isi) {
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${judul}</title></head><body style="margin:0;padding:2rem 1.25rem;font:500 1.05rem/1.5 system-ui,sans-serif;background:#123f35;color:#f6f4ef"><h1 style="margin:0 0 .5rem;font-size:1.5rem">${judul}</h1><p style="margin:0;color:#c9dad4">${isi}</p></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

const hilang = () => halaman(404, 'Link foto tidak ditemukan', 'Periksa lagi hurufnya, atau scan kode QR di layar booth.');

/** POST /api/drive/pendek, di bawah /api/drive supaya kuki sambungan ikut terkirim.
 * Booth meminta kode pendek untuk folder sesi atau satu foto di Drive. Kode yang sama dipakai ulang untuk tujuan yang sama. */
export async function buatPendek(request) {
  const g = gudang();
  if (!g) return json({ kode: 'belum_dikonfigurasi' }, 503);
  // Hanya booth yang tersambung ke Drive. Tanpa ini, siapa pun bisa memakai alamatmu untuk mengalihkan ke folder Drive mana saja.
  if (!tersambung(request)) return json({ kode: 'belum_tersambung' }, 401);
  const isi = await request.json().catch(() => null);
  if (!tujuanSah(isi?.jenis, isi?.id)) return json({ kode: 'tidak_sah' }, 400);
  const tujuan = `${isi.jenis}:${isi.id}`;
  try {
    let kode = await perintah(g, 'GET', `pb:tujuan:${tujuan}`);
    for (let i = 0; !kode && i < 5; i++) {
      const calon = kodeAcak();
      if ((await perintah(g, 'SET', `pb:f:${calon}`, tujuan, 'NX', 'EX', UMUR)) === 'OK') {
        kode = calon;
        await perintah(g, 'SET', `pb:tujuan:${tujuan}`, kode, 'EX', UMUR);
      }
    }
    if (!kode) throw new Error('Lima kode acak sudah terpakai semua');
    return json({ kode, tautan: `${asal(request)}/f/${kode}` });
  } catch (e) {
    console.error(e);
    return json({ kode: 'gudang_gagal' }, 502);
  }
}

/** Tamu membuka alamat/f/kode, lalu dialihkan ke folder atau foto di Drive. */
export async function bukaPendek(request) {
  const kode = (new URL(request.url).searchParams.get('kode') ?? '').trim().toLowerCase();
  const g = gudang();
  if (!g || !POLA_KODE.test(kode)) return hilang();
  let tujuan;
  try {
    tujuan = await perintah(g, 'GET', `pb:f:${kode}`);
  } catch (e) {
    console.error(e);
    return halaman(503, 'Coba sebentar lagi', 'Link foto belum bisa dibuka. Muat ulang halaman ini dalam beberapa saat.');
  }
  const [, jenis, id] = /^(\w+):(.+)$/.exec(typeof tujuan === 'string' ? tujuan : '') ?? [];
  if (!tujuanSah(jenis, id)) return hilang();
  return new Response(null, { status: 302, headers: { Location: TUJUAN[jenis](id), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

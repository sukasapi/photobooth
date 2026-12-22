import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { gudang } from './gudang.js';

const URL_IZIN = 'https://accounts.google.com/o/oauth2/v2/auth';
const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_CABUT = 'https://oauth2.googleapis.com/revoke';
const CAKUPAN = 'https://www.googleapis.com/auth/drive.file';

const KUKI_DRIVE = 'pb_drive';
const KUKI_STATE = 'pb_state';
// Chrome memotong umur kuki di 400 hari. Umurnya diperpanjang setiap token diminta.
const UMUR_KUKI_DRIVE = 400 * 24 * 60 * 60;
// Kode untuk perangkat lain hanya berlaku sebentar, karena siapa pun yang memegangnya bisa memakai Drive pemilik.
const UMUR_KODE_PASANG = 10 * 60_000;

function konfigurasi() {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: rahasia, KUNCI_SESI: kunci } = process.env;
  if (!id || !rahasia || !kunci || kunci.length < 32) return null;
  return { id, rahasia, kunci: createHash('sha256').update(kunci).digest() };
}

function sandikan(teks, kunci) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', kunci, iv);
  const isi = Buffer.concat([c.update(teks, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), isi]).toString('base64url');
}

function bukaSandi(teks, kunci) {
  try {
    const b = Buffer.from(teks, 'base64url');
    const d = createDecipheriv('aes-256-gcm', kunci, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function asal(request) {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  const skema = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ?? url.protocol.replace(':', '');
  return `${skema}://${host}`;
}

function kuki(request, nama) {
  for (const bagian of (request.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === nama) return v.join('=');
  }
  return null;
}

function buatKuki(request, nama, nilai, umur) {
  const aman = asal(request).startsWith('https:') ? '; Secure' : '';
  return `${nama}=${nilai}; Path=/api/drive; HttpOnly; SameSite=Lax; Max-Age=${umur}${aman}`;
}

function json(data, status = 200, kukiBaru) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  if (kukiBaru) headers.append('Set-Cookie', kukiBaru);
  return new Response(JSON.stringify(data), { status, headers });
}

function alihkan(tujuan, daftarKuki = []) {
  const headers = new Headers({ Location: tujuan, 'Cache-Control': 'no-store' });
  for (const k of daftarKuki) headers.append('Set-Cookie', k);
  return new Response(null, { status: 302, headers });
}

const keHalaman = (request, hasil, daftarKuki) =>
  alihkan(`${asal(request)}/pengaturan?drive=${hasil}#drive`, daftarKuki);

const alamatCallback = (request) => `${asal(request)}/api/drive/callback`;

function mintaToken(isi) {
  return fetch(URL_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(isi),
    signal: AbortSignal.timeout(9000),
  });
}

function tokenTersimpan(request, conf) {
  const nilai = kuki(request, KUKI_DRIVE);
  return nilai ? bukaSandi(nilai, conf.kunci) : null;
}

export function tersambung(request) {
  const conf = konfigurasi();
  return Boolean(conf && tokenTersimpan(request, conf));
}

export function status(request) {
  const conf = konfigurasi();
  return json({
    dikonfigurasi: Boolean(conf),
    tersambung: Boolean(conf && tokenTersimpan(request, conf)),
    alamatCallback: alamatCallback(request),
    pendek: Boolean(gudang()),
  });
}

export function mulai(request) {
  const conf = konfigurasi();
  if (!conf) return keHalaman(request, 'belum_dikonfigurasi');
  const state = randomBytes(24).toString('base64url');
  const tujuan = new URL(URL_IZIN);
  tujuan.search = new URLSearchParams({
    client_id: conf.id,
    redirect_uri: alamatCallback(request),
    response_type: 'code',
    scope: CAKUPAN,
    access_type: 'offline',
    // Tanpa "consent", Google hanya memberi refresh token pada persetujuan pertama.
    prompt: 'consent',
    state,
  }).toString();
  return alihkan(tujuan.toString(), [buatKuki(request, KUKI_STATE, state, 600)]);
}

export async function callback(request) {
  const conf = konfigurasi();
  if (!conf) return keHalaman(request, 'belum_dikonfigurasi');
  const q = new URL(request.url).searchParams;
  const hapusState = buatKuki(request, KUKI_STATE, '', 0);

  const harap = Buffer.from(kuki(request, KUKI_STATE) ?? '');
  const datang = Buffer.from(q.get('state') ?? '');
  if (!harap.length || harap.length !== datang.length || !timingSafeEqual(harap, datang)) {
    return keHalaman(request, 'sesi_kedaluwarsa', [hapusState]);
  }
  if (q.get('error') || !q.get('code')) return keHalaman(request, 'ditolak', [hapusState]);

  try {
    const r = await mintaToken({
      code: q.get('code'),
      client_id: conf.id,
      client_secret: conf.rahasia,
      redirect_uri: alamatCallback(request),
      grant_type: 'authorization_code',
    });
    const data = await r.json();
    if (!r.ok || !data.refresh_token) return keHalaman(request, 'google_gagal', [hapusState]);
    if (!String(data.scope ?? '').split(' ').includes(CAKUPAN)) {
      return keHalaman(request, 'izin_kurang', [hapusState]);
    }
    return keHalaman(request, 'tersambung', [
      hapusState,
      buatKuki(request, KUKI_DRIVE, sandikan(data.refresh_token, conf.kunci), UMUR_KUKI_DRIVE),
    ]);
  } catch {
    return keHalaman(request, 'google_gagal', [hapusState]);
  }
}

export async function token(request) {
  const conf = konfigurasi();
  if (!conf) return json({ kode: 'belum_dikonfigurasi' }, 503);
  const segar = tokenTersimpan(request, conf);
  if (!segar) return json({ kode: 'belum_tersambung' }, 401);

  let r, data;
  try {
    r = await mintaToken({
      client_id: conf.id,
      client_secret: conf.rahasia,
      refresh_token: segar,
      grant_type: 'refresh_token',
    });
    data = await r.json();
  } catch {
    return json({ kode: 'google_gagal' }, 502);
  }
  if (data.error === 'invalid_grant') {
    return json({ kode: 'dicabut' }, 401, buatKuki(request, KUKI_DRIVE, '', 0));
  }
  if (!r.ok || !data.access_token) return json({ kode: 'google_gagal' }, 502);
  return json(
    { token: data.access_token, berlaku: data.expires_in ?? 3600 },
    200,
    buatKuki(request, KUKI_DRIVE, kuki(request, KUKI_DRIVE), UMUR_KUKI_DRIVE),
  );
}

/** Tautan untuk perangkat lain. Isinya sambungan Drive browser ini, tersandi dan berbatas waktu, jadi tanpa izin Google ulang. */
export function tautanPasang(request) {
  const conf = konfigurasi();
  if (!conf) return json({ kode: 'belum_dikonfigurasi' }, 503);
  const segar = tokenTersimpan(request, conf);
  if (!segar) return json({ kode: 'belum_tersambung' }, 401);
  const sampai = Date.now() + UMUR_KODE_PASANG;
  const kode = sandikan(JSON.stringify({ pasang: segar, sampai }), conf.kunci);
  return json({ tautan: `${asal(request)}/api/drive/pasang?kode=${kode}`, sampai });
}

export function pasang(request) {
  const conf = konfigurasi();
  if (!conf) return keHalaman(request, 'belum_dikonfigurasi');
  let isi = null;
  try {
    isi = JSON.parse(bukaSandi(new URL(request.url).searchParams.get('kode') ?? '', conf.kunci) ?? 'null');
  } catch {
    // Isi kuki biasa juga tersandi dengan kunci yang sama, tapi bukan JSON, jadi tidak bisa dipakai sebagai kode.
  }
  if (typeof isi?.pasang !== 'string' || typeof isi.sampai !== 'number') return keHalaman(request, 'kode_salah');
  if (isi.sampai < Date.now()) return keHalaman(request, 'kode_kedaluwarsa');
  return keHalaman(request, 'dipasangkan', [buatKuki(request, KUKI_DRIVE, sandikan(isi.pasang, conf.kunci), UMUR_KUKI_DRIVE)]);
}

export async function putus(request) {
  const conf = konfigurasi();
  const segar = conf && tokenTersimpan(request, conf);
  if (segar) {
    await fetch(URL_CABUT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: segar }),
      signal: AbortSignal.timeout(9000),
    }).catch(() => {});
  }
  return json({ ok: true }, 200, buatKuki(request, KUKI_DRIVE, '', 0));
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callback, mulai, pasang, putus, status, tautanPasang, token } from '../server/drive.js';
import { buatPendek, bukaPendek } from '../server/pendek.js';

const CAKUPAN = 'https://www.googleapis.com/auth/drive.file';
const minta = (jalur, kuki = '', headers = {}) => new Request(`http://localhost:8107${jalur}`, { headers: { cookie: kuki, ...headers } });
const jawabGoogle = (isi, kode = 200) => vi.fn(async () => new Response(JSON.stringify(isi), { status: kode }));
const kukiDari = (r) => r.headers.getSetCookie().map((k) => k.split(';')[0]).join('; ');

async function sambungkan() {
  const awal = mulai(minta('/api/drive/mulai'));
  const state = new URL(awal.headers.get('location')).searchParams.get('state');
  vi.stubGlobal('fetch', jawabGoogle({ access_token: 'a', refresh_token: 'segar-rahasia', scope: CAKUPAN }));
  return callback(minta(`/api/drive/callback?code=x&state=${state}`, kukiDari(awal)));
}

beforeEach(() => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'id-uji');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'rahasia-uji');
  vi.stubEnv('KUNCI_SESI', 'k'.repeat(40));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('mulai', () => {
  it('meminta hanya izin drive.file dengan refresh token', () => {
    const u = new URL(mulai(minta('/api/drive/mulai')).headers.get('location'));
    expect(u.host).toBe('accounts.google.com');
    expect(u.searchParams.get('scope')).toBe(CAKUPAN);
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:8107/api/drive/callback');
  });

  it('memakai https dan kuki Secure di belakang proxy Vercel', () => {
    const r = mulai(minta('/api/drive/mulai', '', { 'x-forwarded-host': 'booth.vercel.app', 'x-forwarded-proto': 'https' }));
    expect(new URL(r.headers.get('location')).searchParams.get('redirect_uri')).toBe('https://booth.vercel.app/api/drive/callback');
    expect(r.headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Lax; .*Secure/);
  });

  it('menolak dengan jelas ketika Client ID atau kunci belum diisi', () => {
    vi.stubEnv('KUNCI_SESI', 'pendek');
    expect(mulai(minta('/api/drive/mulai')).headers.get('location')).toContain('drive=belum_dikonfigurasi');
  });
});

describe('callback', () => {
  it('menyimpan refresh token dalam bentuk tersandi', async () => {
    const r = await sambungkan();
    expect(r.headers.get('location')).toBe('http://localhost:8107/pengaturan?drive=tersambung#drive');
    const kuki = kukiDari(r);
    expect(kuki).toContain('pb_drive=');
    expect(kuki).not.toContain('segar-rahasia');
    expect((await status(minta('/api/drive/status', kuki)).json()).tersambung).toBe(true);
  });

  it('menolak state yang tidak cocok tanpa menghubungi Google', async () => {
    const f = jawabGoogle({});
    vi.stubGlobal('fetch', f);
    const r = await callback(minta('/api/drive/callback?code=x&state=palsu', 'pb_state=asli1'));
    expect(r.headers.get('location')).toContain('drive=sesi_kedaluwarsa');
    expect(f).not.toHaveBeenCalled();
  });

  it('mengenali izin Drive yang tidak dicentang', async () => {
    const awal = mulai(minta('/api/drive/mulai'));
    const state = new URL(awal.headers.get('location')).searchParams.get('state');
    vi.stubGlobal('fetch', jawabGoogle({ refresh_token: 'x', scope: 'openid' }));
    const r = await callback(minta(`/api/drive/callback?code=x&state=${state}`, kukiDari(awal)));
    expect(r.headers.get('location')).toContain('drive=izin_kurang');
    expect(kukiDari(r)).not.toContain('pb_drive');
  });
});

describe('token', () => {
  it('menukar kuki dengan access token, dan tidak membocorkan refresh token', async () => {
    const kuki = kukiDari(await sambungkan());
    vi.stubGlobal('fetch', jawabGoogle({ access_token: 'akses', expires_in: 3599 }));
    const r = await token(minta('/api/drive/token', kuki));
    expect(await r.json()).toEqual({ token: 'akses', berlaku: 3599 });
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('menolak kuki yang diubah', async () => {
    const kuki = kukiDari(await sambungkan()).replace(/pb_drive=./, (k) => k.slice(0, -1) + (k.endsWith('A') ? 'B' : 'A'));
    expect((await token(minta('/api/drive/token', kuki))).status).toBe(401);
  });

  it('menghapus kuki ketika Google mencabut izin', async () => {
    const kuki = kukiDari(await sambungkan());
    vi.stubGlobal('fetch', jawabGoogle({ error: 'invalid_grant' }, 400));
    const r = await token(minta('/api/drive/token', kuki));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ kode: 'dicabut' });
    expect(r.headers.getSetCookie()[0]).toContain('Max-Age=0');
  });

  it('mempertahankan kuki ketika Google hanya tidak bisa dihubungi', async () => {
    const kuki = kukiDari(await sambungkan());
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('putus'))));
    const r = await token(minta('/api/drive/token', kuki));
    expect(r.status).toBe(502);
    expect(r.headers.getSetCookie()).toEqual([]);
  });
});

describe('menyambungkan perangkat lain dengan kode', () => {
  const kirim = (jalur, kuki = '', headers = {}) => new Request(`http://localhost:8107${jalur}`, { method: 'POST', headers: { cookie: kuki, ...headers } });
  const buatKode = async (kuki) => (await tautanPasang(kirim('/api/drive/tautan', kuki))).json();
  const pakai = (tautan) => pasang(minta(new URL(tautan).pathname + new URL(tautan).search));

  it('hanya browser yang sudah tersambung yang bisa membuat kode', async () => {
    expect((await tautanPasang(kirim('/api/drive/tautan'))).status).toBe(401);
  });

  it('perangkat baru tersambung tanpa izin Google, memakai sambungan yang sama', async () => {
    const { tautan, sampai } = await buatKode(kukiDari(await sambungkan()));
    expect(tautan).toMatch(/^http:\/\/localhost:8107\/api\/drive\/pasang\?kode=/);
    expect(tautan).not.toContain('segar-rahasia');
    expect(sampai - Date.now()).toBeGreaterThan(9 * 60_000);

    const f = jawabGoogle({ access_token: 'akses', expires_in: 3599 });
    vi.stubGlobal('fetch', f);
    const r = pakai(tautan);
    expect(r.headers.get('location')).toBe('http://localhost:8107/pengaturan?drive=dipasangkan#drive');
    const kukiBaru = kukiDari(r);
    expect(kukiBaru).not.toContain('segar-rahasia');
    expect((await status(minta('/api/drive/status', kukiBaru)).json()).tersambung).toBe(true);
    await token(minta('/api/drive/token', kukiBaru));
    expect(String(f.mock.calls[0][1].body)).toContain('refresh_token=segar-rahasia');
  });

  it('memakai alamat https di Vercel', async () => {
    const kuki = kukiDari(await sambungkan());
    const vercel = { 'x-forwarded-host': 'booth.vercel.app', 'x-forwarded-proto': 'https' };
    const { tautan } = await (await tautanPasang(kirim('/api/drive/tautan', kuki, vercel))).json();
    expect(tautan).toMatch(/^https:\/\/booth\.vercel\.app\/api\/drive\/pasang\?kode=/);
  });

  it('menolak kode yang sudah lewat 10 menit', async () => {
    const { tautan } = await buatKode(kukiDari(await sambungkan()));
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000 + 1000 });
    try {
      const r = pakai(tautan);
      expect(r.headers.get('location')).toContain('drive=kode_kedaluwarsa');
      expect(r.headers.getSetCookie()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('menolak kode yang diubah, kode kosong, dan isi kuki yang dipakai sebagai kode', async () => {
    const kuki = kukiDari(await sambungkan());
    const { tautan } = await buatKode(kuki);
    const ubah = tautan.replace(/kode=(.)/, (_, c) => `kode=${c === 'A' ? 'B' : 'A'}`);
    const isiKuki = kuki.match(/pb_drive=([^;]+)/)[1];
    for (const t of [ubah, 'http://localhost:8107/api/drive/pasang', `http://localhost:8107/api/drive/pasang?kode=${isiKuki}`]) {
      const r = pakai(t);
      expect(r.headers.get('location')).toContain('drive=kode_salah');
      expect(r.headers.getSetCookie()).toEqual([]);
    }
  });
});

it('putus mencabut izin di Google dan menghapus kuki', async () => {
  const kuki = kukiDari(await sambungkan());
  const f = jawabGoogle({});
  vi.stubGlobal('fetch', f);
  const r = await putus(minta('/api/drive/putus', kuki));
  expect(String(f.mock.calls[0][1].body)).toBe('token=segar-rahasia');
  expect(r.headers.getSetCookie()[0]).toContain('Max-Age=0');
});

describe('link pendek', () => {
  const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123';
  const mintaPendek = (isi, kuki, headers = {}) =>
    new Request('http://localhost:8107/api/drive/pendek', { method: 'POST', headers: { cookie: kuki, 'content-type': 'application/json', ...headers }, body: JSON.stringify(isi) });
  const buka = (kode) => bukaPendek(minta(`/api/pendek?kode=${encodeURIComponent(kode)}`));

  function gudangPalsu() {
    const data = new Map();
    const f = vi.fn(async (url, init) => {
      if (url !== 'https://kv.uji' || init.headers.Authorization !== 'Bearer token-kv') return new Response('{"error":"Unauthorized"}', { status: 401 });
      const [cmd, k, v, ...opsi] = JSON.parse(init.body);
      if (cmd === 'GET') return new Response(JSON.stringify({ result: data.get(k) ?? null }));
      if (cmd === 'SET') {
        if (opsi.includes('NX') && data.has(k)) return new Response('{"result":null}');
        data.set(k, v);
        return new Response('{"result":"OK"}');
      }
      return new Response('{"error":"ERR unknown command"}', { status: 400 });
    });
    vi.stubGlobal('fetch', f);
    return { data, f };
  }

  async function kukiBooth() {
    const kuki = kukiDari(await sambungkan());
    vi.stubEnv('KV_REST_API_URL', 'https://kv.uji/');
    vi.stubEnv('KV_REST_API_TOKEN', 'token-kv');
    return kuki;
  }

  it('mati dengan jelas kalau Upstash belum diatur', async () => {
    const kuki = kukiDari(await sambungkan());
    expect((await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, kuki))).status).toBe(503);
    expect((await status(minta('/api/drive/status', kuki)).json()).pendek).toBe(false);
  });

  it('hanya booth yang tersambung ke Drive yang boleh membuat kode', async () => {
    await kukiBooth();
    const { f } = gudangPalsu();
    expect((await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, ''))).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('menolak tujuan selain folder atau berkas Drive', async () => {
    const kuki = await kukiBooth();
    const { f } = gudangPalsu();
    for (const isi of [{ jenis: 'constructor', id: ID }, { jenis: 'folder', id: 'https://jahat.example/x' }, { jenis: 'folder' }, { jenis: 'berkas', id: 'pendek' }]) {
      expect((await buatPendek(mintaPendek(isi, kuki))).status).toBe(400);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('membuat kode 8 huruf tanpa huruf mirip, dan kode yang sama untuk tujuan yang sama', async () => {
    const kuki = await kukiBooth();
    const { data } = gudangPalsu();
    const satu = await (await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, kuki, { 'x-forwarded-host': 'booth.vercel.app', 'x-forwarded-proto': 'https' }))).json();
    expect(satu.kode).toMatch(/^[a-hjkmnp-z2-9]{8}$/);
    expect(satu.tautan).toBe(`https://booth.vercel.app/f/${satu.kode}`);
    expect(data.get(`pb:f:${satu.kode}`)).toBe(`folder:${ID}`);
    expect((await (await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, kuki))).json()).kode).toBe(satu.kode);
    expect((await (await buatPendek(mintaPendek({ jenis: 'berkas', id: ID }, kuki))).json()).kode).not.toBe(satu.kode);
    expect(await (await status(minta('/api/drive/status', kuki))).json()).toMatchObject({ pendek: true });
  });

  it('mengalihkan tamu ke folder atau foto di Drive, huruf besar juga diterima', async () => {
    const kuki = await kukiBooth();
    gudangPalsu();
    const folder = (await (await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, kuki))).json()).kode;
    const berkas = (await (await buatPendek(mintaPendek({ jenis: 'berkas', id: ID }, kuki))).json()).kode;
    const r = await buka(` ${folder.toUpperCase()} `);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe(`https://drive.google.com/drive/folders/${ID}`);
    expect((await buka(berkas)).headers.get('location')).toBe(`https://drive.google.com/file/d/${ID}/view`);
  });

  it('kode tidak dikenal atau isi gudang aneh menampilkan halaman tidak ditemukan', async () => {
    await kukiBooth();
    const { data, f } = gudangPalsu();
    data.set('pb:f:abcdefgh', 'lain:https://jahat.example');
    for (const kode of ['abcdefgh', 'zzzzzzzz']) {
      const r = await buka(kode);
      expect(r.status).toBe(404);
      expect(await r.text()).toContain('Link foto tidak ditemukan');
    }
    const panggilan = f.mock.calls.length;
    expect((await buka('../../etc')).status).toBe(404);
    expect((await buka('abc0o1il')).status).toBe(404);
    expect(f.mock.calls.length).toBe(panggilan);
  });

  it('gangguan Upstash tidak membocorkan isi galat', async () => {
    const kuki = await kukiBooth();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"WRONGPASS rahasia"}', { status: 401 })));
    const diam = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await buatPendek(mintaPendek({ jenis: 'folder', id: ID }, kuki));
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('rahasia');
    expect((await buka('abcdefgh')).status).toBe(503);
    diam.mockRestore();
  });
});

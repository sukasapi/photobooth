import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Panggilan {
  url: string;
  method: string;
  badan: string;
}

let panggilan: Panggilan[];
let aturan: (p: Panggilan) => Response | Promise<Response> | undefined;

const json = (isi: unknown, status = 200) => new Response(JSON.stringify(isi), { status });
const galat = (status: number, reason: string) => json({ error: { message: reason, errors: [{ reason }] } }, status);

function googleNormal(p: Panggilan): Response {
  if (p.url === '/api/drive/status') return json({ dikonfigurasi: true, tersambung: true, alamatCallback: 'x' });
  if (p.url === '/api/drive/token') return json({ token: 't', berlaku: 3600 });
  if (p.url.includes('/about')) return json({ user: { emailAddress: 'uji@example.com' }, storageQuota: { usage: '1', limit: '10' } });
  if (p.url.includes('generateIds')) return json({ ids: Array.from({ length: 20 }, (_, i) => `id-${panggilan.length}-${i}`) });
  if (p.url.includes('/upload/')) return json({ id: 'x' });
  if (p.url.includes('/permissions')) return json({ id: 'p' });
  if (p.url.includes('/files?fields=id')) return json({ id: `folder-${panggilan.length}` });
  throw new Error(`Permintaan tak dikenal: ${p.url}`);
}

const ke = (potongan: string) => panggilan.filter((p) => p.url.includes(potongan));

async function siapkan() {
  vi.resetModules();
  const db = await import('../src/lib/db');
  const sinkron = await import('../src/lib/sinkron');
  const pengaturan = await import('../src/lib/pengaturan');
  const drive = await import('../src/lib/drive');
  const tambah = async (id: string, lain = {}) =>
    db.simpanFoto(
      {
        id, acara: 'Ulang tahun', format: 'strip', dibuat: Date.now(), mini: new Blob(['m']), ukuran: 1,
        status: 'menunggu', percobaan: 0, cobaLagi: 0, dicetak: 0, ...lain,
      },
      new Blob([`isi-${id}`], { type: 'image/jpeg' }),
    );
  return { db, sinkron, pengaturan, drive, tambah };
}

beforeEach(() => {
  panggilan = [];
  aturan = () => undefined;
  const simpanan = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => simpanan.get(k) ?? null,
    setItem: (k: string, v: string) => simpanan.set(k, v),
  });
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('navigator', {
    onLine: true,
    locks: { request: (_: string, __: unknown, kerja: (k: object) => unknown) => kerja({}) },
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const p = { url, method: init.method ?? 'GET', badan: init.body instanceof Blob ? await init.body.text() : String(init.body ?? '') };
    panggilan.push(p);
    return (await aturan(p)) ?? googleNormal(p);
  });
});

describe('sinkronisasi ke Drive', () => {
  it('mengunggah berkas, membuka link publik per file, lalu menandai terunggah', async () => {
    const { db, sinkron, tambah } = await siapkan();
    await tambah('a');
    await sinkron.picuSinkron();
    const foto = (await db.ambilFoto('a'))!;
    expect(foto.status).toBe('terunggah');
    expect(ke('/upload/')[0]!.badan).toContain('isi-a');
    expect(ke('/upload/')[0]!.badan).toContain(`"id":"${foto.driveId}"`);
    expect(ke('/permissions')[0]!.url).toContain(`/files/${foto.driveId}/permissions`);
    expect(JSON.parse(ke('/permissions')[0]!.badan)).toEqual({ type: 'anyone', role: 'reader' });
  });

  it('memakai satu folder untuk acara yang sama dan ID berbeda untuk tiap foto', async () => {
    const { db, sinkron, tambah } = await siapkan();
    await tambah('a');
    await tambah('b');
    await sinkron.picuSinkron();
    expect(ke('/files?fields=id')).toHaveLength(1);
    const [a, b] = [await db.ambilFoto('a'), await db.ambilFoto('b')];
    expect(a!.driveId).not.toBe(b!.driveId);
  });

  describe('sesi strip dan satu foto', () => {
    const buatSesi = () => ke('/files?fields=id').filter((p) => p.badan.includes('"id":'));
    /** Google menolak membuat file dengan ID yang sudah dipakai. */
    const folderNyata = () => {
      const ada = new Set<string>();
      return (p: Panggilan) => {
        if (!p.url.includes('/files?fields=id') || !p.badan.includes('"id":')) return undefined;
        const { id } = JSON.parse(p.badan);
        if (ada.has(id)) return galat(409, 'fileIdInUse');
        ada.add(id);
        return json({ id });
      };
    };

    it('mengunggah keduanya ke satu folder sesi yang dibuka untuk link', async () => {
      const { db, sinkron, tambah } = await siapkan();
      aturan = folderNyata();
      await tambah('s', { sesi: 'sesi-1' });
      await tambah('t', { sesi: 'sesi-1', format: 'tunggal' });
      await sinkron.picuSinkron();
      const [s, t] = [(await db.ambilFoto('s'))!, (await db.ambilFoto('t'))!];
      expect([s.status, t.status]).toEqual(['terunggah', 'terunggah']);
      expect(s.folderSesi).toBeTruthy();
      expect(t.folderSesi).toBe(s.folderSesi);
      expect(s.folderSesi).not.toBe(s.driveId);
      const folder = JSON.parse(buatSesi()[0]!.badan);
      expect(folder).toMatchObject({ id: s.folderSesi, mimeType: 'application/vnd.google-apps.folder' });
      expect(folder.parents).toHaveLength(1);
      expect(folder.parents[0]).not.toBe(s.folderSesi);
      for (const u of ke('/upload/')) expect(u.badan).toContain(`"parents":["${s.folderSesi}"]`);
      expect(ke(`/files/${s.folderSesi}/permissions`)).toHaveLength(1);
      expect(buatSesi()).toHaveLength(1);
    });

    it('memakai folder yang QR-nya sudah dipegang tamu', async () => {
      const { db, sinkron, tambah, drive } = await siapkan();
      await sinkron.periksaSambungan();
      aturan = folderNyata();
      await tambah('s', { sesi: 'sesi-1', folderSesi: 'qr-sesi' });
      await tambah('t', { sesi: 'sesi-1', folderSesi: 'qr-sesi', format: 'tunggal' });
      await sinkron.picuSinkron();
      expect(buatSesi().map((p) => JSON.parse(p.badan).id)).toEqual(['qr-sesi']);
      expect(drive.tautanQr((await db.ambilFoto('t'))!)).toBe('https://drive.google.com/drive/folders/qr-sesi');
    });

    it('meminta ID folder baru untuk kedua foto ketika Google menolak ID-nya', async () => {
      const { db, sinkron, tambah } = await siapkan();
      const nyata = folderNyata();
      let tolak = true;
      aturan = (p) => {
        if (tolak && p.badan.includes('"id":"lama"')) return galat(400, 'invalid');
        return nyata(p);
      };
      await sinkron.periksaSambungan();
      await tambah('s', { sesi: 'sesi-1', folderSesi: 'lama' });
      await tambah('t', { sesi: 'sesi-1', folderSesi: 'lama', format: 'tunggal' });
      await sinkron.picuSinkron();
      expect((await db.ambilFoto('s'))!.folderSesi).toBeUndefined();
      tolak = false;
      await sinkron.picuSinkron(true);
      const [s, t] = [(await db.ambilFoto('s'))!, (await db.ambilFoto('t'))!];
      expect([s.status, t.status]).toEqual(['terunggah', 'terunggah']);
      expect(s.folderSesi).not.toBe('lama');
      expect(t.folderSesi).toBe(s.folderSesi);
    });
  });

  it('foto tanpa sesi tetap memakai QR filenya sendiri', async () => {
    const { db, sinkron, tambah, drive } = await siapkan();
    await tambah('a');
    await sinkron.picuSinkron();
    const a = (await db.ambilFoto('a'))!;
    expect(drive.tautanQr(a)).toBe(`https://drive.google.com/file/d/${a.driveId}/view`);
    expect(ke('/upload/')[0]!.badan).not.toContain(`"parents":["${a.driveId}"]`);
  });

  it('menganggap 409 sebagai berhasil, karena unggahan sebelumnya sudah sampai', async () => {
    const { db, sinkron, tambah } = await siapkan();
    aturan = (p) => (p.url.includes('/upload/') ? galat(409, 'fileIdInUse') : undefined);
    await tambah('a');
    await sinkron.picuSinkron();
    expect((await db.ambilFoto('a'))!.status).toBe('terunggah');
  });

  it('menyimpan foto dan QR yang sama ketika internet putus lalu kembali', async () => {
    const { db, sinkron, tambah } = await siapkan();
    let putus = true;
    aturan = (p) => {
      if (putus && p.url.includes('/upload/')) throw new TypeError('Failed to fetch');
      return undefined;
    };
    await sinkron.periksaSambungan();
    await tambah('a', { driveId: 'qr-dipegang-tamu' });
    await sinkron.picuSinkron();
    let foto = (await db.ambilFoto('a'))!;
    expect(foto.status).toBe('menunggu');
    expect(foto.cobaLagi).toBeGreaterThan(Date.now());

    putus = false;
    await sinkron.picuSinkron();
    expect(ke('/upload/')).toHaveLength(1);

    await sinkron.picuSinkron(true);
    foto = (await db.ambilFoto('a'))!;
    expect(foto.status).toBe('terunggah');
    expect(foto.driveId).toBe('qr-dipegang-tamu');
  });

  it('tidak mengunggah ulang berkas ketika hanya pembukaan link yang gagal', async () => {
    const { db, sinkron, tambah } = await siapkan();
    let gagal = true;
    aturan = (p) => (gagal && p.url.includes('/permissions') ? galat(500, 'backendError') : undefined);
    await tambah('a');
    await sinkron.picuSinkron();
    gagal = false;
    await sinkron.picuSinkron(true);
    expect(ke('/upload/')).toHaveLength(1);
    expect((await db.ambilFoto('a'))!.status).toBe('terunggah');
  });

  it('membuat folder baru ketika folder acara dihapus di Drive', async () => {
    const { db, sinkron, tambah } = await siapkan();
    let hilang = true;
    aturan = (p) => (hilang && p.url.includes('/upload/') ? galat(404, 'notFound') : undefined);
    await tambah('a');
    await sinkron.picuSinkron();
    hilang = false;
    await sinkron.picuSinkron(true);
    expect(ke('/files?fields=id')).toHaveLength(2);
    expect((await db.ambilFoto('a'))!.status).toBe('terunggah');
  });

  it('berhenti dan memberi tahu saat Drive penuh atau izin dicabut', async () => {
    const { sinkron, tambah, drive } = await siapkan();
    aturan = (p) => (p.url.includes('/upload/') ? galat(403, 'storageQuotaExceeded') : undefined);
    await tambah('a');
    await tambah('b');
    await sinkron.picuSinkron();
    expect(ke('/upload/')).toHaveLength(1);
    expect(sinkron.keadaanSinkron().galat).toContain('penuh');

    drive.lupakanToken();
    aturan = (p) => (p.url === '/api/drive/token' ? json({ kode: 'dicabut' }, 401) : undefined);
    await sinkron.picuSinkron(true);
    expect(sinkron.keadaanSinkron().sambungan).toBe('dicabut');
  });

  it('memperbarui token sekali ketika Google menjawab 401', async () => {
    const { db, sinkron, tambah } = await siapkan();
    let pertama = true;
    aturan = (p) => {
      if (!p.url.includes('/upload/') || !pertama) return undefined;
      pertama = false;
      return galat(401, 'authError');
    };
    await tambah('a');
    await sinkron.picuSinkron();
    expect(ke('/api/drive/token')).toHaveLength(2);
    expect((await db.ambilFoto('a'))!.status).toBe('terunggah');
  });
});

it('melepas ID file lama ketika akun Google diganti', async () => {
  const { db, sinkron, tambah } = await siapkan();
  await sinkron.periksaSambungan();
  await tambah('a', { driveId: 'id-akun-lama' });
  await tambah('b', { driveId: 'id-sudah-terunggah', status: 'terunggah' });
  aturan = (p) => (p.url.includes('/about') ? json({ user: { emailAddress: 'lain@example.com' }, storageQuota: { usage: '1' } }) : undefined);
  await sinkron.periksaSambungan();
  await sinkron.picuSinkron();
  const a = (await db.ambilFoto('a'))!;
  expect(a.status).toBe('terunggah');
  expect(a.driveId).not.toBe('id-akun-lama');
  expect((await db.ambilFoto('b'))!.driveId).toBe('id-sudah-terunggah');
});

describe('hapus otomatis', () => {
  const lama = Date.now() - 40 * 86_400_000;

  it('mati secara bawaan', async () => {
    const { db, sinkron, tambah } = await siapkan();
    await tambah('a', { dibuat: lama, status: 'terunggah' });
    await sinkron.bersihkanFotoLama();
    expect(await db.ambilFoto('a')).toBeDefined();
  });

  it('tidak pernah menghapus foto yang belum sampai di Drive', async () => {
    const { db, sinkron, pengaturan, tambah } = await siapkan();
    pengaturan.ubahPengaturan({ hapusSetelahHari: 30 });
    await tambah('sudah', { dibuat: lama, status: 'terunggah' });
    await tambah('belum', { dibuat: lama });
    await tambah('baru', { status: 'terunggah' });
    await sinkron.bersihkanFotoLama();
    expect((await db.daftarFoto(10)).map((f) => f.id).sort()).toEqual(['baru', 'belum']);
    expect(await db.ambilBerkas('sudah')).toBeUndefined();
  });
});

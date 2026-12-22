import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface BerkasDrive {
  meta: Record<string, any>;
  isi: Blob;
  dibuang: boolean;
  urutan: number;
}

/** Drive tiruan yang dipakai bersama oleh semua browser dalam satu tes. */
let drive: Map<string, BerkasDrive>;
let nomor: number;
let email: string;
let cegat: (url: string, method: string) => Response | Promise<void> | undefined;

const json = (isi: unknown, status = 200) => new Response(JSON.stringify(isi), { status });

async function pecah(badan: Blob, jenis: string): Promise<{ meta: any; isi: Blob }> {
  const batas = jenis.split('boundary=')[1]!;
  const teks = await badan.text();
  const meta = JSON.parse(teks.split('\r\n\r\n')[1]!.split(`\r\n--${batas}`)[0]!);
  const kepala = teks.indexOf('\r\n\r\n', teks.indexOf(`\r\n--${batas}\r\n`)) + 4;
  return { meta, isi: new Blob([teks.slice(kepala, teks.lastIndexOf(`\r\n--${batas}--`))]) };
}

async function google(url: string, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? 'GET';
  const dicegat = await cegat(url, method);
  if (dicegat) return dicegat;
  if (url === '/api/drive/status') return json({ dikonfigurasi: true, tersambung: true, alamatCallback: 'x' });
  if (url === '/api/drive/token') return json({ token: 't', berlaku: 3600 });
  if (url.includes('/about')) return json({ user: { emailAddress: email }, storageQuota: { usage: '1' } });
  if (url.includes('generateIds')) return json({ ids: ['a', 'b'] });
  if (url.startsWith('https://sesi/')) {
    const kunci = url.slice(13);
    drive.get(kunci)!.isi = init.body as Blob;
    return json({ id: kunci });
  }
  const id = url.match(/\/files\/([^/?]+)/)?.[1];
  if (url.includes('uploadType=resumable')) {
    const kunci = id ?? `berkas-${++nomor}`;
    drive.set(kunci, { meta: JSON.parse(String(init.body)), isi: new Blob([]), dibuang: false, urutan: ++nomor });
    return new Response('', { headers: { Location: `https://sesi/${kunci}` } });
  }
  if (url.includes('/upload/')) {
    const { meta, isi } = await pecah(init.body as Blob, (init.headers as Record<string, string>)['Content-Type']!);
    const kunci = id ?? `berkas-${++nomor}`;
    const lama = drive.get(kunci);
    drive.set(kunci, { meta: { ...lama?.meta, ...meta }, isi, dibuang: false, urutan: ++nomor });
    return json({ id: kunci });
  }
  if (!id) {
    const cocok = [...drive].filter(([, b]) => !b.dibuang && b.meta.appProperties?.photobooth === 'pengaturan').sort((a, b) => b[1].urutan - a[1].urutan);
    return json({ files: cocok.slice(0, 1).map(([i]) => ({ id: i })) });
  }
  const b = drive.get(id);
  if (!b) return json({ error: { message: 'File not found' } }, 404);
  if (method === 'PATCH') b.dibuang = JSON.parse(String(init.body)).trashed;
  if (url.includes('alt=media')) return new Response(b.isi);
  return json({ id, trashed: b.dibuang, appProperties: b.meta.appProperties });
}

/** Browser baru: penyimpanannya sendiri, Drive-nya sama. */
function browserBaru() {
  const simpanan = new Map<string, string>();
  const basisData = new IDBFactory();
  return async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', { getItem: (k: string) => simpanan.get(k) ?? null, setItem: (k: string, v: string) => simpanan.set(k, v) });
    vi.stubGlobal('indexedDB', basisData);
    const { pengaturan, ubahPengaturan, tandaiBerubah } = await import('../src/lib/pengaturan');
    const { samakanPengaturan, keadaanSamakan } = await import('../src/lib/samakan');
    const { gantiTempelan, kunciTempelan } = await import('../src/lib/tampilan');
    const { baca } = await import('../src/lib/db');
    await (await import('../src/lib/sinkron')).periksaSambungan();
    return {
      pengaturan,
      ubah: ubahPengaturan,
      samakan: samakanPengaturan,
      status: () => keadaanSamakan().status,
      keadaan: keadaanSamakan,
      pasangBingkai: async (isi: string | undefined) => {
        await gantiTempelan('strip', isi === undefined ? undefined : new Blob([isi], { type: 'image/png' }));
        tandaiBerubah();
      },
      bingkai: async () => (await baca<Blob>(kunciTempelan('strip')))?.text(),
    };
  };
}

const aktif = () => [...drive.values()].filter((b) => !b.dibuang).map((b) => b.meta.name as string);

beforeEach(() => {
  drive = new Map();
  nomor = 0;
  email = 'uji@example.com';
  cegat = () => undefined;
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('navigator', { onLine: true, locks: { request: (_: string, __: unknown, kerja: (k: object) => unknown) => kerja({}) } });
  vi.stubGlobal('fetch', google);
});

describe('pengaturan di beberapa browser', () => {
  it('browser baru mengambil pengaturan dan bingkai yang sudah ada', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Ulang tahun Raka', warnaKertas: '#1F6F5C', footer: '', hitungMundur: 3, modeFoto: 'pilih', fotoTunggal: 'tambahan' });
    await a.pasangBingkai('gambar-bingkai');
    await a.samakan();
    expect(a.status()).toBe('sama');

    const b = await browserBaru()();
    await b.samakan();
    expect(b.pengaturan()).toMatchObject({ acara: 'Ulang tahun Raka', warnaKertas: '#1F6F5C', footer: '', hitungMundur: 3, modeFoto: 'pilih', fotoTunggal: 'tambahan' });
    expect(await b.bingkai()).toBe('gambar-bingkai');
    expect(b.status()).toBe('sama');
  });

  it('browser yang belum pernah diatur tidak menitipkan pengaturan kosong', async () => {
    const a = await browserBaru()();
    await a.samakan();
    expect(drive.size).toBe(0);
  });

  it('kamera, printer, dan hapus otomatis tidak ikut ke browser lain', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'X', sumberKamera: 'canon', idKamera: 'kamera-a', printer: true, kertas: 'a4', tepiMm: 5, hapusSetelahHari: 7 });
    await a.samakan();
    const b = await browserBaru()();
    b.ubah({ idKamera: 'kamera-b' });
    await b.samakan();
    expect(b.pengaturan()).toMatchObject({ acara: 'X', sumberKamera: 'perangkat', idKamera: 'kamera-b', printer: false, kertas: '4x6', tepiMm: 0, hapusSetelahHari: 0 });
    expect(await [...drive.values()][0]!.isi.text()).not.toContain('kamera-a');
  });

  it('perubahan berikutnya berjalan dua arah tanpa menggandakan file', async () => {
    const [bukaA, bukaB] = [browserBaru(), browserBaru()];
    let a = await bukaA();
    a.ubah({ acara: 'Satu' });
    await a.samakan();
    const b = await bukaB();
    await b.samakan();
    b.ubah({ acara: 'Dua' });
    await b.samakan();
    a = await bukaA();
    await a.samakan();
    expect(a.pengaturan().acara).toBe('Dua');
    expect(aktif()).toEqual(['Photobooth - pengaturan.json']);
  });

  it('bertanya dulu ketika kedua browser sudah telanjur diatur berbeda', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Dari A' });
    await a.samakan();
    const bukaB = browserBaru();
    let b = await bukaB();
    b.ubah({ acara: 'Dari B' });
    await b.samakan();
    expect(b.keadaan()).toEqual({ status: 'bentrok', acaraDrive: 'Dari A' });
    expect(b.pengaturan().acara).toBe('Dari B');

    b = await bukaB();
    await b.samakan('drive');
    expect(b.pengaturan().acara).toBe('Dari A');
    expect(b.status()).toBe('sama');
  });

  it('memilih pengaturan browser ini menggantikan yang di Drive', async () => {
    const bukaA = browserBaru();
    let a = await bukaA();
    a.ubah({ acara: 'Dari A' });
    await a.samakan();
    const b = await browserBaru()();
    b.ubah({ acara: 'Dari B' });
    await b.samakan('sini');
    a = await bukaA();
    await a.samakan();
    expect(a.pengaturan().acara).toBe('Dari B');
  });

  it('tidak bertanya ketika isinya kebetulan sama', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Sama' });
    await a.samakan();
    const b = await browserBaru()();
    b.ubah({ acara: 'Sama' });
    await b.samakan();
    expect(b.status()).toBe('sama');
  });

  it('bingkai yang diganti atau dilepas ikut berubah, dan gambar lamanya dibuang dari Drive', async () => {
    const [bukaA, bukaB] = [browserBaru(), browserBaru()];
    let a = await bukaA();
    await a.pasangBingkai('lama');
    await a.samakan();
    let b = await bukaB();
    await b.samakan();
    await b.pasangBingkai('baru');
    await b.samakan();
    a = await bukaA();
    await a.samakan();
    expect(await a.bingkai()).toBe('baru');
    expect(aktif().filter((n) => n.includes('bingkai'))).toHaveLength(1);

    await a.pasangBingkai(undefined);
    await a.samakan();
    b = await bukaB();
    await b.samakan();
    expect(await b.bingkai()).toBeUndefined();
    expect(aktif()).toEqual(['Photobooth - pengaturan.json']);
  });

  it('gambar bingkai yang tidak berubah tidak diunggah ulang', async () => {
    const a = await browserBaru()();
    await a.pasangBingkai('tetap');
    await a.samakan();
    let unggahan = 0;
    cegat = (url) => void (url.includes('/upload/') && unggahan++);
    a.ubah({ acara: 'Nama baru' });
    await a.samakan();
    expect(unggahan).toBe(1);
  });

  it('perubahan yang diketik selagi mengunduh tidak tertimpa', async () => {
    const [bukaA, bukaB] = [browserBaru(), browserBaru()];
    const a = await bukaA();
    a.ubah({ acara: 'Pertama' });
    await a.samakan();
    const b = await bukaB();
    cegat = (url) => void (url.includes('alt=media') && b.ubah({ acara: 'Sedang diketik' }));
    await b.samakan();
    expect(b.pengaturan().acara).toBe('Sedang diketik');
  });

  it('tetap mengingat perubahan ketika internet putus, lalu mengirimnya nanti', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Offline' });
    cegat = (url) => {
      if (url.includes('googleapis')) throw new TypeError('Failed to fetch');
      return undefined;
    };
    await a.samakan();
    expect(drive.size).toBe(0);
    expect(a.status()).toBe('tertunda');
    cegat = () => undefined;
    await a.samakan();
    expect(await [...drive.values()][0]!.isi.text()).toContain('Offline');
  });

  it('gambar bingkai di atas 5 MB sampai utuh ke browser lain', async () => {
    const besar = 'x'.repeat(6_000_000);
    const a = await browserBaru()();
    await a.pasangBingkai(besar);
    const alamat: string[] = [];
    cegat = (url) => void alamat.push(url);
    await a.samakan();
    expect(alamat.filter((u) => u.includes('uploadType=resumable'))).toHaveLength(1);
    const b = await browserBaru()();
    await b.samakan();
    expect((await b.bingkai()) === besar).toBe(true);
  });

  it('izin Google yang dicabut membuat browser meminta disambungkan lagi', async () => {
    const buka = browserBaru();
    const a = await buka();
    a.ubah({ acara: 'X' });
    const { lupakanToken } = await import('../src/lib/drive');
    const { keadaanSinkron } = await import('../src/lib/sinkron');
    lupakanToken();
    cegat = (url) => (url === '/api/drive/token' ? json({ kode: 'dicabut' }, 401) : undefined);
    await a.samakan();
    expect(keadaanSinkron().sambungan).toBe('dicabut');
  });

  it('berganti akun Google tidak menimpa pengaturan di browser ini diam-diam', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Akun lain' });
    await a.samakan();
    const bukaB = browserBaru();
    let b = await bukaB();
    await b.samakan();
    email = 'kedua@example.com';
    b = await bukaB();
    drive.values().next().value!.isi = new Blob([JSON.stringify({ pengaturan: { acara: 'Milik akun kedua' }, bingkai: {} })]);
    await b.samakan();
    expect(b.status()).toBe('bentrok');
    expect(b.pengaturan().acara).toBe('Akun lain');
  });

  it('melaporkan file Drive yang rusak tanpa menyentuh pengaturan', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Aman' });
    await a.samakan();
    [...drive.values()][0]!.isi = new Blob(['{rusak']);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const b = await browserBaru()();
    await b.samakan();
    expect(b.keadaan()).toMatchObject({ status: 'gagal' });
    expect(b.keadaan().galat).toContain('Hapus file itu');
    expect(b.pengaturan().acara).toBe('Photobooth');
  });

  it('nilai yang jenisnya salah di Drive diabaikan', async () => {
    const a = await browserBaru()();
    a.ubah({ acara: 'Benar' });
    await a.samakan();
    [...drive.values()][0]!.isi = new Blob([JSON.stringify({ pengaturan: { acara: 'Benar', hitungMundur: 'lima', printer: true }, bingkai: {} })]);
    const b = await browserBaru()();
    await b.samakan();
    expect(b.pengaturan()).toMatchObject({ acara: 'Benar', hitungMundur: 5, printer: false });
  });
});

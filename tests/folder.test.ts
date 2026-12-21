import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let izin: PermissionState;
let galatTulis: DOMException | undefined;

function folderTiruan(name: string) {
  const isi = new Map<string, string>();
  const folder = {
    name,
    isi,
    queryPermission: async () => izin,
    requestPermission: async () => (izin = 'granted'),
    getDirectoryHandle: async (sub: string) => ({
      getFileHandle: async (nama: string) => ({
        createWritable: async () => {
          let data = '';
          return {
            write: async (b: ArrayBuffer) => {
              if (galatTulis) throw galatTulis;
              data = new TextDecoder().decode(b);
            },
            close: async () => void isi.set(`${sub}/${nama}`, data),
            abort: async () => {},
          };
        },
      }),
    }),
  };
  return folder;
}

async function siapkan() {
  vi.resetModules();
  const db = await import('../src/lib/db');
  const folder = await import('../src/lib/folder');
  const tambah = (id: string, lain = {}) =>
    db.simpanFoto(
      {
        id, acara: 'Ulang tahun', format: 'strip', dibuat: Date.now(), mini: new Blob(['m']), ukuran: 1,
        status: 'menunggu', percobaan: 0, cobaLagi: 0, dicetak: 0, ...lain,
      },
      new Blob([`isi-${id}`], { type: 'image/jpeg' }),
    );
  const pilih = async (f: ReturnType<typeof folderTiruan>) => {
    vi.stubGlobal('showDirectoryPicker', async () => f);
    await folder.pilihFolder();
  };
  return { db, folder, tambah, pilih };
}

beforeEach(() => {
  izin = 'granted';
  galatTulis = undefined;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  // Browser bisa menyimpan pegangan folder di IndexedDB, sedangkan tiruannya berisi fungsi yang tidak bisa digandakan.
  vi.stubGlobal('structuredClone', <T>(x: T) => x);
  vi.stubGlobal('navigator', {
    onLine: true,
    locks: { request: (_: string, __: unknown, kerja: (k: object) => unknown) => kerja({}) },
  });
  vi.stubGlobal('showDirectoryPicker', async () => folderTiruan('Bawaan'));
});

describe('folder penyimpanan', () => {
  it('menyalin foto baru ke subfolder acara, dan hanya sekali', async () => {
    const { db, folder, tambah, pilih } = await siapkan();
    await tambah('foto-lama', { dibuat: Date.now() - 60_000 });
    const f = folderTiruan('Pesta');
    await pilih(f);
    await tambah('abcd-1');
    await folder.salinKeFolder();
    expect([...f.isi.values()]).toEqual(['isi-abcd-1']);
    expect([...f.isi.keys()][0]).toMatch(/^Ulang tahun\/\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_strip_abcd\.jpg$/);
    expect((await db.ambilFoto('abcd-1'))!.diFolder).toBe(true);
    expect(folder.keadaanFolder()).toMatchObject({ status: 'siap', nama: 'Pesta', menunggu: 0 });

    f.isi.clear();
    await folder.salinKeFolder();
    expect(f.isi.size).toBe(0);
  });

  it('menunggu izin, lalu menyalin foto yang tertinggal setelah diizinkan', async () => {
    const { folder, tambah, pilih } = await siapkan();
    const f = folderTiruan('Pesta');
    await pilih(f);
    izin = 'prompt';
    await tambah('a');
    await folder.salinKeFolder();
    expect(f.isi.size).toBe(0);
    expect(folder.keadaanFolder()).toMatchObject({ status: 'perlu_izin', menunggu: 1 });

    await folder.izinkanFolder();
    expect(f.isi.size).toBe(1);
    expect(folder.keadaanFolder()).toMatchObject({ status: 'siap', menunggu: 0 });
  });

  it('tidak menandai tersalin ketika gagal, dan memindahkan sisanya ke folder pengganti', async () => {
    const { db, folder, tambah, pilih } = await siapkan();
    await pilih(folderTiruan('Penuh'));
    galatTulis = new DOMException('penuh', 'QuotaExceededError');
    await tambah('a');
    await folder.salinKeFolder();
    expect((await db.ambilFoto('a'))!.diFolder).toBeUndefined();
    expect(folder.keadaanFolder()).toMatchObject({ menunggu: 1, galat: expect.stringContaining('penuh') });

    galatTulis = undefined;
    const pengganti = folderTiruan('Pengganti');
    await pilih(pengganti);
    expect([...pengganti.isi.values()]).toEqual(['isi-a']);
    expect(folder.keadaanFolder().galat).toBeUndefined();
  });

  it('mempertahankan folder lama ketika pemilih dibatalkan', async () => {
    const { folder, pilih } = await siapkan();
    await pilih(folderTiruan('Pesta'));
    vi.stubGlobal('showDirectoryPicker', async () => {
      throw new DOMException('batal', 'AbortError');
    });
    await folder.pilihFolder();
    expect(folder.keadaanFolder().nama).toBe('Pesta');
  });

  it('berhenti menyalin setelah folder dilepas', async () => {
    const { folder, tambah, pilih } = await siapkan();
    const f = folderTiruan('Pesta');
    await pilih(f);
    await folder.lepasFolder();
    await tambah('a');
    await folder.salinKeFolder();
    expect(f.isi.size).toBe(0);
    expect(folder.keadaanFolder()).toMatchObject({ status: 'kosong', menunggu: 0 });
  });

  it.each([
    ['Rina & Budi 12/12', 'Rina & Budi 12-12'],
    ['Pesta?', 'Pesta-'],
    ['Ulang tahun.', 'Ulang tahun'],
    ['..', 'Photobooth'],
    ['CON', '_CON'],
  ])('nama acara %s menjadi folder %s', async (acara, harapan) => {
    const { folder } = await siapkan();
    expect(folder.namaFolderAcara(acara)).toBe(harapan);
  });
});

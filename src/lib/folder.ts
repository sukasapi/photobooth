import { useSyncExternalStore } from 'react';
import { ambilBerkas, baca, fotoSejak, perbarui, tulis, ubahFoto, type Foto } from './db';
import { kabariPerubahan } from './sinkron';
import { namaBerkas } from './tampilan';

const IZIN = { mode: 'readwrite' } as const;
const KUNCI = 'folder-simpan';
const JEDA_ULANG = 30_000;

// Bagian API ini hanya ada di Chrome dan Edge, jadi belum masuk tipe DOM bawaan TypeScript.
type Folder = FileSystemDirectoryHandle & {
  queryPermission(izin: typeof IZIN): Promise<PermissionState>;
  requestPermission(izin: typeof IZIN): Promise<PermissionState>;
};
type Pemilih = { showDirectoryPicker(pilihan: object): Promise<Folder> };

interface Simpanan {
  folder: Folder;
  /** Foto sebelum waktu ini tidak ikut disalin. */
  sejak: number;
}

export interface KeadaanFolder {
  status: 'memuat' | 'tidak_didukung' | 'kosong' | 'perlu_izin' | 'siap';
  nama?: string;
  menunggu: number;
  galat?: string;
}

let keadaan: KeadaanFolder = { status: 'memuat', menunggu: 0 };
const pendengar = new Set<() => void>();

function atur(baru: KeadaanFolder) {
  keadaan = baru;
  pendengar.forEach((f) => f());
}

export const keadaanFolder = () => keadaan;
export const useFolder = () =>
  useSyncExternalStore((p) => {
    pendengar.add(p);
    return () => pendengar.delete(p);
  }, keadaanFolder);

/** Nama acara bebas diketik, sedangkan Windows menolak beberapa karakter dan nama. */
export function namaFolderAcara(acara: string) {
  const bersih = acara
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .slice(0, 80)
    .replace(/^[. ]+|[. ]+$/g, '');
  if (!bersih) return 'Photobooth';
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(bersih) ? `_${bersih}` : bersih;
}

function pesanGalat(e: unknown) {
  switch (e instanceof DOMException ? e.name : '') {
    case 'NotFoundError':
      return 'Folder tidak ditemukan. Pasang lagi drive-nya, atau pilih folder lain.';
    case 'QuotaExceededError':
      return 'Tempat penyimpanan folder ini penuh.';
    case 'NotAllowedError':
    case 'NoModificationAllowedError':
      return 'Folder ini tidak bisa ditulisi. Pilih folder lain.';
    default:
      return 'Foto belum bisa disalin ke folder. Coba lagi, atau pilih folder lain.';
  }
}

async function salinSatu(folder: Folder, foto: Foto, isi: ArrayBuffer) {
  const acara = await folder.getDirectoryHandle(namaFolderAcara(foto.acara), { create: true });
  // Potongan ID mencegah dua booth yang berbagi folder saling menimpa foto di detik yang sama.
  const nama = namaBerkas(foto.dibuat, foto.format).replace(/\.jpg$/, `_${foto.id.slice(0, 4)}.jpg`);
  const penulis = await (await acara.getFileHandle(nama, { create: true })).createWritable();
  try {
    await penulis.write(isi);
    await penulis.close();
  } catch (e) {
    await penulis.abort().catch(() => {});
    throw e;
  }
}

async function putaran() {
  if (!('showDirectoryPicker' in globalThis)) return atur({ status: 'tidak_didukung', menunggu: 0 });
  // Selalu dibaca ulang, karena folder bisa diganti dari tab lain.
  const simpanan = await baca<Simpanan>(KUNCI);
  if (!simpanan) return atur({ status: 'kosong', menunggu: 0 });

  const { folder, sejak } = simpanan;
  const antre = (await fotoSejak(sejak)).filter((f) => !f.diFolder);
  const izin = await folder.queryPermission(IZIN);
  if (izin !== 'granted') return atur({ status: 'perlu_izin', nama: folder.name, menunggu: antre.length });

  let tersalin = 0;
  let galat: string | undefined;
  for (const foto of antre) {
    const isi = await ambilBerkas(foto.id)
      .then((b) => b?.arrayBuffer())
      .catch(() => undefined);
    if (!isi) continue;
    try {
      await salinSatu(folder, foto, isi);
    } catch (e) {
      console.error('Foto gagal disalin ke folder', e);
      galat = pesanGalat(e);
      break;
    }
    await ubahFoto(foto.id, { diFolder: true });
    tersalin++;
  }
  atur({ status: 'siap', nama: folder.name, menunggu: antre.length - tersalin, galat });
  if (tersalin) kabariPerubahan();
}

/** Menyalin semua foto yang belum ada di folder. Yang gagal dicoba lagi pada panggilan berikutnya. */
export async function salinKeFolder() {
  try {
    await navigator.locks.request('photobooth-folder', {}, putaran);
  } catch (e) {
    console.error('Folder penyimpanan gagal diperiksa', e);
    atur({ ...keadaan, status: keadaan.status === 'memuat' ? 'kosong' : keadaan.status, galat: pesanGalat(e) });
  }
}

/** Harus dipanggil langsung dari ketukan tombol, karena browser menolak membuka pemilih tanpa itu. */
export async function pilihFolder() {
  let folder: Folder;
  try {
    folder = await (globalThis as unknown as Pemilih).showDirectoryPicker({ id: 'photobooth', startIn: 'pictures', ...IZIN });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    throw e;
  }
  // Waktu mulai yang lama dipertahankan supaya foto yang belum tersalin ikut masuk ke folder pengganti.
  await perbarui<Simpanan>(KUNCI, (lama) => ({ baru: { folder, sejak: lama?.sejak ?? Date.now() } }));
  await salinKeFolder();
}

/** Izin folder bisa kedaluwarsa setelah browser ditutup. Harus dipanggil dari ketukan tombol. */
export async function izinkanFolder() {
  const simpanan = await baca<Simpanan>(KUNCI);
  await simpanan?.folder.requestPermission(IZIN);
  await salinKeFolder();
}

export async function lepasFolder() {
  await tulis<Simpanan>(KUNCI, undefined);
  await salinKeFolder();
}

export function mulaiFolder() {
  void salinKeFolder();
  setInterval(() => keadaan.menunggu > 0 && void salinKeFolder(), JEDA_ULANG);
}

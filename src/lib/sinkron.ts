import { useSyncExternalStore } from 'react';
import { ambilBerkas, fotoBerstatus, hapusFoto, ubahFoto, type Foto } from './db';
import {
  GalatDrive,
  akunDrive,
  ambilIdStok,
  bukaUntukTautan,
  folderAcara,
  folderSesiUntuk,
  isiStokId,
  lupakanFolder,
  lupakanFolderSesi,
  siapkanFolderSesi,
  statusServer,
  unggahFoto,
  type AkunDrive,
} from './drive';
import { pengaturan } from './pengaturan';
import { capWaktu, namaBerkas } from './tampilan';

export type Sambungan = 'memeriksa' | 'belum_dikonfigurasi' | 'belum_tersambung' | 'dicabut' | 'tersambung';

export interface KeadaanSinkron {
  sambungan: Sambungan;
  online: boolean;
  bekerja: boolean;
  akun?: AkunDrive;
  alamatCallback?: string;
  galat?: string;
  /** Naik setiap ada foto yang berubah, supaya tampilan memuat ulang. */
  versi: number;
}

const KUNCI = 'pb_sambungan';
const JEDA_PUTARAN = 20_000;
const JEDA_MAKS = 5 * 60_000;

let keadaan: KeadaanSinkron = {
  // Booth yang dibuka tanpa internet memakai status terakhir supaya QR tetap dibuat.
  sambungan: localStorage.getItem(KUNCI) === 'tersambung' ? 'tersambung' : 'memeriksa',
  online: navigator.onLine,
  bekerja: false,
  versi: 0,
};
const pendengar = new Set<() => void>();

function atur(p: Partial<KeadaanSinkron>) {
  keadaan = { ...keadaan, ...p };
  if (p.sambungan) localStorage.setItem(KUNCI, p.sambungan);
  pendengar.forEach((f) => f());
}

export const keadaanSinkron = () => keadaan;
export const kabariPerubahan = () => atur({ versi: keadaan.versi + 1 });
export const useSinkron = () =>
  useSyncExternalStore((p) => {
    pendengar.add(p);
    return () => pendengar.delete(p);
  }, keadaanSinkron);

export async function periksaSambungan() {
  try {
    const s = await statusServer();
    const sambungan = !s.dikonfigurasi ? 'belum_dikonfigurasi' : s.tersambung ? 'tersambung' : keadaan.sambungan === 'dicabut' ? 'dicabut' : 'belum_tersambung';
    atur({ online: true, alamatCallback: s.alamatCallback, sambungan, akun: sambungan === 'tersambung' ? keadaan.akun : undefined });
    if (sambungan !== 'tersambung') return;
    atur({ akun: await akunDrive(), galat: undefined });
    await isiStokId();
  } catch (e) {
    tangani(e);
  }
}

export function tangani(e: unknown): GalatDrive {
  const g = e instanceof GalatDrive ? e : new GalatDrive('lain', e instanceof Error ? e.message : 'Kesalahan tidak dikenal');
  if (g.kode === 'jaringan') atur({ online: navigator.onLine });
  else if (g.kode === 'dicabut' || g.kode === 'belum_tersambung') atur({ sambungan: g.kode, akun: undefined });
  else atur({ galat: g.message });
  return g;
}

async function unggahSatu(foto: Foto) {
  const berkas = await ambilBerkas(foto.id);
  if (!berkas) return hapusFoto(foto.id);

  let id = foto.driveId;
  if (!id) {
    await isiStokId();
    id = await ambilIdStok();
    if (!id) throw new GalatDrive('jaringan', 'ID file belum tersedia.');
    await ubahFoto(foto.id, { driveId: id });
  }
  let sesi = foto.folderSesi;
  if (foto.sesi && !sesi) {
    await isiStokId();
    sesi = await folderSesiUntuk(foto.sesi);
    if (!sesi) throw new GalatDrive('jaringan', 'ID folder belum tersedia.');
    await ubahFoto(foto.id, { folderSesi: sesi });
  }
  if (!foto.diDrive) {
    const acara = await folderAcara(foto.acara);
    if (sesi) await siapkanFolderSesi(sesi, acara, capWaktu(foto.dibuat));
    await unggahFoto(id, sesi ?? acara, namaBerkas(foto.dibuat, foto.format), berkas);
    await ubahFoto(foto.id, { diDrive: true });
  }
  await bukaUntukTautan(id);
  await ubahFoto(foto.id, { status: 'terunggah', galat: undefined });
}

const jedaUlang = (percobaan: number) => Math.min(JEDA_MAKS, 10_000 * 2 ** percobaan);

async function putaran(paksa: boolean) {
  if (keadaan.sambungan !== 'tersambung') await periksaSambungan();
  if (keadaan.sambungan !== 'tersambung') return;

  for (const foto of await fotoBerstatus('menunggu')) {
    if (!paksa && foto.cobaLagi > Date.now()) continue;
    atur({ bekerja: true });
    try {
      await unggahSatu(foto);
      atur({ online: true, galat: undefined, versi: keadaan.versi + 1 });
    } catch (e) {
      const g = tangani(e);
      if (g.kode === 'folder_hilang') await lupakanFolder(foto.acara);
      if (g.kode === 'sesi_ditolak' && foto.sesi) await lupakanFolderSesi(foto.sesi);
      await ubahFoto(foto.id, {
        percobaan: foto.percobaan + 1,
        cobaLagi: Date.now() + jedaUlang(foto.percobaan),
        galat: g.message,
        ...(g.kode === 'id_ditolak' ? { driveId: undefined, diDrive: false } : {}),
        ...(g.kode === 'sesi_ditolak' ? { folderSesi: undefined } : {}),
      });
      kabariPerubahan();
      if (!['id_ditolak', 'sesi_ditolak', 'folder_hilang', 'lain'].includes(g.kode)) return;
    }
  }
  await isiStokId().catch(tangani);
}

export async function bersihkanFotoLama() {
  const hari = pengaturan().hapusSetelahHari;
  if (hari <= 0) return;
  const lama = await fotoBerstatus('terunggah', Date.now() - hari * 86_400_000);
  for (const f of lama) await hapusFoto(f.id);
  if (lama.length) kabariPerubahan();
}

let antre: 'tidak' | 'biasa' | 'paksa' = 'tidak';
let berjalan = false;

export async function picuSinkron(paksa = false) {
  if (antre !== 'paksa') antre = paksa ? 'paksa' : 'biasa';
  if (berjalan) return;
  berjalan = true;
  try {
    while (antre !== 'tidak') {
      const p = antre === 'paksa';
      antre = 'tidak';
      // Kunci ini mencegah dua tab mengunggah foto yang sama.
      await navigator.locks.request('photobooth-sinkron', { ifAvailable: true }, async (kunci) => {
        if (!kunci) return;
        await putaran(p);
        await bersihkanFotoLama();
      });
    }
  } catch (e) {
    tangani(e);
  } finally {
    berjalan = false;
    if (keadaan.bekerja) atur({ bekerja: false });
  }
}

export function mulaiSinkron() {
  addEventListener('online', () => {
    atur({ online: true });
    void periksaSambungan().then(() => picuSinkron(true));
  });
  addEventListener('offline', () => atur({ online: false }));
  void periksaSambungan().then(() => picuSinkron());
  setInterval(() => void picuSinkron(), JEDA_PUTARAN);
}

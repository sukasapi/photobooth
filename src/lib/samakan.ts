import { useEffect, useSyncExternalStore } from 'react';
import { baca, type Format } from './db';
import { GalatDrive, buangBerkas, cariPengaturan, isiBerkas, simpanBerkas, type BerkasPengaturan } from './drive';
import {
  BAWAAN,
  bersihkanTanda,
  pengaturan,
  pengaturanBersama,
  saatBerubah,
  tandaBerubah,
  terapkanPengaturan,
  type PengaturanBersama,
} from './pengaturan';
import { keadaanSinkron, tangani, useSinkron } from './sinkron';
import { gantiTempelan, kunciTempelan } from './tampilan';

const CATATAN = 'pb_atur_drive';
const JEDA_PERIKSA = 60_000;
const JEDA_KIRIM = 1500;
const FORMAT: Format[] = ['strip', 'tunggal'];

/** Isi file pengaturan di Drive. Gambar bingkai disimpan sebagai file tersendiri. */
interface IsiDrive {
  pengaturan: Partial<PengaturanBersama>;
  bingkai: Partial<Record<Format, { id: string; sidik: string }>>;
}

/** Versi terakhir yang sudah sama antara browser ini dan Drive. */
interface Catatan {
  akun: string;
  id: string;
  versi: string;
}

export interface KeadaanSamakan {
  status: 'belum' | 'bekerja' | 'sama' | 'bentrok' | 'tertunda' | 'gagal';
  acaraDrive?: string;
  galat?: string;
}

let keadaan: KeadaanSamakan = { status: 'belum' };
const pendengar = new Set<() => void>();

function atur(baru: KeadaanSamakan) {
  keadaan = baru;
  pendengar.forEach((f) => f());
}

export const keadaanSamakan = () => keadaan;
export const useKeadaanSamakan = () =>
  useSyncExternalStore((p) => {
    pendengar.add(p);
    return () => pendengar.delete(p);
  }, keadaanSamakan);

function bacaCatatan(akun: string): Catatan | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(CATATAN) ?? 'null') as Catatan | null;
    return c?.akun === akun ? c : undefined;
  } catch {
    return undefined;
  }
}

async function sidik(berkas: Blob) {
  const h = await crypto.subtle.digest('SHA-256', await berkas.arrayBuffer());
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function bingkaiSini() {
  const hasil: Partial<Record<Format, { berkas: Blob; sidik: string }>> = {};
  for (const f of FORMAT) {
    const berkas = await baca<Blob>(kunciTempelan(f));
    if (berkas) hasil[f] = { berkas, sidik: await sidik(berkas) };
  }
  return hasil;
}

type BingkaiSini = Awaited<ReturnType<typeof bingkaiSini>>;

const samaPersis = (a: Partial<PengaturanBersama>, b: Partial<PengaturanBersama>) => {
  const [x, y] = [pengaturanBersama({ ...BAWAAN, ...a }), pengaturanBersama({ ...BAWAAN, ...b })];
  return JSON.stringify(x) === JSON.stringify(y);
};

async function bacaDrive(id: string): Promise<IsiDrive> {
  const teks = await (await isiBerkas(id)).text();
  try {
    const { pengaturan, bingkai = {} } = JSON.parse(teks) as IsiDrive;
    if (typeof pengaturan === 'object' && pengaturan) return { pengaturan, bingkai };
  } catch {
    // Ditangani di bawah bersama isi yang bentuknya salah.
  }
  throw new Error('File "Photobooth - pengaturan.json" di Drive rusak. Hapus file itu, lalu muat ulang halaman ini.');
}

async function kirim(akun: string, jauh: BerkasPengaturan | undefined, sini: BingkaiSini, tanda: string) {
  const lama = jauh ? (await bacaDrive(jauh.id)).bingkai : {};
  const bingkai: IsiDrive['bingkai'] = {};
  for (const f of FORMAT) {
    const b = sini[f];
    if (!b) continue;
    const adaDiDrive = lama[f]?.sidik === b.sidik ? lama[f] : undefined;
    bingkai[f] = adaDiDrive ?? {
      id: await simpanBerkas(undefined, { name: `Photobooth - bingkai ${f}.png`, mimeType: 'image/png' }, b.berkas),
      sidik: b.sidik,
    };
  }
  const versi = crypto.randomUUID();
  const isi: IsiDrive = { pengaturan: pengaturanBersama(pengaturan()), bingkai };
  const id = await simpanBerkas(
    jauh?.id,
    { name: 'Photobooth - pengaturan.json', mimeType: 'application/json', appProperties: { photobooth: 'pengaturan', versi } },
    new Blob([JSON.stringify(isi)], { type: 'application/json' }),
  );
  localStorage.setItem(CATATAN, JSON.stringify({ akun, id, versi } satisfies Catatan));
  bersihkanTanda(tanda);
  // Gambar lama baru dibuang setelah tidak ada lagi yang menunjuk ke sana.
  for (const f of FORMAT) {
    const l = lama[f];
    if (l && l.id !== bingkai[f]?.id) await buangBerkas(l.id).catch(() => {});
  }
}

async function terima(akun: string, jauh: BerkasPengaturan, isi: IsiDrive, sini: BingkaiSini, tanda: string) {
  const unduhan: [Format, Blob | undefined][] = [];
  for (const f of FORMAT) {
    const b = isi.bingkai[f];
    if (b?.sidik === sini[f]?.sidik) continue;
    const berkas = b && isiBerkas(b.id).catch((e: unknown) => {
      // Gambar yang dihapus sendiri di Drive dianggap dilepas.
      if (e instanceof GalatDrive && e.kode === 'id_ditolak') return undefined;
      throw e;
    });
    unduhan.push([f, await berkas]);
  }
  // Pengaturan yang diubah selagi mengunduh tidak boleh tertimpa. Putaran berikutnya yang memutuskan.
  if (tandaBerubah() !== tanda) return;
  for (const [f, b] of unduhan) await gantiTempelan(f, b);
  terapkanPengaturan(isi.pengaturan);
  localStorage.setItem(CATATAN, JSON.stringify({ akun, id: jauh.id, versi: jauh.versi } satisfies Catatan));
  bersihkanTanda(tanda);
}

async function putaran(akun: string, pilih?: 'drive' | 'sini') {
  const tanda = tandaBerubah();
  const catatan = bacaCatatan(akun);
  const jauh = await cariPengaturan(catatan?.id);
  if (jauh && catatan?.versi === jauh.versi && !tanda) return atur({ status: 'sama' });

  const sini = await bingkaiSini();
  const pernahDiatur = !samaPersis(pengaturan(), BAWAAN) || Boolean(sini.strip || sini.tunggal);
  if (!jauh) {
    if (!pernahDiatur) return atur({ status: 'sama' });
    atur({ status: 'bekerja' });
    await kirim(akun, undefined, sini, tanda);
    return atur({ status: 'sama' });
  }

  const driveBerubah = catatan?.versi !== jauh.versi;
  const siniBerubah = catatan ? Boolean(tanda) : pernahDiatur;
  if (driveBerubah && pilih !== 'sini') {
    const isi = await bacaDrive(jauh.id);
    const beda = !samaPersis(pengaturan(), isi.pengaturan) || FORMAT.some((f) => isi.bingkai[f]?.sidik !== sini[f]?.sidik);
    if (beda && siniBerubah && pilih !== 'drive') {
      return atur({ status: 'bentrok', acaraDrive: isi.pengaturan.acara?.trim() || BAWAAN.acara });
    }
    atur({ status: 'bekerja' });
    await terima(akun, jauh, isi, sini, tanda);
  } else {
    atur({ status: 'bekerja' });
    await kirim(akun, jauh, sini, tanda);
  }
  atur({ status: 'sama' });
}

/** Menyamakan pengaturan browser ini dengan Drive. `pilih` menentukan pemenang ketika keduanya berbeda. */
export async function samakanPengaturan(pilih?: 'drive' | 'sini') {
  const akun = keadaanSinkron().akun?.email;
  if (!akun || !navigator.onLine) return;
  await navigator.locks.request('photobooth-atur', { mode: 'exclusive' }, async () => {
    try {
      await putaran(akun, pilih);
    } catch (e) {
      const kode = e instanceof GalatDrive ? e.kode : 'lain';
      if (kode === 'dicabut' || kode === 'belum_tersambung') {
        tangani(e);
        return atur({ status: 'belum' });
      }
      if (kode === 'jaringan') return atur({ status: 'tertunda', galat: 'Google Drive belum terjangkau. Dicoba lagi otomatis setiap menit.' });
      console.error('Pengaturan gagal disamakan', e);
      atur({ status: 'gagal', galat: e instanceof Error ? e.message : 'Kesalahan tidak dikenal' });
    }
  });
}

/** Dipasang di layar awal booth dan di pengaturan, jadi pengaturan tidak berganti selagi tamu difoto. */
export function useSamakan() {
  const akun = useSinkron().akun?.email;
  useEffect(() => {
    if (!akun) return;
    const jalan = () => {
      if (document.visibilityState === 'visible') void samakanPengaturan();
    };
    let tunda: ReturnType<typeof setTimeout>;
    const lepas = saatBerubah(() => {
      clearTimeout(tunda);
      tunda = setTimeout(jalan, JEDA_KIRIM);
    });
    const putar = setInterval(jalan, JEDA_PERIKSA);
    document.addEventListener('visibilitychange', jalan);
    addEventListener('online', jalan);
    jalan();
    return () => {
      clearTimeout(tunda);
      clearInterval(putar);
      lepas();
      document.removeEventListener('visibilitychange', jalan);
      removeEventListener('online', jalan);
    };
  }, [akun]);
}

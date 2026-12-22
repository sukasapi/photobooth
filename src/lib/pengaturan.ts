import { useSyncExternalStore } from 'react';

/** keduanya: tamu langsung dapat strip dan satu foto. pilih: tamu memilih salah satu. */
export type ModeFoto = 'keduanya' | 'pilih';
/** Asal versi satu foto dalam mode keduanya. */
export type FotoTunggal = 'pilih' | 'terakhir' | 'tambahan';

export interface Pengaturan {
  namaAplikasi: string;
  footer: string;
  acara: string;
  teksKecil: string;
  pakaiTanggal: boolean;
  warnaKertas: string;
  modeFoto: ModeFoto;
  fotoTunggal: FotoTunggal;
  sumberKamera: 'perangkat' | 'canon';
  idKamera: string;
  cermin: boolean;
  hitungMundur: number;
  printer: boolean;
  kertas: '4x6' | 'a4';
  tepiMm: number;
  detikKembali: number;
  hapusSetelahHari: number;
}

export const BAWAAN: Pengaturan = {
  namaAplikasi: 'Photobooth',
  footer: 'Photobooth oleh Karya Cipta Gembira',
  acara: 'Photobooth',
  teksKecil: '',
  pakaiTanggal: true,
  warnaKertas: '#FFFFFF',
  modeFoto: 'keduanya',
  fotoTunggal: 'pilih',
  sumberKamera: 'perangkat',
  idKamera: '',
  cermin: true,
  hitungMundur: 5,
  printer: false,
  kertas: '4x6',
  tepiMm: 0,
  detikKembali: 60,
  hapusSetelahHari: 0,
};

/** Terikat pada perangkatnya: kamera, printer, dan ruang simpan di laptop belum tentu ada di tablet. */
const MILIK_PERANGKAT = ['sumberKamera', 'idKamera', 'printer', 'kertas', 'tepiMm', 'hapusSetelahHari'] as const;
export type PengaturanBersama = Omit<Pengaturan, (typeof MILIK_PERANGKAT)[number]>;
const KUNCI_BERSAMA = (Object.keys(BAWAAN) as (keyof Pengaturan)[]).filter(
  (k): k is keyof PengaturanBersama => !(MILIK_PERANGKAT as readonly string[]).includes(k),
);

/** Nilai yang dikenali. Isian lain dari versi lama atau dari Drive diganti nilai dasar. */
const PILIHAN: Partial<Record<keyof Pengaturan, readonly unknown[]>> = {
  modeFoto: ['keduanya', 'pilih'],
  fotoTunggal: ['pilih', 'terakhir', 'tambahan'],
  sumberKamera: ['perangkat', 'canon'],
  kertas: ['4x6', 'a4'],
};

const KUNCI = 'pb_pengaturan';
const KUNCI_TANDA = 'pb_atur_berubah';
const pendengar = new Set<() => void>();
let isi = muat();

/** Mengambil nilai yang jenisnya cocok saja, sisanya memakai dasar. */
function saring(sumber: Record<string, unknown>, dasar: Pengaturan, kunci = Object.keys(BAWAAN) as (keyof Pengaturan)[]): Pengaturan {
  const cocok = kunci
    .filter((k) => typeof sumber[k] === typeof BAWAAN[k] && (PILIHAN[k]?.includes(sumber[k]) ?? true))
    .map((k) => [k, sumber[k]]);
  return { ...dasar, ...Object.fromEntries(cocok) };
}

function muat(): Pengaturan {
  try {
    return saring(JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Record<string, unknown>, BAWAAN);
  } catch {
    return { ...BAWAAN };
  }
}

export const pengaturan = () => isi;
export const namaAplikasi = (p: Pengaturan) => p.namaAplikasi.trim() || BAWAAN.namaAplikasi;

export const pengaturanBersama = (p: Pengaturan) => Object.fromEntries(KUNCI_BERSAMA.map((k) => [k, p[k]])) as unknown as PengaturanBersama;

function simpan(baru: Pengaturan) {
  isi = baru;
  localStorage.setItem(KUNCI, JSON.stringify(isi));
  pendengar.forEach((p) => p());
}

export function ubahPengaturan(perubahan: Partial<Pengaturan>) {
  const berubah = KUNCI_BERSAMA.some((k) => k in perubahan && perubahan[k] !== isi[k]);
  simpan({ ...isi, ...perubahan });
  if (berubah) tandaiBerubah();
}

/** Memakai pengaturan dari browser lain. Pengaturan milik perangkat ini tidak disentuh. */
export const terapkanPengaturan = (dariDrive: object) => simpan(saring(dariDrive as Record<string, unknown>, isi, KUNCI_BERSAMA));

const pendengarUbah = new Set<() => void>();
export const saatBerubah = (f: () => void) => {
  pendengarUbah.add(f);
  return () => pendengarUbah.delete(f);
};

/** Tanda bahwa ada perubahan yang belum dikirim ke Drive. Nilainya baru di setiap perubahan. */
export const tandaBerubah = () => localStorage.getItem(KUNCI_TANDA) ?? '';
export function tandaiBerubah() {
  localStorage.setItem(KUNCI_TANDA, crypto.randomUUID());
  pendengarUbah.forEach((f) => f());
}
export function bersihkanTanda(tanda: string) {
  if (tandaBerubah() === tanda) localStorage.setItem(KUNCI_TANDA, '');
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KUNCI) return;
    isi = muat();
    pendengar.forEach((p) => p());
  });
}

export const usePengaturan = () =>
  useSyncExternalStore((p) => {
    pendengar.add(p);
    return () => pendengar.delete(p);
  }, pengaturan);

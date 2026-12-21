import { useSyncExternalStore } from 'react';

export interface Pengaturan {
  namaAplikasi: string;
  footer: string;
  acara: string;
  teksKecil: string;
  pakaiTanggal: boolean;
  warnaKertas: string;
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

const KUNCI = 'pb_pengaturan';
const pendengar = new Set<() => void>();
let isi = muat();

function muat(): Pengaturan {
  try {
    const tersimpan = JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Record<string, unknown>;
    const hasil: Record<string, unknown> = { ...BAWAAN };
    for (const [k, bawaan] of Object.entries(BAWAAN)) {
      if (typeof tersimpan[k] === typeof bawaan) hasil[k] = tersimpan[k];
    }
    return hasil as unknown as Pengaturan;
  } catch {
    return { ...BAWAAN };
  }
}

export const pengaturan = () => isi;
export const namaAplikasi = (p: Pengaturan) => p.namaAplikasi.trim() || BAWAAN.namaAplikasi;

export function ubahPengaturan(perubahan: Partial<Pengaturan>) {
  isi = { ...isi, ...perubahan };
  localStorage.setItem(KUNCI, JSON.stringify(isi));
  pendengar.forEach((p) => p());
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

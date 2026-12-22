import { useEffect, useState, useSyncExternalStore } from 'react';
import { bacaLubang, type Bingkai } from './bingkai';
import { baca, tulis, type Format } from './db';
import type { Pengaturan } from './pengaturan';

export const kunciTempelan = (format: Format) => `tempelan-${format}`;
export const NAMA_FORMAT: Record<Format, string> = { strip: 'Strip 4 foto', tunggal: 'Satu foto' };

const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const waktu = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const teksWaktu = (ms: number) => waktu.format(ms);

export function teksUkuran(byte: number) {
  const mb = byte / 1_048_576;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1).replace('.', ',')} GB` : `${mb < 10 ? mb.toFixed(1).replace('.', ',') : Math.round(mb)} MB`;
}

export function keterangan(p: Pengaturan) {
  return [p.teksKecil.trim(), p.pakaiTanggal ? tanggal.format(Date.now()) : ''].filter(Boolean).join(' · ');
}

export async function siapkanBingkai(p: Pengaturan, format: Format): Promise<Bingkai> {
  const berkas = await baca<Blob>(kunciTempelan(format));
  const tempelan = berkas ? await createImageBitmap(berkas).catch(() => null) : null;
  return {
    acara: p.acara.trim(),
    keterangan: keterangan(p),
    warnaKertas: p.warnaKertas,
    tempelan,
    lubang: tempelan && bacaLubang(tempelan, format),
  };
}

let versiTempelan = 0;
const pendengar = new Set<() => void>();

export async function gantiTempelan(format: Format, berkas: Blob | undefined) {
  await tulis<Blob>(kunciTempelan(format), berkas);
  versiTempelan++;
  pendengar.forEach((f) => f());
}

/** Naik setiap gambar bingkai diganti, dari halaman ini atau dari browser lain lewat Drive. */
export const useVersiTempelan = () =>
  useSyncExternalStore(
    (p) => {
      pendengar.add(p);
      return () => pendengar.delete(p);
    },
    () => versiTempelan,
  );

export function useBingkai(p: Pengaturan, format: Format) {
  const versi = useVersiTempelan();
  const [b, setB] = useState<Bingkai | null>(null);
  useEffect(() => {
    let aktif = true;
    void siapkanBingkai(p, format).then((x) => aktif && setB(x));
    return () => {
      aktif = false;
    };
  }, [p.acara, p.teksKecil, p.pakaiTanggal, p.warnaKertas, format, versi]);
  return b;
}

/** Alamat sementara untuk Blob, dilepas otomatis saat tidak dipakai. */
export function useAlamat(blob: Blob | null | undefined) {
  const [alamat, setAlamat] = useState<string>();
  useEffect(() => {
    if (!blob) return setAlamat(undefined);
    const u = URL.createObjectURL(blob);
    setAlamat(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return alamat;
}

export function unduh(blob: Blob, nama: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Waktu sebagai nama file atau folder, misalnya 2026-12-22_15-30-05. */
export function capWaktu(dibuat: number) {
  const d = new Date(dibuat);
  const n = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}_${n(d.getHours())}-${n(d.getMinutes())}-${n(d.getSeconds())}`;
}

export const namaBerkas = (dibuat: number, format: Format) => `${capWaktu(dibuat)}_${format}.jpg`;

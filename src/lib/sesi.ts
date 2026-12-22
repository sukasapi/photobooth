import { UKURAN } from './bingkai';
import type { Format } from './db';
import type { FotoTunggal } from './pengaturan';

/** Bentuk hasil satu sesi tamu. */
export type Sesi = Format | 'keduanya';

/** Format yang dipotong dari satu jepretan. Format pertama tampil di samping kamera. */
export type Langkah = readonly Format[];

/** Potongan foto per format, urut sesuai jepretannya. */
export type Potret = Record<Format, HTMLCanvasElement[]>;

const STRIP: Langkah = ['strip'];
const TUNGGAL: Langkah = ['tunggal'];
const KEDUANYA: Langkah = ['strip', 'tunggal'];
const kali = (n: number, l: Langkah): Langkah[] => Array.from({ length: n }, () => l);

export function rencana(sesi: Sesi, asalTunggal: FotoTunggal): Langkah[] {
  const n = UKURAN.strip.jumlah;
  if (sesi === 'tunggal') return [TUNGGAL];
  if (sesi === 'strip') return kali(n, STRIP);
  if (asalTunggal === 'tambahan') return [...kali(n, STRIP), TUNGGAL];
  if (asalTunggal === 'terakhir') return [...kali(n - 1, STRIP), KEDUANYA];
  return kali(n, KEDUANYA);
}

export const formatSesi = (sesi: Sesi): Format[] => (sesi === 'keduanya' ? ['strip', 'tunggal'] : [sesi]);

import { keJpeg, lembarCetak } from './bingkai';
import type { Format } from './db';
import type { Pengaturan } from './pengaturan';

type AturanCetak = Pick<Pengaturan, 'kertas' | 'tepiMm'>;

let bersihkanSebelumnya: (() => void) | undefined;

export interface LembarCetak {
  berkas: Blob;
  format: Format;
}

export function gayaCetak({ kertas, tepiMm }: AturanCetak) {
  const pisah = '.halaman-cetak { break-after: page } .halaman-cetak:last-child { break-after: auto }';
  if (kertas === 'a4') {
    return `@page { size: A4; margin: 0 } ${pisah} .halaman-cetak { padding: 15mm 0 0 calc((210mm - 4in) / 2) } .halaman-cetak img { width: 4in; height: 6in }`;
  }
  return `@page { size: 4in 6in; margin: 0 } ${pisah} .halaman-cetak { height: 5.99in; padding: ${tepiMm}mm; box-sizing: border-box } .halaman-cetak img { width: 100%; height: 100%; object-fit: contain }`;
}

async function keLembar({ berkas, format }: LembarCetak) {
  const sumber = await createImageBitmap(berkas);
  try {
    return await keJpeg(lembarCetak(sumber, format), 0.95);
  } finally {
    sumber.close();
  }
}

/**
 * Membuka cetak bawaan browser, satu halaman per lembar. Browser tidak memberi tahu apakah kertas benar-benar keluar,
 * jadi selesai di sini berarti perintah cetak sudah dikirim atau dialognya ditutup.
 */
export async function cetak(daftar: LembarCetak[], aturan: AturanCetak) {
  const lembar: Blob[] = [];
  for (const l of daftar) lembar.push(await keLembar(l));

  bersihkanSebelumnya?.();
  const alamat = lembar.map((b) => URL.createObjectURL(b));
  const wadah = document.createElement('div');
  wadah.id = 'area-cetak';
  const gambar = alamat.map((a) => {
    const halaman = document.createElement('div');
    halaman.className = 'halaman-cetak';
    const g = new Image();
    g.src = a;
    g.alt = '';
    halaman.append(g);
    wadah.append(halaman);
    return g;
  });
  const gaya = document.createElement('style');
  gaya.media = 'print';
  gaya.textContent = gayaCetak(aturan);
  document.head.append(gaya);
  document.body.append(wadah);
  const bersihkan = () => {
    wadah.remove();
    gaya.remove();
    alamat.forEach((a) => URL.revokeObjectURL(a));
  };
  bersihkanSebelumnya = bersihkan;
  await Promise.all(gambar.map((g) => g.decode()));

  await new Promise<void>((selesai) => {
    let sudah = false;
    const tutup = () => {
      if (sudah) return;
      sudah = true;
      removeEventListener('afterprint', tutup);
      selesai();
      // Chrome Android masih membaca halaman sesaat setelah afterprint.
      setTimeout(bersihkan, 3000);
    };
    addEventListener('afterprint', tutup);
    setTimeout(tutup, 120_000);
    window.print();
  });
}

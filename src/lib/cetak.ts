import { keJpeg, lembarCetak } from './bingkai';
import type { Format } from './db';
import type { Pengaturan } from './pengaturan';

type AturanCetak = Pick<Pengaturan, 'kertas' | 'tepiMm'>;

let bersihkanSebelumnya: (() => void) | undefined;

export function gayaCetak({ kertas, tepiMm }: AturanCetak) {
  if (kertas === 'a4') {
    return `@page { size: A4; margin: 0 } #area-cetak { padding: 15mm 0 0 calc((210mm - 4in) / 2) } #area-cetak img { width: 4in; height: 6in }`;
  }
  return `@page { size: 4in 6in; margin: 0 } #area-cetak { height: 5.99in; padding: ${tepiMm}mm; box-sizing: border-box } #area-cetak img { width: 100%; height: 100%; object-fit: contain }`;
}

/**
 * Membuka cetak bawaan browser. Browser tidak memberi tahu apakah kertas benar-benar keluar,
 * jadi selesai di sini berarti perintah cetak sudah dikirim atau dialognya ditutup.
 */
export async function cetak(hasil: Blob, format: Format, aturan: AturanCetak) {
  const sumber = await createImageBitmap(hasil);
  const lembar = await keJpeg(lembarCetak(sumber, format), 0.95);
  sumber.close();

  bersihkanSebelumnya?.();
  const alamat = URL.createObjectURL(lembar);
  const wadah = document.createElement('div');
  wadah.id = 'area-cetak';
  const gambar = new Image();
  gambar.src = alamat;
  gambar.alt = '';
  wadah.append(gambar);
  const gaya = document.createElement('style');
  gaya.media = 'print';
  gaya.textContent = gayaCetak(aturan);
  document.head.append(gaya);
  document.body.append(wadah);
  const bersihkan = () => {
    wadah.remove();
    gaya.remove();
    URL.revokeObjectURL(alamat);
  };
  bersihkanSebelumnya = bersihkan;
  await gambar.decode();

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

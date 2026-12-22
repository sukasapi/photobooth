import type { Format } from './db';

export interface Kotak {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Bingkai {
  acara: string;
  keterangan: string;
  warnaKertas: string;
  tempelan?: CanvasImageSource | null;
  /** Posisi foto menurut lubang transparan di tempelan. Kosong berarti memakai posisi standar. */
  lubang?: Kotak[] | null;
}

const FONT = '"Plus Jakarta Sans Variable", sans-serif';
const TINTA = '#1D2733';
const KRIM = '#F6F4EF';

// 450 titik per inci: strip 2x6 inci, foto tunggal 6x4 inci.
export const UKURAN: Record<Format, { w: number; h: number; jumlah: number }> = {
  strip: { w: 900, h: 2700, jumlah: 4 },
  tunggal: { w: 2700, h: 1800, jumlah: 1 },
};

export function jendela(format: Format): Kotak[] {
  if (format === 'tunggal') return [{ x: 90, y: 90, w: 2520, h: 1440 }];
  return [0, 1, 2, 3].map((i) => ({ x: 54, y: 54 + i * (594 + 30), w: 792, h: 594 }));
}

/** Bagian tengah sumber yang pas dengan rasio tujuan, seperti object-fit: cover. */
export function potongTengah(sw: number, sh: number, rasio: number): Kotak {
  const w = Math.min(sw, sh * rasio);
  const h = w / rasio;
  return { x: (sw - w) / 2, y: (sh - h) / 2, w, h };
}

/**
 * Bagian tengah sumber yang ikut masuk ke semua format yang diminta, beserta pembesaran pratinjau.
 * Pratinjau memakai rasio dan pembesaran ini, jadi yang terlihat tamu pasti ada di setiap hasil.
 */
export function bagianBersama(sw: number, sh: number, format: readonly Format[]) {
  const potong = format.map((f) => {
    const { w, h } = jendela(f)[0]!;
    return potongTengah(sw, sh, w / h);
  });
  const w = Math.min(...potong.map((p) => p.w));
  const h = Math.min(...potong.map((p) => p.h));
  return { rasio: w / h, perbesar: potongTengah(sw, sh, w / h).w / w };
}

// Garis hias setipis ini di dalam lubang tidak dianggap batas lubang.
const GARIS_HIAS = 12;
// Foto dilebihkan ke balik bingkai supaya kertas tidak mengintip di tepinya.
const LEBIH = 9;

/** Rentang [awal, akhir) yang lolos uji. Celah tipis di antaranya dianggap menyatu. */
function rentangLolos(n: number, lolos: (i: number) => boolean, celah: number) {
  const hasil: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (!lolos(i)) continue;
    const akhir = hasil.at(-1);
    if (akhir && i - akhir[1] <= celah) akhir[1] = i + 1;
    else hasil.push([i, i + 1]);
  }
  return hasil;
}

/** Mencari lubang foto dari piksel RGBA sebuah tempelan. Null kalau jumlah atau ukurannya tidak masuk akal. */
export function cariLubang(rgba: Uint8ClampedArray, lebar: number, tinggi: number, format: Format): Kotak[] | null {
  const { w, h } = UKURAN[format];
  const standar = jendela(format);
  const skala = w / lebar;
  const celah = GARIS_HIAS / skala;
  const bening = (x: number, y: number) => rgba[(y * lebar + x) * 4 + 3]! < 230;

  const perBaris = new Uint32Array(tinggi);
  for (let y = 0; y < tinggi; y++) for (let x = 0; x < lebar; x++) if (bening(x, y)) perBaris[y]!++;
  const baris = rentangLolos(tinggi, (y) => perBaris[y]! >= lebar / 2, celah).filter(([a, b]) => (b - a) * skala >= standar[0]!.h / 2);
  if (baris.length !== standar.length) return null;

  return baris.map(([y0, y1]) => {
    const perKolom = new Uint32Array(lebar);
    for (let y = y0; y < y1; y++) for (let x = 0; x < lebar; x++) if (bening(x, y)) perKolom[x]!++;
    const [x0, x1] = rentangLolos(lebar, (x) => perKolom[x]! >= (y1 - y0) / 2, celah).reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a), [0, 0]);
    const x = Math.max(0, x0 * skala - LEBIH);
    const y = Math.max(0, y0 * skala - LEBIH);
    return { x, y, w: Math.min(w, x1 * skala + LEBIH) - x, h: Math.min(h, y1 * skala + LEBIH) - y };
  });
}

export function bacaLubang(tempelan: CanvasImageSource, format: Format) {
  const lebar = UKURAN[format].w / 3;
  const tinggi = UKURAN[format].h / 3;
  const { ctx } = kanvas(lebar, tinggi);
  ctx.drawImage(tempelan, 0, 0, lebar, tinggi);
  return cariLubang(ctx.getImageData(0, 0, lebar, tinggi).data, lebar, tinggi, format);
}

function luminans(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function kontras(a: string, b: string) {
  const [x, y] = [luminans(a), luminans(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export const warnaTeks = (kertas: string) => (kontras(TINTA, kertas) >= kontras(KRIM, kertas) ? TINTA : KRIM);

export function kanvas(w: number, h: number) {
  const k = document.createElement('canvas');
  k.width = w;
  k.height = h;
  const ctx = k.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak bisa dibuat');
  ctx.imageSmoothingQuality = 'high';
  return { k, ctx };
}

function tulisPas(ctx: CanvasRenderingContext2D, teks: string, x: number, y: number, lebar: number, ukuran: number, tebal: number) {
  let px = ukuran;
  const pasang = () => (ctx.font = `${tebal} ${px}px ${FONT}`);
  pasang();
  while (ctx.measureText(teks).width > lebar && px > ukuran * 0.5) {
    px -= 2;
    pasang();
  }
  let isi = teks;
  while (isi.length > 1 && ctx.measureText(isi).width > lebar) isi = `${isi.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  ctx.fillText(isi, x, y);
}

/** Potongan foto seukuran jendelanya. Foto asli bisa langsung dilepas dari memori. */
export function potongFoto(sumber: CanvasImageSource, sw: number, sh: number, format: Format): HTMLCanvasElement {
  const { w, h } = jendela(format)[0]!;
  const p = potongTengah(sw, sh, w / h);
  const { k, ctx } = kanvas(w, h);
  ctx.drawImage(sumber, p.x, p.y, p.w, p.h, 0, 0, w, h);
  return k;
}

export function gambarLembar(ctx: CanvasRenderingContext2D, format: Format, foto: CanvasImageSource[], b: Bingkai) {
  const { w, h } = UKURAN[format];
  const teks = warnaTeks(b.warnaKertas);
  ctx.fillStyle = b.warnaKertas;
  ctx.fillRect(0, 0, w, h);

  const standar = jendela(format);
  (b.lubang ?? standar).forEach((j, i) => {
    const f = foto[i];
    if (f) {
      // Foto sudah dipotong seukuran jendela standar oleh potongFoto.
      const p = potongTengah(standar[i]!.w, standar[i]!.h, j.w / j.h);
      ctx.drawImage(f, p.x, p.y, p.w, p.h, j.x, j.y, j.w, j.h);
    } else {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = teks;
      ctx.fillRect(j.x, j.y, j.w, j.h);
      ctx.restore();
    }
  });

  ctx.fillStyle = teks;
  if (format === 'strip') {
    ctx.textAlign = 'center';
    tulisPas(ctx, b.acara, w / 2, b.keterangan ? 2606 : 2630, 792, 62, 800);
    if (b.keterangan) tulisPas(ctx, b.keterangan, w / 2, 2658, 792, 34, 500);
  } else {
    ctx.textAlign = 'left';
    tulisPas(ctx, b.acara, 90, 1698, b.keterangan ? 1640 : 2520, 108, 800);
    if (b.keterangan) {
      ctx.textAlign = 'right';
      tulisPas(ctx, b.keterangan, w - 90, 1698, 800, 58, 500);
    }
  }
  if (b.tempelan) ctx.drawImage(b.tempelan, 0, 0, w, h);
}

export const siapkanHuruf = () => Promise.all([800, 500].map((t) => document.fonts.load(`${t} 60px ${FONT}`))).catch(() => []);

export async function susun(format: Format, foto: CanvasImageSource[], b: Bingkai) {
  await siapkanHuruf();
  const { k, ctx } = kanvas(UKURAN[format].w, UKURAN[format].h);
  gambarLembar(ctx, format, foto, b);
  return k;
}

export function keJpeg(k: HTMLCanvasElement, mutu = 0.92): Promise<Blob> {
  return new Promise((selesai, gagal) =>
    k.toBlob((b) => (b ? selesai(b) : gagal(new Error('Gambar tidak bisa dibuat'))), 'image/jpeg', mutu),
  );
}

export function perkecil(k: HTMLCanvasElement, tinggi: number) {
  const { k: kecil, ctx } = kanvas(Math.round((k.width / k.height) * tinggi), tinggi);
  ctx.drawImage(k, 0, 0, kecil.width, kecil.height);
  return kecil;
}

/** Satu lembar 4x6 inci berdiri: dua strip bersebelahan, atau foto tunggal yang diputar. */
export function lembarCetak(hasil: CanvasImageSource, format: Format) {
  const { k, ctx } = kanvas(1800, 2700);
  if (format === 'tunggal') {
    ctx.translate(1800, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(hasil, 0, 0, 2700, 1800);
    return k;
  }
  ctx.drawImage(hasil, 0, 0, 900, 2700);
  ctx.drawImage(hasil, 900, 0, 900, 2700);
  ctx.fillStyle = '#9AA3AB';
  for (let y = 0; y < 2700; y += 36) ctx.fillRect(899, y, 2, 18);
  return k;
}

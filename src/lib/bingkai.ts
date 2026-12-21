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

  jendela(format).forEach((j, i) => {
    const f = foto[i];
    if (f) {
      ctx.drawImage(f, j.x, j.y, j.w, j.h);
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

import { describe, expect, it } from 'vitest';
import { UKURAN, cariLubang, jendela, kontras, potongTengah, warnaTeks } from '../src/lib/bingkai';
import { gayaCetak } from '../src/lib/cetak';

describe('jendela foto', () => {
  it.each(['strip', 'tunggal'] as const)('%s: jumlahnya pas, di dalam kertas, dan tidak bertumpuk', (format) => {
    const { w, h, jumlah } = UKURAN[format];
    const kotak = jendela(format);
    expect(kotak).toHaveLength(jumlah);
    kotak.forEach((k, i) => {
      expect(k.x).toBeGreaterThan(0);
      expect(k.x + k.w).toBeLessThan(w);
      expect(k.y + k.h).toBeLessThan(h - 150);
      if (i > 0) expect(k.y).toBeGreaterThan(kotak[i - 1]!.y + kotak[i - 1]!.h);
    });
  });

  it('strip berasio 2x6 inci dan foto tunggal 6x4 inci', () => {
    expect(UKURAN.strip.h / UKURAN.strip.w).toBe(3);
    expect(UKURAN.tunggal.w / UKURAN.tunggal.h).toBe(1.5);
  });
});

describe('cariLubang', () => {
  const L = 300;
  const T = 900;
  /** Tempelan pejal 300 x 900 dengan lubang [x, y, w, h], semua dalam ukuran sepertiga. */
  function tempelan(lubang: number[][], alfaBingkai = 255) {
    const d = new Uint8ClampedArray(L * T * 4).fill(alfaBingkai);
    const isi = (x: number, y: number, w: number, h: number, alfa: number) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) d[(j * L + i) * 4 + 3] = alfa;
    };
    for (const [x, y, w, h] of lubang as [number, number, number, number][]) isi(x, y, w, h, 0);
    return { d, isi };
  }
  const rapat = [0, 1, 2, 3].map((i) => [18, 24 + i * 204, 264, 194]);

  it('foto menutup penuh lubang yang jaraknya tidak standar', () => {
    const hasil = cariLubang(tempelan(rapat).d, L, T, 'strip')!;
    expect(hasil).toHaveLength(4);
    hasil.forEach((k, i) => {
      const [x, y, w, h] = rapat[i]!.map((v) => v * 3) as [number, number, number, number];
      expect(k.x).toBeLessThan(x);
      expect(k.y).toBeLessThan(y);
      expect(k.x + k.w).toBeGreaterThan(x + w);
      expect(k.y + k.h).toBeGreaterThan(y + h);
      if (i > 0) expect(k.y).toBeGreaterThan(hasil[i - 1]!.y + hasil[i - 1]!.h);
    });
  });

  it('garis hias tipis di dalam lubang tidak memotong foto', () => {
    const { d, isi } = tempelan(rapat);
    for (const [x, y, w] of rapat as [number, number, number][]) isi(x, y + 3, w, 2, 255);
    expect(cariLubang(d, L, T, 'strip')).toEqual(cariLubang(tempelan(rapat).d, L, T, 'strip'));
  });

  it.each([
    ['jumlah lubang kurang', rapat.slice(1)],
    ['tidak ada lubang', []],
    ['semuanya transparan', [[0, 0, L, T]]],
  ])('memakai posisi standar ketika %s', (_, lubang) => {
    expect(cariLubang(tempelan(lubang).d, L, T, 'strip')).toBeNull();
  });
});

describe('potongTengah', () => {
  it.each([
    [1920, 1080, 4 / 3],
    [1080, 1920, 4 / 3],
    [640, 480, 1.75],
  ])('%i x %i ke rasio %f tetap di tengah dan tidak keluar gambar', (sw, sh, rasio) => {
    const p = potongTengah(sw, sh, rasio);
    expect(p.w / p.h).toBeCloseTo(rasio, 5);
    expect(p.x * 2 + p.w).toBeCloseTo(sw, 5);
    expect(p.y * 2 + p.h).toBeCloseTo(sh, 5);
    expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
  });
});

describe('warnaTeks', () => {
  it('memilih teks yang lebih terbaca di atas kertas', () => {
    expect(warnaTeks('#FFFFFF')).toBe('#1D2733');
    expect(warnaTeks('#1D2733')).toBe('#F6F4EF');
  });

  it.each(['#FFFFFF', '#F6F4EF', '#1D2733', '#1F6F5C', '#E0A526', '#E7B8B0'])('warna bawaan %s memenuhi WCAG AA', (warna) => {
    expect(kontras(warna, warnaTeks(warna))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('gayaCetak', () => {
  it('memakai kertas 4x6 dengan tepi yang diminta', () => {
    expect(gayaCetak({ kertas: '4x6', tepiMm: 5 })).toMatch(/size: 4in 6in.*padding: 5mm/);
  });
  it('mencetak ukuran asli 4x6 di atas A4', () => {
    expect(gayaCetak({ kertas: 'a4', tepiMm: 5 })).toMatch(/size: A4.*width: 4in; height: 6in/);
  });
  it.each(['4x6', 'a4'] as const)('kertas %s: tiap lembar di halaman sendiri, tanpa halaman kosong di akhir', (kertas) => {
    const gaya = gayaCetak({ kertas, tepiMm: 0 });
    expect(gaya).toContain('.halaman-cetak { break-after: page }');
    expect(gaya).toContain('.halaman-cetak:last-child { break-after: auto }');
  });
});

import { describe, expect, it } from 'vitest';
import { UKURAN, jendela, kontras, potongTengah, warnaTeks } from '../src/lib/bingkai';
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
});

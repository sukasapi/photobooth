import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bagianBersama, jendela, potongTengah } from '../src/lib/bingkai';
import { formatSesi, rencana } from '../src/lib/sesi';

const hitung = (langkah: readonly (readonly string[])[], format: string) => langkah.filter((l) => l.includes(format)).length;

describe('rencana jepretan', () => {
  it('mode pilih tetap seperti dulu', () => {
    expect(rencana('strip', 'pilih')).toEqual([['strip'], ['strip'], ['strip'], ['strip']]);
    expect(rencana('tunggal', 'tambahan')).toEqual([['tunggal']]);
  });

  it.each([
    ['pilih', 4, 4],
    ['terakhir', 4, 1],
    ['tambahan', 5, 1],
  ] as const)('keduanya, satu foto dari %s: %i jepretan, %i calon satu foto', (asal, jepretan, calon) => {
    const l = rencana('keduanya', asal);
    expect(l).toHaveLength(jepretan);
    expect(hitung(l, 'strip')).toBe(4);
    expect(hitung(l, 'tunggal')).toBe(calon);
  });

  it('jepretan tambahan datang setelah strip selesai', () => {
    expect(rencana('keduanya', 'tambahan').at(-1)).toEqual(['tunggal']);
    expect(rencana('keduanya', 'terakhir').at(-1)).toEqual(['strip', 'tunggal']);
  });

  it('format hasil tiap sesi', () => {
    expect(formatSesi('keduanya')).toEqual(['strip', 'tunggal']);
    expect(formatSesi('strip')).toEqual(['strip']);
  });
});

describe('pratinjau', () => {
  it('satu format memakai rasio jendelanya tanpa diperbesar', () => {
    const { w, h } = jendela('tunggal')[0]!;
    expect(bagianBersama(1920, 1080, ['tunggal'])).toEqual({ rasio: expect.closeTo(w / h), perbesar: 1 });
  });

  it.each([
    [1920, 1080, 4 / 3, 1],
    [1440, 1080, 1.75, 1],
    [3000, 2000, 1.556, 1.125],
  ])('sumber %ix%i: rasio %f, diperbesar %f, dan tepat berada di dalam potongan strip dan satu foto', (sw, sh, rasio, perbesar) => {
    const b = bagianBersama(sw, sh, ['strip', 'tunggal']);
    expect(b.rasio).toBeCloseTo(rasio, 2);
    expect(b.perbesar).toBeCloseTo(perbesar, 3);
    // Yang tampil: potongan terbesar berasio sama, lalu diperbesar.
    const tampil = potongTengah(sw, sh, b.rasio);
    for (const f of ['strip', 'tunggal'] as const) {
      const { w, h } = jendela(f)[0]!;
      const p = potongTengah(sw, sh, w / h);
      expect(tampil.w / b.perbesar).toBeLessThanOrEqual(p.w + 0.01);
      expect(tampil.h / b.perbesar).toBeLessThanOrEqual(p.h + 0.01);
    }
  });
});

describe('pengaturan mode foto', () => {
  beforeEach(() => vi.resetModules());

  const muat = async (isi: object) => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(isi), setItem: () => {} });
    return (await import('../src/lib/pengaturan')).pengaturan();
  };

  it('bawaannya strip dan satu foto sekaligus, satu foto dipilih tamu', async () => {
    expect(await muat({})).toMatchObject({ modeFoto: 'keduanya', fotoTunggal: 'pilih' });
  });

  it('nilai yang tidak dikenal diganti nilai dasar', async () => {
    expect(await muat({ modeFoto: 'semua', fotoTunggal: 'tambahan', kertas: 'a3' })).toMatchObject({
      modeFoto: 'keduanya',
      fotoTunggal: 'tambahan',
      kertas: '4x6',
    });
  });
});

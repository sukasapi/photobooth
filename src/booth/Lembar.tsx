import { useEffect, useRef } from 'react';
import { UKURAN, gambarLembar, siapkanHuruf, type Bingkai } from '../lib/bingkai';
import type { Format } from '../lib/db';

interface Props {
  format: Format;
  bingkai: Bingkai | null;
  foto?: CanvasImageSource[];
  keterangan: string;
}

/** Kertas foto sungguhan dalam ukuran kecil: digambar dengan kode yang sama dengan hasil cetak. */
export function Lembar({ format, bingkai, foto = [], keterangan }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { w, h } = UKURAN[format];

  useEffect(() => {
    if (!bingkai) return;
    let aktif = true;
    void siapkanHuruf().then(() => {
      const ctx = ref.current?.getContext('2d');
      if (!aktif || !ctx) return;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
      gambarLembar(ctx, format, foto, bingkai);
    });
    return () => {
      aktif = false;
    };
  }, [format, bingkai, foto]);

  return <canvas ref={ref} className={`lembar lembar-${format}`} width={w / 3} height={h / 3} role="img" aria-label={keterangan} />;
}

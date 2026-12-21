import { useState } from 'react';
import type { Format } from '../lib/db';
import { usePengaturan } from '../lib/pengaturan';
import { useBingkai } from '../lib/tampilan';
import { Lembar } from './Lembar';
import { useMundur } from './useMundur';

interface Props {
  format: Format;
  foto: HTMLCanvasElement[];
  ulangi: () => void;
  pakai: () => Promise<void>;
}

export function Tinjau({ format, foto, ulangi, pakai }: Props) {
  const p = usePengaturan();
  const bingkai = useBingkai(p, format);
  const [menyimpan, setMenyimpan] = useState(false);
  const [gagal, setGagal] = useState(false);

  const simpan = () => {
    if (menyimpan) return;
    setMenyimpan(true);
    setGagal(false);
    pakai().catch((e: unknown) => {
      console.error(e);
      setMenyimpan(false);
      setGagal(true);
    });
  };
  // Tamu sering langsung pergi setelah difoto. Fotonya tetap disimpan.
  const sisa = useMundur(45, simpan, !menyimpan && !gagal);

  return (
    <main className={`booth hasil hasil-${format}`}>
      <section className="hasil-lembar">
        <Lembar format={format} bingkai={bingkai} foto={foto} keterangan="Hasil foto kamu" />
      </section>
      <section className="hasil-samping">
        <h1>Sudah pas?</h1>
        <p>Kalau ada yang berkedip, potret ulang saja.</p>
        {gagal && (
          <p className="pesan-galat" role="alert">
            Foto gagal disusun. Ketuk Pakai foto ini sekali lagi.
          </p>
        )}
        <div className="tumpuk-tombol">
          <button className="tombol tombol-utama tombol-besar" onClick={simpan} disabled={menyimpan} autoFocus>
            {menyimpan ? 'Menyimpan...' : 'Pakai foto ini'}
          </button>
          <button className="tombol tombol-garis-terang tombol-besar" onClick={ulangi} disabled={menyimpan}>
            Potret ulang
          </button>
        </div>
        <p className="catatan">
          Disimpan otomatis dalam <span className="angka">{sisa}</span> detik.
        </p>
      </section>
    </main>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePengaturan } from '../lib/pengaturan';
import { formatSesi, type Potret, type Sesi } from '../lib/sesi';
import { useBingkai } from '../lib/tampilan';
import { Lembar } from './Lembar';
import { useMundur } from './useMundur';

interface Props {
  sesi: Sesi;
  potret: Potret;
  ulangi: () => void;
  pakai: (pilihan: number) => Promise<void>;
}

/** Salinan kecil sebuah potongan foto untuk tombol pilihan. */
function Cuplikan({ sumber }: { sumber: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lebar = 280;
  const tinggi = Math.round((sumber.height / sumber.width) * lebar);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sumber, 0, 0, lebar, tinggi);
  }, [sumber, tinggi]);
  return <canvas ref={ref} width={lebar} height={tinggi} aria-hidden="true" />;
}

export function Tinjau({ sesi, potret, ulangi, pakai }: Props) {
  const p = usePengaturan();
  const bingkai = { strip: useBingkai(p, 'strip'), tunggal: useBingkai(p, 'tunggal') };
  const [pilihan, setPilihan] = useState(0);
  const [menyimpan, setMenyimpan] = useState(false);
  const [gagal, setGagal] = useState(false);
  const fotoTunggal = useMemo(() => potret.tunggal.slice(pilihan, pilihan + 1), [potret, pilihan]);
  const bolehPilih = potret.tunggal.length > 1;
  const format = formatSesi(sesi);

  const simpan = () => {
    if (menyimpan) return;
    setMenyimpan(true);
    setGagal(false);
    pakai(pilihan).catch((e: unknown) => {
      console.error(e);
      setMenyimpan(false);
      setGagal(true);
    });
  };
  // Tamu sering langsung pergi setelah difoto. Fotonya tetap disimpan.
  const sisa = useMundur(45, simpan, !menyimpan && !gagal);

  return (
    <main className={`booth hasil hasil-${sesi}`}>
      <section className="hasil-lembar">
        {format.includes('strip') && <Lembar format="strip" bingkai={bingkai.strip} foto={potret.strip} keterangan="Hasil strip kamu" />}
        {format.includes('tunggal') && (
          <Lembar format="tunggal" bingkai={bingkai.tunggal} foto={fotoTunggal} keterangan={sesi === 'keduanya' ? 'Hasil satu foto kamu' : 'Hasil foto kamu'} />
        )}
      </section>
      <section className="hasil-samping">
        <h1>Sudah pas?</h1>
        <p>{bolehPilih ? 'Ketuk foto favoritmu untuk versi satu foto. Kalau ada yang berkedip, potret ulang saja.' : 'Kalau ada yang berkedip, potret ulang saja.'}</p>
        {bolehPilih && (
          <div className="pilih-favorit" role="group" aria-label="Foto untuk versi satu foto">
            {potret.tunggal.map((k, i) => (
              <button key={i} className="favorit" aria-pressed={i === pilihan} disabled={menyimpan} onClick={() => setPilihan(i)}>
                <Cuplikan sumber={k} />
                <span>Foto {i + 1}</span>
              </button>
            ))}
          </div>
        )}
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

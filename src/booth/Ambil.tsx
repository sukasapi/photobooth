import { useEffect, useRef, useState } from 'react';
import { UKURAN, jendela, potongFoto } from '../lib/bingkai';
import type { Format } from '../lib/db';
import { keGalatKamera, type GalatKamera, type useKamera } from '../lib/kamera';
import { usePengaturan } from '../lib/pengaturan';
import { useBingkai } from '../lib/tampilan';
import { Cermin } from './Cermin';
import { Lembar } from './Lembar';

interface Props {
  kamera: ReturnType<typeof useKamera>;
  format: Format;
  batal: () => void;
  selesai: (foto: HTMLCanvasElement[]) => void;
}

function jeda(ms: number, sinyal: AbortSignal) {
  return new Promise<void>((lanjut, gagal) => {
    const t = setTimeout(lanjut, ms);
    sinyal.addEventListener('abort', () => {
      clearTimeout(t);
      gagal(sinyal.reason);
    });
  });
}

export function Ambil({ kamera, format, batal, selesai }: Props) {
  const p = usePengaturan();
  const bingkai = useBingkai(p, format);
  const jumlah = UKURAN[format].jumlah;
  const [angka, setAngka] = useState<number | null>(null);
  const [kilat, setKilat] = useState(false);
  const [foto, setFoto] = useState<HTMLCanvasElement[]>([]);
  const [galat, setGalat] = useState<GalatKamera | null>(null);
  const [percobaan, setPercobaan] = useState(0);
  const terkumpul = useRef<HTMLCanvasElement[]>([]);
  const selesaiRef = useRef(selesai);
  selesaiRef.current = selesai;

  const alat = kamera.keadaan.status === 'siap' ? kamera.keadaan.kamera : null;
  const { w, h } = jendela(format)[0]!;

  useEffect(() => {
    if (!alat) return;
    const henti = new AbortController();
    setGalat(null);
    void (async () => {
      // Foto yang sudah berhasil tidak diulang ketika kamera sempat terputus.
      while (terkumpul.current.length < jumlah) {
        for (let s = p.hitungMundur; s > 0; s--) {
          setAngka(s);
          await jeda(1000, henti.signal);
        }
        setAngka(null);
        setKilat(true);
        const j = await alat.jepret();
        if (henti.signal.aborted) return j.gambar.close();
        terkumpul.current = [...terkumpul.current, potongFoto(j.gambar, j.lebar, j.tinggi, format)];
        j.gambar.close();
        setFoto(terkumpul.current);
        await jeda(150, henti.signal);
        setKilat(false);
        await jeda(850, henti.signal);
      }
      selesaiRef.current(terkumpul.current);
    })().catch((e: unknown) => {
      setAngka(null);
      setKilat(false);
      if (!henti.signal.aborted) setGalat(keGalatKamera(e));
    });
    return () => henti.abort(new DOMException('Batal', 'AbortError'));
  }, [alat, percobaan, format, jumlah, p.hitungMundur]);

  const urutan = Math.min(foto.length + 1, jumlah);
  return (
    <main className={`booth ambil ambil-${format}`}>
      <section className="ambil-layar" style={{ '--rasio': w / h } as React.CSSProperties}>
        <Cermin {...kamera} cermin={p.cermin} />
        {angka !== null && (
          <p key={`${foto.length}-${angka}`} className="hitung" aria-live="assertive">
            {angka}
          </p>
        )}
        {galat && (
          <div className="cermin-pesan" role="alert">
            <h2>{galat.judul}</h2>
            <p>{galat.saran}</p>
            <div className="baris-tombol">
              <button className="tombol tombol-utama" onClick={() => setPercobaan((n) => n + 1)}>
                Potret lagi
              </button>
            </div>
          </div>
        )}
      </section>
      <aside className="ambil-samping">
        <Lembar format={format} bingkai={bingkai} foto={foto} keterangan={`${foto.length} dari ${jumlah} foto sudah diambil`} />
        <div className="ambil-info">
          <p className="ambil-urutan">{jumlah > 1 ? `Foto ${urutan} dari ${jumlah}` : 'Lihat ke kamera'}</p>
          <button className="tombol tombol-garis-terang" onClick={batal}>
            Batal
          </button>
        </div>
      </aside>
      {kilat && <div className="kilat" aria-hidden="true" />}
    </main>
  );
}

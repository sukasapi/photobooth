import { useEffect, useRef, useState } from 'react';
import { bagianBersama, potongFoto } from '../lib/bingkai';
import { keGalatKamera, type GalatKamera, type useKamera } from '../lib/kamera';
import { usePengaturan } from '../lib/pengaturan';
import type { Langkah, Potret } from '../lib/sesi';
import { useBingkai } from '../lib/tampilan';
import { Cermin } from './Cermin';
import { Lembar } from './Lembar';

interface Props {
  kamera: ReturnType<typeof useKamera>;
  langkah: Langkah[];
  batal: () => void;
  selesai: (potret: Potret) => void;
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

const ukuranSumber = (e: HTMLVideoElement | HTMLCanvasElement) => (e instanceof HTMLVideoElement ? [e.videoWidth, e.videoHeight] : [e.width, e.height]);

export function Ambil({ kamera, langkah, batal, selesai }: Props) {
  const p = usePengaturan();
  const bingkai = { strip: useBingkai(p, 'strip'), tunggal: useBingkai(p, 'tunggal') };
  const [angka, setAngka] = useState<number | null>(null);
  const [kilat, setKilat] = useState(false);
  const [{ potret, jumlah: sudah }, setTampil] = useState({ potret: { strip: [], tunggal: [] } as Potret, jumlah: 0 });
  const [galat, setGalat] = useState<GalatKamera | null>(null);
  const [percobaan, setPercobaan] = useState(0);
  const terkumpul = useRef({ potret: { strip: [], tunggal: [] } as Potret, jumlah: 0 });
  const selesaiRef = useRef(selesai);
  selesaiRef.current = selesai;

  const alat = kamera.keadaan.status === 'siap' ? kamera.keadaan.kamera : null;

  useEffect(() => {
    if (!alat) return;
    const henti = new AbortController();
    setGalat(null);
    void (async () => {
      // Foto yang sudah berhasil tidak diulang ketika kamera sempat terputus.
      while (terkumpul.current.jumlah < langkah.length) {
        for (let s = p.hitungMundur; s > 0; s--) {
          setAngka(s);
          await jeda(1000, henti.signal);
        }
        setAngka(null);
        setKilat(true);
        const j = await alat.jepret();
        if (henti.signal.aborted) return j.gambar.close();
        const baru = { ...terkumpul.current.potret };
        for (const f of langkah[terkumpul.current.jumlah]!) baru[f] = [...baru[f], potongFoto(j.gambar, j.lebar, j.tinggi, f)];
        j.gambar.close();
        terkumpul.current = { potret: baru, jumlah: terkumpul.current.jumlah + 1 };
        setTampil(terkumpul.current);
        await jeda(150, henti.signal);
        setKilat(false);
        await jeda(850, henti.signal);
      }
      selesaiRef.current(terkumpul.current.potret);
    })().catch((e: unknown) => {
      setAngka(null);
      setKilat(false);
      if (!henti.signal.aborted) setGalat(keGalatKamera(e));
    });
    return () => henti.abort(new DOMException('Batal', 'AbortError'));
  }, [alat, percobaan, langkah, p.hitungMundur]);

  const jumlah = langkah.length;
  const ke = Math.min(sudah, jumlah - 1);
  const tampil = langkah[ke]![0]!;
  // Jepretan yang tampil di kertas yang sama memakai satu bentuk pratinjau, jadi bingkai kamera tidak melompat di tengah sesi.
  const sekelompok = [...new Set(langkah.filter((l) => l[0] === tampil).flat())];
  const [sw, sh] = alat ? ukuranSumber(alat.elemen) : [0, 0];
  const { rasio, perbesar } = sw && sh ? bagianBersama(sw, sh, sekelompok) : bagianBersama(4, 3, [tampil]);
  const diKertas = tampil === 'strip' ? potret.strip : potret.tunggal;
  const isiKertas = tampil === 'strip' ? langkah.filter((l) => l[0] === 'strip').length : 1;
  const tambahan = tampil === 'tunggal' && jumlah > 1;

  return (
    <main className={`booth ambil ambil-${tampil}`}>
      <section className="ambil-layar" style={{ '--rasio': rasio, '--perbesar': perbesar } as React.CSSProperties}>
        <Cermin {...kamera} cermin={p.cermin} />
        {angka !== null && (
          <p key={`${sudah}-${angka}`} className="hitung" aria-live="assertive">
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
        <Lembar
          format={tampil}
          bingkai={bingkai[tampil]}
          foto={diKertas}
          keterangan={`${diKertas.length} dari ${isiKertas} foto sudah diambil`}
        />
        <div className="ambil-info">
          <p className="ambil-urutan">{jumlah > 1 ? `Foto ${ke + 1} dari ${jumlah}` : 'Lihat ke kamera'}</p>
          {tambahan && <p className="ambil-keterangan">Untuk versi satu foto</p>}
          <button className="tombol tombol-garis-terang" onClick={batal}>
            Batal
          </button>
        </div>
      </aside>
      {kilat && <div className="kilat" aria-hidden="true" />}
    </main>
  );
}

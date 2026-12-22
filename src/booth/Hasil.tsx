import { useEffect, useState } from 'react';
import { cetak } from '../lib/cetak';
import { ambilFoto, ubahFoto, type Foto, type Format } from '../lib/db';
import { tautanQr } from '../lib/drive';
import { usePengaturan } from '../lib/pengaturan';
import { useSinkron, type KeadaanSinkron } from '../lib/sinkron';
import { namaBerkas, unduh, useAlamat } from '../lib/tampilan';
import { LinkPendek } from './LinkPendek';
import { Qr } from './Qr';
import { useMundur } from './useMundur';

export interface LembarHasil {
  id: string;
  format: Format;
  berkas: Blob;
}

interface Props {
  lembar: LembarHasil[];
  tersimpan: boolean;
  selesai: () => void;
}

const semuaTerunggah = (foto: Foto[]) => foto.length > 0 && foto.every((f) => f.status === 'terunggah');

function pesanQr(foto: Foto[], tautan: string | undefined, s: KeadaanSinkron, ganda: boolean): { judul: string; isi: string } {
  if (semuaTerunggah(foto)) {
    return {
      judul: 'Scan untuk ambil fotomu',
      isi: ganda ? 'Arahkan kamera HP ke kode ini. Strip dan satu fotonya ada di satu folder.' : 'Arahkan kamera HP ke kode ini, lalu buka tautannya.',
    };
  }
  if (tautan && s.sambungan === 'tersambung') {
    return s.online && !foto.some((f) => f.galat)
      ? { judul: 'Foto sedang diunggah', isi: 'Kode ini sudah bisa di-scan. Fotonya terbuka begitu unggahan selesai.' }
      : { judul: 'Scan dulu, buka nanti', isi: 'Internet di sini sedang bermasalah. Simpan tautannya, fotonya terbuka setelah internet kembali.' };
  }
  if (s.sambungan === 'tersambung') return { judul: 'QR belum bisa dibuat', isi: 'Kode muncul di sini setelah internet kembali.' };
  return { judul: 'QR belum tersedia', isi: 'Google Drive belum disambungkan. Minta fotonya ke penyelenggara.' };
}

function Gambar({ berkas, format }: { berkas: Blob; format: Format }) {
  const alamat = useAlamat(berkas);
  return alamat ? <img className={`lembar lembar-${format} lembar-keluar`} src={alamat} alt={format === 'strip' ? 'Strip foto kamu' : 'Satu foto kamu'} /> : null;
}

export function Hasil({ lembar, tersimpan, selesai }: Props) {
  const p = usePengaturan();
  const sinkron = useSinkron();
  const [foto, setFoto] = useState<Foto[]>([]);
  const [statusCetak, setStatusCetak] = useState<'siap' | 'mencetak' | 'terkirim' | 'gagal'>('siap');
  const sisa = useMundur(p.detikKembali, selesai, statusCetak !== 'mencetak');
  const ganda = lembar.length > 1;

  useEffect(() => {
    let aktif = true;
    void Promise.all(lembar.map((l) => ambilFoto(l.id))).then((f) => aktif && setFoto(f.filter((x): x is Foto => Boolean(x))));
    return () => {
      aktif = false;
    };
  }, [lembar, sinkron.versi]);

  const kirimCetak = async () => {
    setStatusCetak('mencetak');
    try {
      await cetak(lembar, p);
      setStatusCetak('terkirim');
      if (tersimpan) for (const l of lembar) await ubahFoto(l.id, { dicetak: 1 });
    } catch (e) {
      console.error(e);
      setStatusCetak('gagal');
    }
  };

  const tautan = foto.map(tautanQr).find(Boolean);
  const pesan = pesanQr(foto, tautan, sinkron, ganda);
  const terunggah = semuaTerunggah(foto);
  const pakaiQr = tersimpan && tautan && (terunggah || sinkron.sambungan === 'tersambung');
  return (
    <main className={`booth hasil hasil-${ganda ? 'keduanya' : lembar[0]!.format}`}>
      <section className="hasil-lembar">
        {lembar.map((l) => (
          <Gambar key={l.id} berkas={l.berkas} format={l.format} />
        ))}
      </section>
      <section className="hasil-samping">
        {tersimpan ? (
          <div className="kartu-qr" data-status={terunggah ? 'terunggah' : 'menunggu'}>
            {pakaiQr && <Qr isi={tautan} keterangan={ganda ? 'Kode QR menuju folder foto di Google Drive' : 'Kode QR menuju foto di Google Drive'} />}
            <div aria-live="polite">
              <h1>{pesan.judul}</h1>
              <p>{pesan.isi}</p>
            </div>
            {pakaiQr && <LinkPendek foto={foto.find((f) => tautanQr(f))} />}
          </div>
        ) : (
          <div className="kartu-qr" role="alert">
            <div>
              <h1>Foto belum tersimpan</h1>
              <p>Penyimpanan perangkat ini penuh. Unduh fotonya sekarang, lalu panggil penyelenggara.</p>
            </div>
          </div>
        )}
        <div className="tumpuk-tombol">
          {p.printer && (
            <button className="tombol tombol-utama tombol-besar" onClick={kirimCetak} disabled={statusCetak === 'mencetak' || statusCetak === 'terkirim'}>
              {statusCetak === 'mencetak' ? 'Mengirim ke printer...' : statusCetak === 'terkirim' ? 'Sudah dikirim ke printer' : ganda ? 'Cetak 2 lembar' : 'Cetak foto'}
            </button>
          )}
          {!pakaiQr && (
            <button className="tombol tombol-garis-terang tombol-besar" onClick={() => lembar.forEach((l) => unduh(l.berkas, namaBerkas(Date.now(), l.format)))}>
              Unduh ke perangkat ini
            </button>
          )}
          <button className="tombol tombol-garis-terang tombol-besar" onClick={selesai}>
            Selesai <span className="angka">({sisa})</span>
          </button>
        </div>
        <p className="catatan" role="status">
          {statusCetak === 'terkirim' && 'Kalau kertas tidak keluar, panggil penyelenggara.'}
          {statusCetak === 'gagal' && 'Gagal mengirim ke printer. Coba sekali lagi.'}
        </p>
      </section>
    </main>
  );
}

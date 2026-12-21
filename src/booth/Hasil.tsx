import { useEffect, useState } from 'react';
import { cetak } from '../lib/cetak';
import { ambilFoto, ubahFoto, type Foto, type Format } from '../lib/db';
import { tautanDrive } from '../lib/drive';
import { usePengaturan } from '../lib/pengaturan';
import { useSinkron, type KeadaanSinkron } from '../lib/sinkron';
import { namaBerkas, unduh, useAlamat } from '../lib/tampilan';
import { Qr } from './Qr';
import { useMundur } from './useMundur';

interface Props {
  id: string;
  format: Format;
  berkas: Blob;
  tersimpan: boolean;
  selesai: () => void;
}

function pesanQr(foto: Foto | undefined, s: KeadaanSinkron): { judul: string; isi: string } {
  if (foto?.status === 'terunggah') return { judul: 'Scan untuk ambil fotomu', isi: 'Arahkan kamera HP ke kode ini, lalu buka tautannya.' };
  if (foto?.driveId && s.sambungan === 'tersambung') {
    return s.online && !foto.galat
      ? { judul: 'Foto sedang diunggah', isi: 'Kode ini sudah bisa di-scan. Fotonya terbuka begitu unggahan selesai.' }
      : { judul: 'Scan dulu, buka nanti', isi: 'Internet di sini sedang bermasalah. Simpan tautannya, fotonya terbuka setelah internet kembali.' };
  }
  if (s.sambungan === 'tersambung') return { judul: 'QR belum bisa dibuat', isi: 'Kode muncul di sini setelah internet kembali.' };
  return { judul: 'QR belum tersedia', isi: 'Google Drive belum disambungkan. Minta fotonya ke penyelenggara.' };
}

export function Hasil({ id, format, berkas, tersimpan, selesai }: Props) {
  const p = usePengaturan();
  const sinkron = useSinkron();
  const gambar = useAlamat(berkas);
  const [foto, setFoto] = useState<Foto>();
  const [statusCetak, setStatusCetak] = useState<'siap' | 'mencetak' | 'terkirim' | 'gagal'>('siap');
  const sisa = useMundur(p.detikKembali, selesai, statusCetak !== 'mencetak');

  useEffect(() => {
    let aktif = true;
    void ambilFoto(id).then((f) => aktif && setFoto(f));
    return () => {
      aktif = false;
    };
  }, [id, sinkron.versi]);

  const kirimCetak = async () => {
    setStatusCetak('mencetak');
    try {
      await cetak(berkas, format, p);
      setStatusCetak('terkirim');
      if (tersimpan) await ubahFoto(id, { dicetak: 1 });
    } catch (e) {
      console.error(e);
      setStatusCetak('gagal');
    }
  };

  const pesan = pesanQr(foto, sinkron);
  const pakaiQr = tersimpan && foto?.driveId && (foto.status === 'terunggah' || sinkron.sambungan === 'tersambung');
  return (
    <main className={`booth hasil hasil-${format}`}>
      <section className="hasil-lembar">
        {gambar && <img className={`lembar lembar-${format} lembar-keluar`} src={gambar} alt="Hasil foto kamu" />}
      </section>
      <section className="hasil-samping">
        {tersimpan ? (
          <div className="kartu-qr" data-status={foto?.status}>
            {pakaiQr && <Qr isi={tautanDrive(foto.driveId!)} keterangan="Kode QR menuju foto di Google Drive" />}
            <div aria-live="polite">
              <h1>{pesan.judul}</h1>
              <p>{pesan.isi}</p>
            </div>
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
              {statusCetak === 'mencetak' ? 'Mengirim ke printer...' : statusCetak === 'terkirim' ? 'Sudah dikirim ke printer' : 'Cetak foto'}
            </button>
          )}
          {!pakaiQr && (
            <button className="tombol tombol-garis-terang tombol-besar" onClick={() => unduh(berkas, namaBerkas(Date.now(), format))}>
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

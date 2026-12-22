import { useEffect, useState } from 'react';
import { Qr } from '../booth/Qr';
import { buatTautanPasang, type TautanPasang } from '../lib/drive';
import { Dialog } from './Dialog';

const jam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Kode QR berwaktu supaya tablet atau komputer lain tersambung ke Drive yang sama tanpa izin Google ulang. */
export function PasangPerangkat() {
  const [kode, setKode] = useState<TautanPasang | null>(null);
  const [buka, setBuka] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [lewat, setLewat] = useState(false);
  const [galat, setGalat] = useState('');
  const [disalin, setDisalin] = useState(false);
  const lokal = ['localhost', '127.0.0.1'].includes(location.hostname);

  const buat = async () => {
    setMemuat(true);
    setGalat('');
    setDisalin(false);
    try {
      setKode(await buatTautanPasang());
      setLewat(false);
      setBuka(true);
    } catch {
      setGalat('Kode belum bisa dibuat. Periksa internet, lalu coba lagi.');
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    if (!kode) return;
    const t = setTimeout(() => setLewat(true), Math.max(0, kode.sampai - Date.now()));
    return () => clearTimeout(t);
  }, [kode]);

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(kode!.tautan);
      setDisalin(true);
    } catch {
      setGalat('Tautan tidak bisa disalin di browser ini. Scan kodenya saja.');
    }
  };

  const pesanGalat = galat && (
    <p className="pesan-galat" role="alert">
      {galat}
    </p>
  );

  return (
    <div className="isian">
      <h3>Perangkat lain</h3>
      <p className="petunjuk">Tablet atau komputer lain tidak perlu izin Google lagi. Buat kode di sini, lalu scan dari perangkat itu.</p>
      {lokal && (
        <p className="petunjuk">Halaman ini dibuka lewat localhost, jadi kodenya hanya bisa dibuka di komputer ini. Untuk tablet, buat kode dari alamat Vercel.</p>
      )}
      <button className="tombol tombol-hijau" onClick={buat} disabled={memuat}>
        {memuat ? 'Membuat kode...' : 'Sambungkan perangkat lain'}
      </button>
      {!buka && pesanGalat}

      <Dialog buka={buka} judul="Sambungkan perangkat lain" tutup={() => setBuka(false)}>
        {kode && !lewat && (
          <div className="pasang">
            <Qr isi={kode.tautan} keterangan="Kode QR untuk menyambungkan perangkat lain ke Google Drive ini" />
            <ol className="langkah">
              <li>Scan kode ini dengan kamera perangkat baru.</li>
              <li>Buka tautannya di browser yang dipakai untuk booth, misalnya Chrome.</li>
              <li>Buat PIN di perangkat itu. Nama acara dan bingkai terambil sendiri.</li>
            </ol>
            <p className="petunjuk">
              Berlaku sampai pukul <span className="angka">{jam.format(kode.sampai)}</span>. Sampai jam itu, siapa pun yang memegang kode ini bisa memakai
              Google Drive-mu lewat aplikasi ini. Tunjukkan hanya ke perangkatmu sendiri.
            </p>
            <button className="tombol tombol-garis" onClick={salin}>
              {disalin ? 'Tautan disalin' : 'Salin tautan'}
            </button>
          </div>
        )}
        {lewat && (
          <div className="pasang">
            <p>Kode sudah lewat 10 menit dan tidak berlaku lagi.</p>
            <button className="tombol tombol-hijau" onClick={buat} disabled={memuat}>
              Buat kode baru
            </button>
          </div>
        )}
        {buka && pesanGalat}
      </Dialog>
    </div>
  );
}

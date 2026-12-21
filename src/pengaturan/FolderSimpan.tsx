import { useEffect, useState } from 'react';
import { izinkanFolder, lepasFolder, pilihFolder, salinKeFolder, useFolder } from '../lib/folder';

export function FolderSimpan() {
  const f = useFolder();
  const [gagal, setGagal] = useState(false);

  useEffect(() => void salinKeFolder(), []);

  const jalankan = (kerja: () => Promise<void>) => async () => {
    setGagal(false);
    try {
      await kerja();
    } catch (e) {
      console.error(e);
      setGagal(true);
    }
  };

  return (
    <div className="isian">
      <h3>Folder penyimpanan</h3>
      {f.status === 'memuat' && <p role="status">Memeriksa folder...</p>}
      {f.status === 'tidak_didukung' && (
        <p className="petunjuk">Browser ini tidak bisa menyimpan ke folder pilihan. Buka halaman ini di Chrome atau Edge versi terbaru.</p>
      )}
      {f.status === 'kosong' && (
        <>
          <p className="petunjuk">Foto sekarang disimpan di dalam browser. Pilih folder supaya setiap foto baru juga disalin ke sana.</p>
          <div className="baris-tombol">
            <button className="tombol tombol-hijau" onClick={jalankan(pilihFolder)}>
              Pilih folder
            </button>
          </div>
        </>
      )}
      {f.status === 'perlu_izin' && (
        <>
          <p className="petunjuk">
            Browser meminta izin lagi untuk folder <strong>{f.nama}</strong>. Kalau ada pilihannya, izinkan untuk setiap kunjungan supaya tidak
            ditanya terus.
          </p>
          <div className="baris-tombol">
            <button className="tombol tombol-hijau" onClick={jalankan(izinkanFolder)}>
              Izinkan folder
            </button>
            <button className="tombol tombol-garis" onClick={jalankan(pilihFolder)}>
              Ganti folder
            </button>
            <button className="tombol tombol-garis" onClick={jalankan(lepasFolder)}>
              Berhenti menyalin
            </button>
          </div>
        </>
      )}
      {f.status === 'siap' && (
        <>
          <p className="petunjuk">
            Foto baru disalin ke folder <strong>{f.nama}</strong>, di dalam subfolder sesuai nama acara.
          </p>
          <div className="baris-tombol">
            <button className="tombol tombol-garis" onClick={jalankan(pilihFolder)}>
              Ganti folder
            </button>
            <button className="tombol tombol-garis" onClick={jalankan(lepasFolder)}>
              Berhenti menyalin
            </button>
          </div>
        </>
      )}
      {f.menunggu > 0 && (
        <p role="status">
          <span className="angka">{f.menunggu}</span> foto belum tersalin. Fotonya masih ada di perangkat ini.
        </p>
      )}
      {(f.galat || gagal) && (
        <p className="pesan-galat" role="alert">
          {gagal ? 'Folder tidak bisa dibuka. Coba lagi, atau pilih folder lain.' : f.galat}
        </p>
      )}
    </div>
  );
}

import { namaAplikasi, usePengaturan } from '../lib/pengaturan';
import { samakanPengaturan, useKeadaanSamakan } from '../lib/samakan';
import { periksaSambungan, useSinkron } from '../lib/sinkron';

/** Satu baris di bawah judul: di mana pengaturan ini tersimpan sekarang. */
export function TempatSimpan() {
  const s = useSinkron();
  const { status } = useKeadaanSamakan();
  const teks = () => {
    if (s.sambungan === 'memeriksa') return 'Memeriksa Google Drive...';
    if (s.sambungan !== 'tersambung') return 'Hanya tersimpan di browser ini';
    if (!s.online) return 'Tersimpan di browser ini, dikirim ke Drive setelah online';
    if (status === 'sama') return 'Tersimpan di Google Drive, sama di semua browser';
    if (status === 'bekerja') return 'Menyamakan dengan Google Drive...';
    if (status === 'belum' && !s.galat) return 'Memeriksa Google Drive...';
    return 'Belum sama dengan browser lain';
  };
  return (
    <p className="petunjuk" role="status">
      {teks()}
    </p>
  );
}

/** Pemberitahuan di atas setiap bagian pengaturan ketika browser ini belum sama dengan browser lain. */
export function Pemberitahuan({ diBagianDrive }: { diBagianDrive: boolean }) {
  const sinkron = useSinkron();
  const s = useKeadaanSamakan();
  const p = usePengaturan();

  if (sinkron.sambungan === 'belum_tersambung' || sinkron.sambungan === 'dicabut') {
    if (diBagianDrive) return null;
    return (
      <section className="pemberitahuan">
        <h2>Sudah pernah mengatur di browser lain?</h2>
        <p>
          Sambungkan browser ini ke akun Google Drive yang sama, lalu nama acara dan bingkainya terambil sendiri. Atau scan kode dari Pengaturan
          &gt; Google Drive &gt; Sambungkan perangkat lain di perangkat yang sudah tersambung.
        </p>
        <a className="tombol tombol-hijau" href="/api/drive/mulai">
          Sambungkan Google Drive
        </a>
      </section>
    );
  }

  if (sinkron.sambungan !== 'tersambung') return null;

  if (s.status === 'bentrok') {
    return (
      <section className="pemberitahuan" role="alert">
        <h2>Pengaturan mana yang mau dipakai?</h2>
        <p>
          Browser ini diatur untuk <strong>{p.acara.trim() || namaAplikasi(p)}</strong>, sedangkan di Google Drive tersimpan{' '}
          <strong>{s.acaraDrive}</strong>. Pilihanmu berlaku di semua browser, dan yang satunya diganti.
        </p>
        <div className="baris-tombol">
          <button className="tombol tombol-hijau" onClick={() => samakanPengaturan('drive')}>
            Pakai yang di Drive
          </button>
          <button className="tombol tombol-garis" onClick={() => samakanPengaturan('sini')}>
            Pakai yang di browser ini
          </button>
        </div>
      </section>
    );
  }

  const masalah = s.status === 'gagal' || s.status === 'tertunda' ? s.galat : sinkron.akun ? undefined : sinkron.galat;
  if (!masalah || !sinkron.online) return null;
  return (
    <section className="pemberitahuan" role="alert">
      <h2>Pengaturan belum sama dengan browser lain</h2>
      <p>{masalah}</p>
      <button className="tombol tombol-garis" onClick={() => periksaSambungan().then(() => samakanPengaturan())}>
        Coba lagi
      </button>
    </section>
  );
}

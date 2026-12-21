import { namaAplikasi, usePengaturan } from '../lib/pengaturan';
import { samakanPengaturan, useKeadaanSamakan } from '../lib/samakan';

/** Muncul hanya ketika browser ini dan Drive sama-sama punya pengaturan yang berbeda. */
export function Bentrok() {
  const s = useKeadaanSamakan();
  const p = usePengaturan();
  if (s.status !== 'bentrok') return null;
  return (
    <section className="bentrok" role="alert">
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

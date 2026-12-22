import { useState } from 'react';
import { keJpeg, susun } from '../lib/bingkai';
import { cetak } from '../lib/cetak';
import { ubahPengaturan, usePengaturan } from '../lib/pengaturan';
import { siapkanBingkai } from '../lib/tampilan';

export function Cetak() {
  const p = usePengaturan();
  const [pesan, setPesan] = useState('');

  const contoh = async () => {
    setPesan('');
    try {
      await cetak([{ berkas: await keJpeg(await susun('strip', [], await siapkanBingkai(p, 'strip'))), format: 'strip' }], p);
      setPesan('Lembar contoh sudah dikirim.');
    } catch {
      setPesan('Lembar contoh gagal dikirim. Coba lagi.');
    }
  };

  return (
    <section className="satu-kolom">
      <h2>Printer</h2>
      <label className="centang">
        <input type="checkbox" checked={p.printer} onChange={(e) => ubahPengaturan({ printer: e.target.checked })} />
        Printer tersambung
      </label>
      <p className="petunjuk">
        Kalau dicentang, tamu melihat tombol Cetak foto di samping QR. Kalau tidak, hanya QR. Browser tidak bisa memeriksa printer sendiri, jadi
        matikan centang ini saat kertas atau tinta habis.
      </p>

      <label className="isian" htmlFor="kertas">
        Kertas
        <select id="kertas" value={p.kertas} onChange={(e) => ubahPengaturan({ kertas: e.target.value as '4x6' | 'a4' })}>
          <option value="4x6">Kertas foto 4x6 inci (10x15 cm)</option>
          <option value="a4">A4, dicetak ukuran 4x6 lalu digunting</option>
        </select>
      </label>
      {p.kertas === '4x6' && (
        <label className="isian" htmlFor="tepi">
          Tepi kosong (mm)
          <input
            id="tepi"
            type="number"
            inputMode="numeric"
            min={0}
            max={15}
            value={p.tepiMm}
            onChange={(e) => ubahPengaturan({ tepiMm: Math.min(15, Math.max(0, Number(e.target.value) || 0)) })}
          />
          <span className="petunjuk">Isi 0 untuk printer foto tanpa tepi. Kalau pinggir gambar terpotong, naikkan sedikit demi sedikit.</span>
        </label>
      )}
      <p className="petunjuk">
        {p.modeFoto === 'keduanya'
          ? 'Tiap sesi keluar 2 lembar sekaligus: dua strip yang sama di lembar pertama, satu foto di lembar kedua. Tamu bisa mencetak sekali per sesi.'
          : 'Satu lembar berisi dua strip yang sama, atau satu foto tunggal. Tamu bisa mencetak satu lembar per sesi.'}
      </p>
      <button className="tombol tombol-hijau" onClick={contoh}>
        Cetak lembar contoh
      </button>
      <p role="status">{pesan}</p>
    </section>
  );
}

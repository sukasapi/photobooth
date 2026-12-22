import { useEffect, useState } from 'react';
import { Lembar } from '../booth/Lembar';
import { UKURAN, bacaLubang } from '../lib/bingkai';
import { baca, type Format } from '../lib/db';
import { tandaiBerubah, ubahPengaturan, usePengaturan, type FotoTunggal, type ModeFoto } from '../lib/pengaturan';
import { NAMA_FORMAT, gantiTempelan, kunciTempelan, useBingkai, useVersiTempelan } from '../lib/tampilan';

const WARNA = [
  ['#FFFFFF', 'Putih'],
  ['#F6F4EF', 'Krem'],
  ['#1D2733', 'Tinta'],
  ['#1F6F5C', 'Hijau'],
  ['#E0A526', 'Kuning'],
  ['#E7B8B0', 'Merah muda'],
] as const;

const MODE: [ModeFoto, string][] = [
  ['keduanya', 'Strip 4 foto dan satu foto sekaligus'],
  ['pilih', 'Tamu memilih strip atau satu foto'],
];

const ASAL_TUNGGAL: [FotoTunggal, string, string][] = [
  ['pilih', 'Dipilih tamu', 'Setelah difoto 4 kali, tamu mengetuk foto favoritnya.'],
  ['terakhir', 'Foto terakhir dari strip', 'Tanpa langkah tambahan.'],
  ['tambahan', 'Satu jepretan tambahan', 'Tamu difoto sekali lagi setelah strip, khusus untuk satu foto.'],
];

function Tempelan({ format }: { format: Format }) {
  const { w, h } = UKURAN[format];
  const [ada, setAda] = useState(false);
  const [pesan, setPesan] = useState('');
  const versi = useVersiTempelan();
  useEffect(() => {
    void baca<Blob>(kunciTempelan(format)).then((b) => setAda(Boolean(b)));
  }, [format, versi]);

  const pasang = async (berkas: File | undefined) => {
    if (!berkas) return;
    if (berkas.type !== 'image/png') return setPesan('Pakai berkas PNG supaya bagian foto bisa transparan.');
    try {
      const g = await createImageBitmap(berkas);
      const rasioPas = Math.abs(g.width / g.height - w / h) < 0.02;
      const terbaca = rasioPas && bacaLubang(g, format);
      g.close();
      if (!rasioPas) return setPesan(`Ukurannya belum pas. Buat ${w} x ${h} piksel.`);
      await gantiTempelan(format, berkas);
      tandaiBerubah();
      setPesan(terbaca ? '' : `Terpasang, tapi ${UKURAN[format].jumlah} lubang foto transparannya tidak terbaca. Foto memakai posisi standar.`);
    } catch {
      setPesan('Berkas ini tidak bisa dibuka sebagai gambar.');
    }
  };

  const lepas = async () => {
    await gantiTempelan(format, undefined);
    tandaiBerubah();
  };

  const id = `tempelan-${format}`;
  return (
    <div className="baris-berkas">
      <div>
        <strong>{NAMA_FORMAT[format]}</strong>
        <span className="petunjuk">
          PNG transparan {w} x {h} piksel
        </span>
        {pesan && (
          <span className="pesan-galat" role="alert">
            {pesan}
          </span>
        )}
      </div>
      <div className="baris-tombol">
        <input
          id={id}
          className="hanya-pembaca"
          type="file"
          accept="image/png"
          onChange={(e) => {
            void pasang(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <label className="tombol tombol-garis" htmlFor={id}>
          {ada ? 'Ganti gambar' : 'Pilih gambar'}
        </label>
        {ada && (
          <button className="tombol tombol-garis" onClick={lepas}>
            Lepas
          </button>
        )}
      </div>
    </div>
  );
}

export function Acara() {
  const p = usePengaturan();
  const strip = useBingkai(p, 'strip');
  const tunggal = useBingkai(p, 'tunggal');

  return (
    <div className="dua-kolom">
      <section>
        <h2>Bingkai</h2>
        <p className="petunjuk">Berlaku untuk foto berikutnya. Perubahan langsung tersimpan.</p>

        <fieldset className="isian">
          <legend>Hasil untuk tamu</legend>
          {MODE.map(([nilai, nama]) => (
            <label key={nilai} className="centang">
              <input type="radio" name="mode-foto" checked={p.modeFoto === nilai} onChange={() => ubahPengaturan({ modeFoto: nilai })} />
              {nama}
            </label>
          ))}
        </fieldset>
        {p.modeFoto === 'keduanya' && (
          <fieldset className="isian">
            <legend>Foto untuk versi satu foto</legend>
            {ASAL_TUNGGAL.map(([nilai, nama, rinci]) => (
              <label key={nilai} className="centang centang-rinci">
                <input type="radio" name="foto-tunggal" checked={p.fotoTunggal === nilai} onChange={() => ubahPengaturan({ fotoTunggal: nilai })} />
                <span>
                  {nama}
                  <span className="petunjuk">{rinci}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <label className="isian" htmlFor="acara">
          Nama acara
          <input id="acara" maxLength={60} value={p.acara} onChange={(e) => ubahPengaturan({ acara: e.target.value })} />
        </label>
        <label className="isian" htmlFor="teks-kecil">
          Teks kecil di bawah nama
          <input id="teks-kecil" maxLength={60} value={p.teksKecil} onChange={(e) => ubahPengaturan({ teksKecil: e.target.value })} />
        </label>
        <label className="centang">
          <input type="checkbox" checked={p.pakaiTanggal} onChange={(e) => ubahPengaturan({ pakaiTanggal: e.target.checked })} />
          Tampilkan tanggal hari ini
        </label>

        <fieldset className="isian">
          <legend>Warna kertas</legend>
          <div className="warna-daftar">
            {WARNA.map(([kode, nama]) => (
              <label key={kode} className="warna">
                <input
                  type="radio"
                  name="warna"
                  checked={p.warnaKertas.toUpperCase() === kode}
                  onChange={() => ubahPengaturan({ warnaKertas: kode })}
                />
                <span style={{ background: kode }} aria-hidden="true" />
                {nama}
              </label>
            ))}
            <label className="warna">
              <input type="color" value={p.warnaKertas} onChange={(e) => ubahPengaturan({ warnaKertas: e.target.value })} />
              Warna lain
            </label>
          </div>
        </fieldset>

        <h3>Gambar bingkai sendiri</h3>
        <p className="petunjuk">Opsional. Gambar ditumpuk di atas foto dan teks. Posisi foto mengikuti lubang transparan di gambar.</p>
        <Tempelan format="strip" />
        <Tempelan format="tunggal" />
      </section>
      <section className="contoh" aria-label="Contoh hasil">
        <Lembar format="strip" bingkai={strip} keterangan="Contoh strip dengan bingkai ini" />
        <Lembar format="tunggal" bingkai={tunggal} keterangan="Contoh foto tunggal dengan bingkai ini" />
      </section>
    </div>
  );
}

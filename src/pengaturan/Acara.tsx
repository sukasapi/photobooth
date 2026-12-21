import { useEffect, useState } from 'react';
import { Lembar } from '../booth/Lembar';
import { UKURAN, bacaLubang } from '../lib/bingkai';
import { baca, tulis, type Format } from '../lib/db';
import { ubahPengaturan, usePengaturan } from '../lib/pengaturan';
import { NAMA_FORMAT, kunciTempelan, useBingkai } from '../lib/tampilan';

const WARNA = [
  ['#FFFFFF', 'Putih'],
  ['#F6F4EF', 'Krem'],
  ['#1D2733', 'Tinta'],
  ['#1F6F5C', 'Hijau'],
  ['#E0A526', 'Kuning'],
  ['#E7B8B0', 'Merah muda'],
] as const;

function Tempelan({ format, berubah }: { format: Format; berubah: () => void }) {
  const { w, h } = UKURAN[format];
  const [ada, setAda] = useState(false);
  const [pesan, setPesan] = useState('');
  useEffect(() => {
    void baca<Blob>(kunciTempelan(format)).then((b) => setAda(Boolean(b)));
  }, [format]);

  const pasang = async (berkas: File | undefined) => {
    if (!berkas) return;
    if (berkas.type !== 'image/png') return setPesan('Pakai berkas PNG supaya bagian foto bisa transparan.');
    try {
      const g = await createImageBitmap(berkas);
      const rasioPas = Math.abs(g.width / g.height - w / h) < 0.02;
      const terbaca = rasioPas && bacaLubang(g, format);
      g.close();
      if (!rasioPas) return setPesan(`Ukurannya belum pas. Buat ${w} x ${h} piksel.`);
      await tulis<Blob>(kunciTempelan(format), berkas);
      setAda(true);
      setPesan(terbaca ? '' : `Terpasang, tapi ${UKURAN[format].jumlah} lubang foto transparannya tidak terbaca. Foto memakai posisi standar.`);
      berubah();
    } catch {
      setPesan('Berkas ini tidak bisa dibuka sebagai gambar.');
    }
  };

  const lepas = async () => {
    await tulis(kunciTempelan(format), undefined);
    setAda(false);
    berubah();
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
  const [versi, setVersi] = useState(0);
  const strip = useBingkai(p, 'strip', versi);
  const tunggal = useBingkai(p, 'tunggal', versi);
  const naik = () => setVersi((v) => v + 1);

  return (
    <div className="dua-kolom">
      <section>
        <h2>Bingkai</h2>
        <p className="petunjuk">Berlaku untuk foto berikutnya. Perubahan langsung tersimpan.</p>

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
        <Tempelan format="strip" berubah={naik} />
        <Tempelan format="tunggal" berubah={naik} />
      </section>
      <section className="contoh" aria-label="Contoh hasil">
        <Lembar format="strip" bingkai={strip} keterangan="Contoh strip dengan bingkai ini" />
        <Lembar format="tunggal" bingkai={tunggal} keterangan="Contoh foto tunggal dengan bingkai ini" />
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { LinkPendek } from '../booth/LinkPendek';
import { Qr } from '../booth/Qr';
import { cetak } from '../lib/cetak';
import { ambilBerkas, daftarFoto, hapusFoto, hitungFoto, ubahFoto, type Foto as DataFoto } from '../lib/db';
import { tautanQr } from '../lib/drive';
import { ubahPengaturan, usePengaturan } from '../lib/pengaturan';
import { bersihkanFotoLama, kabariPerubahan, picuSinkron, useSinkron } from '../lib/sinkron';
import { NAMA_FORMAT, namaBerkas, teksUkuran, teksWaktu, unduh, useAlamat } from '../lib/tampilan';
import { Dialog } from './Dialog';
import { FolderSimpan } from './FolderSimpan';

const PER_HALAMAN = 24;

type Tanya = { jenis: 'hapus' | 'qr'; foto: DataFoto };

function Kartu({ foto, tanya, gagal }: { foto: DataFoto; tanya: (t: Tanya) => void; gagal: (pesan: string) => void }) {
  const p = usePengaturan();
  const mini = useAlamat(foto.mini);

  const denganBerkas = async (kerja: (b: Blob) => unknown) => {
    try {
      const b = await ambilBerkas(foto.id);
      if (!b) throw new Error('Berkas tidak ada');
      await kerja(b);
    } catch (e) {
      console.error(e);
      gagal('Foto ini tidak bisa dibuka dari penyimpanan perangkat.');
    }
  };

  const cetakUlang = () =>
    denganBerkas(async (b) => {
      await cetak([{ berkas: b, format: foto.format }], p);
      await ubahFoto(foto.id, { dicetak: foto.dicetak + 1 });
      kabariPerubahan();
    });

  const status = foto.status === 'terunggah' ? 'Sudah di Drive' : foto.galat ? `Belum terunggah. ${foto.galat}` : 'Menunggu diunggah. QR muncul setelah foto ada di Drive.';
  const waktu = teksWaktu(foto.dibuat);
  const tautan = foto.status === 'terunggah' ? tautanQr(foto) : undefined;
  return (
    <li className="kartu-foto">
      {mini && <img src={mini} alt={`${NAMA_FORMAT[foto.format]}, ${waktu}`} />}
      <div className="kartu-info">
        <strong>{waktu}</strong>
        <span className="petunjuk">
          {foto.acara}, <span className="angka">{teksUkuran(foto.ukuran)}</span>
        </span>
        <span className="petunjuk">{status}</span>
        {foto.sesi && <span className="petunjuk">QR berisi strip dan satu foto dari sesi ini.</span>}
        {foto.dicetak > 0 && (
          <span className="petunjuk">
            Dikirim ke printer <span className="angka">{foto.dicetak}</span> kali
          </span>
        )}
      </div>
      {tautan && (
        <button className="qr-kecil" aria-label={`Perbesar QR, ${waktu}`} onClick={() => tanya({ jenis: 'qr', foto })}>
          <Qr isi={tautan} keterangan="" piksel={360} />
          <span>Perbesar QR</span>
        </button>
      )}
      <div className="kartu-aksi">
        <button className="tombol tombol-garis" onClick={cetakUlang}>
          Cetak
        </button>
        <button className="tombol tombol-garis" onClick={() => denganBerkas((b) => unduh(b, namaBerkas(foto.dibuat, foto.format)))}>
          Unduh
        </button>
        <button className="tombol tombol-garis tombol-hapus" onClick={() => tanya({ jenis: 'hapus', foto })}>
          Hapus
        </button>
      </div>
    </li>
  );
}

export function Foto() {
  const p = usePengaturan();
  const s = useSinkron();
  const [batas, setBatas] = useState(PER_HALAMAN);
  const [daftar, setDaftar] = useState<DataFoto[] | null>(null);
  const [jumlah, setJumlah] = useState({ semua: 0, menunggu: 0 });
  const [ruang, setRuang] = useState<StorageEstimate>();
  const [galat, setGalat] = useState('');
  const [tanya, setTanya] = useState<Tanya | null>(null);

  useEffect(() => {
    let aktif = true;
    Promise.all([daftarFoto(batas), hitungFoto(), navigator.storage?.estimate?.()]).then(
      ([d, j, r]) => {
        if (!aktif) return;
        setDaftar(d);
        setJumlah(j);
        setRuang(r);
      },
      () => aktif && setGalat('Penyimpanan perangkat tidak bisa dibaca. Muat ulang halaman ini.'),
    );
    return () => {
      aktif = false;
    };
  }, [batas, s.versi]);

  const tautanTanya = tanya ? tautanQr(tanya.foto) : undefined;

  const hapus = async (id: string) => {
    setTanya(null);
    await hapusFoto(id);
    kabariPerubahan();
  };

  return (
    <section>
      <div className="judul-baris">
        <h2>Foto</h2>
        {jumlah.menunggu > 0 && s.sambungan === 'tersambung' && (
          <button className="tombol tombol-hijau" onClick={() => picuSinkron(true)} disabled={s.bekerja}>
            {s.bekerja ? 'Mengunggah...' : 'Unggah sekarang'}
          </button>
        )}
      </div>
      <p>
        <span className="angka">{jumlah.semua}</span> foto di perangkat ini, <span className="angka">{jumlah.menunggu}</span> belum di Drive.
        {ruang?.usage !== undefined && ruang.quota !== undefined && (
          <>
            {' '}
            Ruang terpakai <span className="angka">{teksUkuran(ruang.usage)}</span> dari <span className="angka">{teksUkuran(ruang.quota)}</span>{' '}
            yang diizinkan browser.
          </>
        )}
      </p>

      <FolderSimpan />

      <label className="isian isian-pendek" htmlFor="hapus-otomatis">
        Hapus otomatis dari perangkat
        <select
          id="hapus-otomatis"
          value={p.hapusSetelahHari}
          onChange={(e) => {
            ubahPengaturan({ hapusSetelahHari: Number(e.target.value) });
            void bersihkanFotoLama();
          }}
        >
          <option value={0}>Tidak pernah</option>
          {[7, 30, 90, 365].map((h) => (
            <option key={h} value={h}>
              Setelah {h} hari
            </option>
          ))}
        </select>
        <span className="petunjuk">Hanya foto yang sudah di Drive. Salinan di Drive dan di folder tidak ikut dihapus.</span>
      </label>

      {galat && (
        <p className="pesan-galat" role="alert">
          {galat}
        </p>
      )}
      {!daftar && !galat && <p role="status">Memuat foto...</p>}
      {daftar?.length === 0 && <p className="kosong">Belum ada foto. Foto muncul di sini setelah tamu memakai booth.</p>}
      {daftar && daftar.length > 0 && (
        <ul className="galeri">
          {daftar.map((f) => (
            <Kartu key={f.id} foto={f} tanya={setTanya} gagal={setGalat} />
          ))}
        </ul>
      )}
      {daftar && jumlah.semua > daftar.length && (
        <button className="tombol tombol-garis" onClick={() => setBatas((b) => b + PER_HALAMAN)}>
          Tampilkan foto lebih lama
        </button>
      )}

      <Dialog
        buka={tanya?.jenis === 'hapus'}
        judul="Hapus foto ini?"
        tutup={() => setTanya(null)}
        aksi="Hapus foto"
        jalankan={() => tanya && hapus(tanya.foto.id)}
      >
        {tanya?.foto.status === 'terunggah'
          ? 'Foto hilang dari perangkat ini. Salinan di Google Drive tetap ada.'
          : tanya?.foto.diFolder
            ? 'Foto hilang dari perangkat ini dan tidak diunggah ke Google Drive. Salinan di folder tetap ada.'
            : 'Foto ini belum ada di Google Drive, jadi akan hilang selamanya.'}
      </Dialog>
      <Dialog buka={tanya?.jenis === 'qr'} judul={tanya?.foto.sesi ? 'QR sesi foto' : 'QR foto'} tutup={() => setTanya(null)}>
        {tautanTanya && (
          <>
            <Qr isi={tautanTanya} keterangan={tanya?.foto.sesi ? 'Kode QR menuju folder sesi di Google Drive' : 'Kode QR menuju foto di Google Drive'} />
            <LinkPendek foto={tanya?.foto} salin />
            <a className="tautan" href={tautanTanya} target="_blank" rel="noreferrer">
              Buka di Google Drive
            </a>
          </>
        )}
      </Dialog>
    </section>
  );
}

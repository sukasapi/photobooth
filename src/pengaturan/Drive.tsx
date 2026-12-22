import { useEffect, useState } from 'react';
import { putuskanDrive, statusServer } from '../lib/drive';
import { useKeadaanSamakan } from '../lib/samakan';
import { periksaSambungan, picuSinkron, useSinkron } from '../lib/sinkron';
import { teksUkuran } from '../lib/tampilan';
import { Dialog } from './Dialog';
import { PasangPerangkat } from './Pasang';

const HASIL: Record<string, string> = {
  ditolak: 'Izin Google dibatalkan, jadi Drive belum tersambung.',
  izin_kurang: 'Centang izin akses file Google Drive di halaman Google, lalu sambungkan lagi.',
  sesi_kedaluwarsa: 'Halaman izin terlalu lama terbuka. Sambungkan lagi.',
  google_gagal: 'Google menolak sambungan. Periksa Client ID, Client Secret, dan alamat redirect.',
  belum_dikonfigurasi: 'Client ID Google belum diisi di server.',
  kode_kedaluwarsa: 'Kode dari perangkat lain sudah lewat 10 menit. Buat kode baru di perangkat yang tersambung, lalu scan lagi.',
  kode_salah: 'Kode dari perangkat lain tidak bisa dibaca. Scan ulang kodenya, atau sambungkan lewat tombol di bawah.',
};

const SAMAKAN = {
  belum: 'Memeriksa pengaturan di Drive...',
  bekerja: 'Menyamakan pengaturan...',
  sama: 'Browser ini sudah sama dengan Drive.',
  bentrok: 'Pilih dulu pengaturan yang mau dipakai, di bagian atas halaman ini.',
  tertunda: 'Pengaturan belum bisa disamakan.',
  gagal: 'Pengaturan belum bisa disamakan.',
};

export function Drive() {
  const s = useSinkron();
  const samakan = useKeadaanSamakan();
  const [hasil] = useState(() => new URLSearchParams(location.search).get('drive') ?? '');
  const [tanya, setTanya] = useState(false);
  const [gagalPutus, setGagalPutus] = useState(false);
  const [pendek, setPendek] = useState<boolean | null>(null);

  useEffect(() => {
    let aktif = true;
    statusServer().then(
      (st) => aktif && setPendek(Boolean(st.pendek)),
      () => {},
    );
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    if (location.search) history.replaceState(null, '', '/pengaturan#drive');
    void periksaSambungan().then(() => picuSinkron(true));
  }, []);

  const putuskan = async () => {
    setTanya(false);
    setGagalPutus(false);
    try {
      await putuskanDrive();
    } catch {
      setGagalPutus(true);
    }
    await periksaSambungan();
  };

  return (
    <section className="satu-kolom">
      <h2>Google Drive</h2>
      {HASIL[hasil] && s.sambungan !== 'tersambung' && (
        <p className="pesan-galat" role="alert">
          {HASIL[hasil]}
        </p>
      )}

      {hasil === 'dipasangkan' && s.sambungan === 'tersambung' && (
        <p className="pesan-ok" role="status">
          Perangkat ini tersambung lewat kode dari perangkat lain, tanpa izin Google ulang.
        </p>
      )}

      {s.sambungan === 'memeriksa' && (
        <p role="status">{s.online ? 'Memeriksa sambungan...' : 'Tidak ada internet. Sambungan diperiksa setelah online.'}</p>
      )}

      {s.sambungan === 'belum_dikonfigurasi' && (
        <>
          <p>Server ini belum punya Client ID Google. Isi dulu tiga nilai ini di berkas .env atau di pengaturan Vercel, lalu jalankan ulang:</p>
          <ul className="daftar-kode">
            <li>GOOGLE_CLIENT_ID</li>
            <li>GOOGLE_CLIENT_SECRET</li>
            <li>KUNCI_SESI</li>
          </ul>
        </>
      )}

      {(s.sambungan === 'belum_tersambung' || s.sambungan === 'dicabut') && (
        <>
          <p>
            {s.sambungan === 'dicabut'
              ? 'Google memutus sambungan ini. Foto baru tetap disimpan di perangkat dan diunggah setelah kamu menyambungkannya lagi.'
              : 'Sambungkan akun Google tempat foto disimpan. Kalau akun itu sudah dipakai di browser lain, pengaturannya ikut terambil. Aplikasi hanya bisa melihat file yang dibuatnya sendiri.'}
          </p>
          <a className="tombol tombol-hijau" href="/api/drive/mulai">
            Sambungkan Google Drive
          </a>
          <p className="petunjuk">
            Sudah ada perangkat lain yang tersambung? Di perangkat itu buka Google Drive, ketuk Sambungkan perangkat lain, lalu scan kodenya dengan
            perangkat ini. Tidak perlu izin Google lagi.
          </p>
        </>
      )}

      {s.sambungan === 'tersambung' && (
        <>
          <dl className="rincian">
            <dt>Akun</dt>
            <dd>{s.akun?.email ?? (s.online ? 'Memuat...' : 'Terbaca setelah online')}</dd>
            {s.akun && (
              <>
                <dt>Ruang terpakai</dt>
                <dd className="angka">
                  {s.akun.batas ? `${teksUkuran(s.akun.terpakai)} dari ${teksUkuran(s.akun.batas)}` : teksUkuran(s.akun.terpakai)}
                </dd>
              </>
            )}
            <dt>Internet</dt>
            <dd>{s.online ? 'Tersambung' : 'Terputus, foto menunggu di perangkat'}</dd>
            {pendek !== null && (
              <>
                <dt>Link pendek</dt>
                <dd>{pendek ? 'Aktif, tampil di bawah QR' : 'Belum diatur (opsional, lihat README)'}</dd>
              </>
            )}
          </dl>
          {s.galat && (
            <p className="pesan-galat" role="alert">
              {s.galat}
            </p>
          )}
          <div className="isian">
            <h3>Pengaturan di semua browser</h3>
            <p className="petunjuk">
              Nama acara, bingkai, footer, dan hitung mundur sama di semua browser yang tersambung ke akun ini. Kamera, printer, hapus otomatis, dan
              PIN tetap diatur di tiap perangkat.
            </p>
            {s.online && (
              <p role="status">{SAMAKAN[samakan.status]}</p>
            )}
          </div>
          <PasangPerangkat />
          <button className="tombol tombol-garis" onClick={() => setTanya(true)}>
            Putuskan akun ini
          </button>
          {gagalPutus && (
            <p className="pesan-galat" role="alert">
              Akun belum terputus karena server tidak menjawab. Coba lagi.
            </p>
          )}
        </>
      )}

      {s.alamatCallback && s.sambungan !== 'tersambung' && (
        <div className="isian">
          <h3>Alamat redirect untuk Google Cloud</h3>
          <p className="petunjuk">Salin persis ke Authorized redirect URIs.</p>
          <code>{s.alamatCallback}</code>
        </div>
      )}

      <Dialog buka={tanya} judul="Putuskan Google Drive?" tutup={() => setTanya(false)} aksi="Putuskan" jalankan={putuskan}>
        Foto yang sudah di Drive tidak dihapus. Foto baru menunggu di perangkat sampai ada akun yang disambungkan. Perangkat lain yang disambungkan
        lewat kode dari browser ini ikut terputus, karena memakai sambungan yang sama.
      </Dialog>
    </section>
  );
}

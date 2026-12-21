import { useEffect, useState } from 'react';
import { pindah } from '../lib/rute';
import { bukaKunci, kunciLagi, sedangTerbuka } from '../lib/pin';
import { useSamakan } from '../lib/samakan';
import { Acara } from './Acara';
import { Cetak } from './Cetak';
import { Drive } from './Drive';
import { Foto } from './Foto';
import { Kamera } from './Kamera';
import { Kunci } from './Kunci';
import { Pemberitahuan, TempatSimpan } from './Pemberitahuan';
import { Umum } from './Umum';

const BAGIAN = [
  { id: 'acara', nama: 'Bingkai', Isi: Acara },
  { id: 'kamera', nama: 'Kamera', Isi: Kamera },
  { id: 'cetak', nama: 'Printer', Isi: Cetak },
  { id: 'drive', nama: 'Google Drive', Isi: Drive },
  { id: 'foto', nama: 'Foto', Isi: Foto },
  { id: 'umum', nama: 'Lainnya', Isi: Umum },
] as const;

const bagianDariAlamat = () => BAGIAN.find((b) => `#${b.id}` === location.hash) ?? BAGIAN[0];

export function HalamanPengaturan() {
  const [terbuka, setTerbuka] = useState(sedangTerbuka);
  const [aktif, setAktif] = useState<(typeof BAGIAN)[number]>(bagianDariAlamat);
  useSamakan();

  useEffect(() => {
    if (!terbuka) return;
    const perpanjang = () => bukaKunci();
    const periksa = setInterval(() => !sedangTerbuka() && setTerbuka(false), 10_000);
    addEventListener('pointerdown', perpanjang);
    addEventListener('keydown', perpanjang);
    return () => {
      clearInterval(periksa);
      removeEventListener('pointerdown', perpanjang);
      removeEventListener('keydown', perpanjang);
    };
  }, [terbuka]);

  useEffect(() => {
    const ubah = () => setAktif(bagianDariAlamat());
    addEventListener('hashchange', ubah);
    return () => removeEventListener('hashchange', ubah);
  }, []);

  if (!terbuka) return <Kunci terbuka={() => setTerbuka(true)} />;

  const bukaBooth = (penuh: boolean) => {
    kunciLagi();
    if (penuh) void document.documentElement.requestFullscreen?.().catch(() => {});
    pindah('/');
  };

  return (
    <div className="atur">
      <header className="atur-kepala">
        <div>
          <h1>Pengaturan</h1>
          <TempatSimpan />
        </div>
        <div className="baris-tombol">
          <button className="tombol tombol-garis" onClick={() => bukaBooth(true)}>
            Booth layar penuh
          </button>
          <button className="tombol tombol-hijau" onClick={() => bukaBooth(false)}>
            Buka booth
          </button>
        </div>
      </header>
      <nav className="atur-menu" aria-label="Bagian pengaturan">
        {BAGIAN.map((b) => (
          <a key={b.id} href={`#${b.id}`} aria-current={b.id === aktif.id ? 'page' : undefined}>
            {b.nama}
          </a>
        ))}
      </nav>
      <main className="atur-isi">
        <Pemberitahuan diBagianDrive={aktif.id === 'drive'} />
        <aktif.Isi />
      </main>
    </div>
  );
}

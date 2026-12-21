import { useEffect, useState } from 'react';
import { Booth } from './booth/Booth';
import { namaAplikasi, usePengaturan } from './lib/pengaturan';
import { HalamanPengaturan } from './pengaturan/Halaman';

export function App() {
  const [jalur, setJalur] = useState(location.pathname);
  const p = usePengaturan();
  const nama = namaAplikasi(p);
  const footer = p.footer.trim();
  useEffect(() => {
    document.title = nama;
  }, [nama]);
  useEffect(() => {
    const ubah = () => setJalur(location.pathname);
    addEventListener('popstate', ubah);
    return () => removeEventListener('popstate', ubah);
  }, []);
  const diPengaturan = jalur.replace(/\/+$/, '') === '/pengaturan';
  return (
    <div className={`aplikasi${footer ? ' ada-kaki' : ''}`}>
      {diPengaturan ? <HalamanPengaturan /> : <Booth />}
      {footer && <footer className={`kaki${diPengaturan ? '' : ' kaki-booth'}`}>{footer}</footer>}
    </div>
  );
}

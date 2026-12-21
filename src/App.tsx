import { useEffect, useState } from 'react';
import { Booth } from './booth/Booth';
import { HalamanPengaturan } from './pengaturan/Halaman';

export function App() {
  const [jalur, setJalur] = useState(location.pathname);
  useEffect(() => {
    const ubah = () => setJalur(location.pathname);
    addEventListener('popstate', ubah);
    return () => removeEventListener('popstate', ubah);
  }, []);
  return jalur.replace(/\/+$/, '') === '/pengaturan' ? <HalamanPengaturan /> : <Booth />;
}

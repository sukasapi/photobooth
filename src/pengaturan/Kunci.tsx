import { useState, type FormEvent } from 'react';
import { adaPin, buatPin, cekPin, pinSah } from '../lib/pin';

export function Kunci({ terbuka }: { terbuka: () => void }) {
  const [baru] = useState(() => !adaPin());
  const [pin, setPin] = useState('');
  const [ulang, setUlang] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinSah(pin)) return setPesan('PIN berisi 4 sampai 8 angka.');
    if (baru && pin !== ulang) return setPesan('Kedua PIN belum sama.');
    setSibuk(true);
    if (baru) {
      await buatPin(pin);
      return terbuka();
    }
    const h = await cekPin(pin);
    if (h.ok) return terbuka();
    setSibuk(false);
    setPin('');
    setPesan(h.tungguDetik ? `Terlalu banyak salah. Tunggu ${h.tungguDetik} detik.` : 'PIN salah.');
  };

  const kolom = (id: string, label: string, nilai: string, atur: (v: string) => void, fokus = false) => (
    <label className="isian" htmlFor={id}>
      {label}
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete={baru ? 'new-password' : 'current-password'}
        maxLength={8}
        value={nilai}
        autoFocus={fokus}
        onChange={(e) => atur(e.target.value.replace(/\D/g, ''))}
      />
    </label>
  );

  return (
    <main className="kunci">
      <form onSubmit={kirim}>
        <h1>{baru ? 'Buat PIN pengaturan' : 'Masukkan PIN'}</h1>
        <p>
          {baru
            ? 'PIN ini menjaga pengaturan dari tamu. Berlaku hanya di browser ini, jadi catat baik-baik. Kalau sudah pernah mengatur di browser lain, sambungkan Google Drive setelah ini supaya pengaturannya terambil.'
            : 'Hanya penyelenggara yang bisa mengubah pengaturan.'}
        </p>
        {kolom('pin', 'PIN', pin, setPin, true)}
        {baru && kolom('pin-ulang', 'Ulangi PIN', ulang, setUlang)}
        <p className="pesan-galat" role="alert">
          {pesan}
        </p>
        <button className="tombol tombol-hijau tombol-besar" disabled={sibuk}>
          {baru ? 'Simpan PIN' : 'Buka pengaturan'}
        </button>
        <a className="tautan" href="/">
          Kembali ke booth
        </a>
      </form>
    </main>
  );
}

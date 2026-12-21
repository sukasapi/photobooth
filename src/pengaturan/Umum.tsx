import { useState, type FormEvent } from 'react';
import { BAWAAN, ubahPengaturan, usePengaturan } from '../lib/pengaturan';
import { buatPin, pinSah } from '../lib/pin';

export function Umum() {
  const p = usePengaturan();
  const [pin, setPin] = useState('');
  const [pesan, setPesan] = useState('');

  const ganti = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinSah(pin)) return setPesan('PIN berisi 4 sampai 8 angka.');
    await buatPin(pin);
    setPin('');
    setPesan('PIN sudah diganti.');
  };

  return (
    <section className="satu-kolom">
      <h2>Lainnya</h2>
      <label className="isian" htmlFor="nama-aplikasi">
        Nama aplikasi
        <input
          id="nama-aplikasi"
          maxLength={40}
          placeholder={BAWAAN.namaAplikasi}
          value={p.namaAplikasi}
          onChange={(e) => ubahPengaturan({ namaAplikasi: e.target.value })}
        />
        <span className="petunjuk">Tampil di judul jendela dan di atas nama acara pada layar tamu.</span>
      </label>
      <label className="isian" htmlFor="footer">
        Teks footer
        <input id="footer" maxLength={60} value={p.footer} onChange={(e) => ubahPengaturan({ footer: e.target.value })} />
        <span className="petunjuk">Tampil di bawah semua layar dan tidak tercetak di foto. Kosongkan untuk menyembunyikannya.</span>
      </label>
      <label className="isian" htmlFor="kembali">
        Layar hasil kembali ke awal setelah
        <select id="kembali" value={p.detikKembali} onChange={(e) => ubahPengaturan({ detikKembali: Number(e.target.value) })}>
          {[30, 60, 90, 120].map((d) => (
            <option key={d} value={d}>
              {d} detik
            </option>
          ))}
        </select>
      </label>
      <form className="isian" onSubmit={ganti}>
        <label className="isian" htmlFor="pin-baru">
          PIN baru
          <input
            id="pin-baru"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          />
          <span className="petunjuk">4 sampai 8 angka, berlaku di perangkat ini.</span>
        </label>
        <button className="tombol tombol-hijau">Ganti PIN</button>
        <p role="status">{pesan}</p>
      </form>
    </section>
  );
}

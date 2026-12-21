import { useEffect, useState } from 'react';
import { Cermin } from '../booth/Cermin';
import { canonDidukung, pilihCanon, useKamera } from '../lib/kamera';
import { ubahPengaturan, usePengaturan } from '../lib/pengaturan';

export function Kamera() {
  const p = usePengaturan();
  const kamera = useKamera(p);
  const [daftar, setDaftar] = useState<MediaDeviceInfo[]>([]);
  const [pesan, setPesan] = useState('');
  const siap = kamera.keadaan.status === 'siap';

  useEffect(() => {
    const perangkat = navigator.mediaDevices;
    if (!perangkat) return;
    // Nama kamera baru terisi setelah izin diberikan, jadi daftar dimuat ulang saat kamera siap.
    const muat = () => void perangkat.enumerateDevices().then((d) => setDaftar(d.filter((x) => x.kind === 'videoinput' && x.deviceId)));
    muat();
    perangkat.addEventListener('devicechange', muat);
    return () => perangkat.removeEventListener('devicechange', muat);
  }, [siap]);

  const pasangkan = async () => {
    setPesan('');
    try {
      await pilihCanon();
      kamera.cobaLagi();
    } catch (e) {
      const dibatalkan = e instanceof DOMException && e.name === 'NotFoundError';
      setPesan(
        dibatalkan
          ? 'Belum ada kamera yang dipilih. Pastikan Canon menyala dan kabel USB terpasang.'
          : 'Kamera tidak bisa dipasangkan. Cabut kabel USB, pasang lagi, lalu ulangi.',
      );
    }
  };

  return (
    <div className="dua-kolom">
      <section>
        <h2>Kamera</h2>
        <fieldset className="isian">
          <legend>Sumber kamera</legend>
          <label className="centang">
            <input
              type="radio"
              name="sumber"
              checked={p.sumberKamera === 'perangkat'}
              onChange={() => ubahPengaturan({ sumberKamera: 'perangkat' })}
            />
            Webcam atau kamera perangkat
          </label>
          <label className="centang">
            <input
              type="radio"
              name="sumber"
              checked={p.sumberKamera === 'canon'}
              disabled={!canonDidukung()}
              onChange={() => ubahPengaturan({ sumberKamera: 'canon' })}
            />
            Canon lewat USB (uji coba)
          </label>
          {!canonDidukung() && <span className="petunjuk">Browser ini tidak mendukung kamera USB. Pakai Chrome di Android atau komputer.</span>}
        </fieldset>

        {p.sumberKamera === 'perangkat' ? (
          <label className="isian" htmlFor="kamera">
            Kamera yang dipakai
            <select id="kamera" value={p.idKamera} onChange={(e) => ubahPengaturan({ idKamera: e.target.value })}>
              <option value="">Otomatis (kamera depan)</option>
              {daftar.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Kamera ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="isian">
            <p className="petunjuk">
              Nyalakan Canon, atur kualitas gambar ke JPEG, dan matikan mode hemat daya di kamera. Cukup dipasangkan sekali di perangkat ini.
            </p>
            <button className="tombol tombol-hijau" onClick={pasangkan}>
              Pasangkan Canon
            </button>
            <p className="pesan-galat" role="alert">
              {pesan}
            </p>
          </div>
        )}

        <label className="centang">
          <input type="checkbox" checked={p.cermin} onChange={(e) => ubahPengaturan({ cermin: e.target.checked })} />
          Pratinjau seperti cermin (hasil foto tidak terbalik)
        </label>
        <label className="isian" htmlFor="mundur">
          Hitung mundur sebelum tiap foto
          <select id="mundur" value={p.hitungMundur} onChange={(e) => ubahPengaturan({ hitungMundur: Number(e.target.value) })}>
            {[3, 5, 8, 10].map((d) => (
              <option key={d} value={d}>
                {d} detik
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="uji-kamera" aria-label="Uji kamera">
        <Cermin {...kamera} cermin={p.cermin} />
      </section>
    </div>
  );
}

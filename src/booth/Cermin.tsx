import { useEffect, useRef } from 'react';
import type { KeadaanKamera } from '../lib/kamera';

interface Props {
  keadaan: KeadaanKamera;
  cermin: boolean;
  sumber: 'perangkat' | 'canon';
  cobaLagi: () => void;
  pakaiPerangkat: () => void;
}

export function Cermin({ keadaan, cermin, sumber, cobaLagi, pakaiPerangkat }: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const elemen = keadaan.status === 'siap' ? keadaan.kamera.elemen : null;

  useEffect(() => {
    if (!elemen || !wadah.current) return;
    wadah.current.append(elemen);
    // Video berhenti sendiri setiap kali dipindah ke tempat lain di halaman.
    if (elemen instanceof HTMLVideoElement) void elemen.play().catch(() => {});
    return () => elemen.remove();
  }, [elemen]);

  return (
    <div ref={wadah} className={`cermin${cermin ? ' cermin-balik' : ''}`}>
      {keadaan.status === 'membuka' && <p className="cermin-pesan">Membuka kamera...</p>}
      {keadaan.status === 'galat' && (
        <div className="cermin-pesan" role="alert">
          <h2>{keadaan.galat.judul}</h2>
          <p>{keadaan.galat.saran}</p>
          <div className="baris-tombol">
            <button className="tombol tombol-utama" onClick={cobaLagi}>
              Coba lagi
            </button>
            {sumber === 'canon' && (
              <button className="tombol tombol-garis-terang" onClick={pakaiPerangkat}>
                Pakai kamera perangkat
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

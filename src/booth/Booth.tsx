import { useCallback, useEffect, useState } from 'react';
import { keJpeg, perkecil, susun } from '../lib/bingkai';
import { simpanFoto, type Foto, type Format } from '../lib/db';
import { ambilIdStok } from '../lib/drive';
import { salinKeFolder } from '../lib/folder';
import { useKamera } from '../lib/kamera';
import { namaAplikasi, usePengaturan } from '../lib/pengaturan';
import { kunciLagi } from '../lib/pin';
import { kabariPerubahan, keadaanSinkron, picuSinkron } from '../lib/sinkron';
import { siapkanBingkai } from '../lib/tampilan';
import { Ambil } from './Ambil';
import { Awal } from './Awal';
import { Hasil } from './Hasil';
import { Tinjau } from './Tinjau';

type Layar =
  | { nama: 'awal' }
  | { nama: 'ambil'; format: Format }
  | { nama: 'tinjau'; format: Format; foto: HTMLCanvasElement[] }
  | { nama: 'hasil'; id: string; format: Format; berkas: Blob; tersimpan: boolean };

function useLayarMenyala() {
  useEffect(() => {
    let kunci: WakeLockSentinel | undefined;
    const minta = async () => {
      if (document.visibilityState === 'visible') kunci = await navigator.wakeLock?.request('screen').catch(() => undefined);
    };
    void minta();
    document.addEventListener('visibilitychange', minta);
    return () => {
      document.removeEventListener('visibilitychange', minta);
      void kunci?.release();
    };
  }, []);
}

export function Booth() {
  const p = usePengaturan();
  const kamera = useKamera(p);
  const [layar, setLayar] = useState<Layar>({ nama: 'awal' });
  useLayarMenyala();

  useEffect(() => {
    kunciLagi();
    // Tanpa ini browser boleh membuang foto ketika ruang perangkat menipis.
    void navigator.storage?.persist?.();
  }, []);

  const keAwal = useCallback(() => setLayar({ nama: 'awal' }), []);

  const pakai = useCallback(
    async (format: Format, foto: HTMLCanvasElement[]) => {
      const kanvas = await susun(format, foto, await siapkanBingkai(p, format));
      const berkas = await keJpeg(kanvas);
      const rekaman: Foto = {
        id: crypto.randomUUID(),
        acara: p.acara.trim() || namaAplikasi(p),
        format,
        dibuat: Date.now(),
        mini: await keJpeg(perkecil(kanvas, 480), 0.8),
        ukuran: berkas.size,
        status: 'menunggu',
        percobaan: 0,
        cobaLagi: 0,
        dicetak: 0,
      };
      let tersimpan = true;
      try {
        if (keadaanSinkron().sambungan === 'tersambung') rekaman.driveId = await ambilIdStok();
        await simpanFoto(rekaman, berkas);
        kabariPerubahan();
        void picuSinkron();
        void salinKeFolder();
      } catch (e) {
        console.error('Foto gagal disimpan', e);
        tersimpan = false;
      }
      setLayar({ nama: 'hasil', id: rekaman.id, format, berkas, tersimpan });
    },
    [p],
  );

  switch (layar.nama) {
    case 'awal':
      return <Awal kamera={kamera} pilih={(format) => setLayar({ nama: 'ambil', format })} />;
    case 'ambil':
      return (
        <Ambil
          kamera={kamera}
          format={layar.format}
          batal={keAwal}
          selesai={(foto) => setLayar({ nama: 'tinjau', format: layar.format, foto })}
        />
      );
    case 'tinjau':
      return (
        <Tinjau
          format={layar.format}
          foto={layar.foto}
          ulangi={() => setLayar({ nama: 'ambil', format: layar.format })}
          pakai={() => pakai(layar.format, layar.foto)}
        />
      );
    case 'hasil':
      return <Hasil id={layar.id} format={layar.format} berkas={layar.berkas} tersimpan={layar.tersimpan} selesai={keAwal} />;
  }
}

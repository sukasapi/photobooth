import { useCallback, useEffect, useState } from 'react';
import { keJpeg, perkecil, susun } from '../lib/bingkai';
import { simpanFoto, type Foto } from '../lib/db';
import { ambilIdStok, folderSesiUntuk } from '../lib/drive';
import { salinKeFolder } from '../lib/folder';
import { useKamera } from '../lib/kamera';
import { namaAplikasi, usePengaturan } from '../lib/pengaturan';
import { kunciLagi } from '../lib/pin';
import { formatSesi, rencana, type Langkah, type Potret, type Sesi } from '../lib/sesi';
import { kabariPerubahan, keadaanSinkron, picuSinkron } from '../lib/sinkron';
import { siapkanBingkai } from '../lib/tampilan';
import { Ambil } from './Ambil';
import { Awal } from './Awal';
import { Hasil, type LembarHasil } from './Hasil';
import { Tinjau } from './Tinjau';

type Layar =
  | { nama: 'awal' }
  | { nama: 'ambil'; sesi: Sesi; langkah: Langkah[] }
  | { nama: 'tinjau'; sesi: Sesi; langkah: Langkah[]; potret: Potret }
  | { nama: 'hasil'; lembar: LembarHasil[]; tersimpan: boolean };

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

  const mulai = useCallback((sesi: Sesi) => setLayar({ nama: 'ambil', sesi, langkah: rencana(sesi, p.fotoTunggal) }), [p.fotoTunggal]);

  const pakai = useCallback(
    async (sesi: Sesi, potret: Potret, pilihan: number) => {
      const disusun = [];
      for (const format of formatSesi(sesi)) {
        const foto = format === 'strip' ? potret.strip : potret.tunggal.slice(pilihan, pilihan + 1);
        const kanvas = await susun(format, foto, await siapkanBingkai(p, format));
        disusun.push({ format, berkas: await keJpeg(kanvas), mini: await keJpeg(perkecil(kanvas, 480), 0.8) });
      }
      const dibuat = Date.now();
      const kelompok = sesi === 'keduanya' ? crypto.randomUUID() : undefined;
      const lembar: LembarHasil[] = disusun.map((d) => ({ id: crypto.randomUUID(), format: d.format, berkas: d.berkas }));
      let tersimpan = true;
      try {
        const tersambung = keadaanSinkron().sambungan === 'tersambung';
        const folderSesi = kelompok && tersambung ? await folderSesiUntuk(kelompok) : undefined;
        for (const [i, d] of disusun.entries()) {
          const rekaman: Foto = {
            id: lembar[i]!.id,
            acara: p.acara.trim() || namaAplikasi(p),
            format: d.format,
            dibuat,
            mini: d.mini,
            ukuran: d.berkas.size,
            status: 'menunggu',
            percobaan: 0,
            cobaLagi: 0,
            dicetak: 0,
            sesi: kelompok,
            folderSesi,
          };
          if (tersambung) rekaman.driveId = await ambilIdStok();
          await simpanFoto(rekaman, d.berkas);
        }
        kabariPerubahan();
        void picuSinkron();
        void salinKeFolder();
      } catch (e) {
        console.error('Foto gagal disimpan', e);
        tersimpan = false;
      }
      setLayar({ nama: 'hasil', lembar, tersimpan });
    },
    [p],
  );

  switch (layar.nama) {
    case 'awal':
      return <Awal kamera={kamera} mulai={mulai} />;
    case 'ambil':
      return (
        <Ambil
          kamera={kamera}
          langkah={layar.langkah}
          batal={keAwal}
          selesai={(potret) => setLayar({ nama: 'tinjau', sesi: layar.sesi, langkah: layar.langkah, potret })}
        />
      );
    case 'tinjau':
      return (
        <Tinjau
          sesi={layar.sesi}
          potret={layar.potret}
          ulangi={() => setLayar({ nama: 'ambil', sesi: layar.sesi, langkah: layar.langkah })}
          pakai={(pilihan) => pakai(layar.sesi, layar.potret, pilihan)}
        />
      );
    case 'hasil':
      return <Hasil lembar={layar.lembar} tersimpan={layar.tersimpan} selesai={keAwal} />;
  }
}

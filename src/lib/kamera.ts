import { useCallback, useEffect, useState } from 'react';
import type { Pengaturan } from './pengaturan';

export interface Jepretan {
  gambar: ImageBitmap;
  lebar: number;
  tinggi: number;
}

export interface Kamera {
  jenis: 'perangkat' | 'canon';
  elemen: HTMLVideoElement | HTMLCanvasElement;
  jepret(): Promise<Jepretan>;
  tutup(): void;
}

export class GalatKamera extends Error {
  constructor(
    readonly judul: string,
    readonly saran: string,
  ) {
    super(judul);
  }
}

const PESAN: Record<string, [string, string]> = {
  NotAllowedError: ['Izin kamera ditolak', 'Ketuk ikon di sebelah alamat situs, izinkan kamera, lalu coba lagi.'],
  NotFoundError: ['Kamera tidak ditemukan', 'Pasang webcam atau pakai perangkat yang punya kamera, lalu coba lagi.'],
  NotReadableError: ['Kamera sedang dipakai aplikasi lain', 'Tutup Zoom, Meet, atau aplikasi kamera lain, lalu coba lagi.'],
};

export function keGalatKamera(e: unknown): GalatKamera {
  if (e instanceof GalatKamera) return e;
  const nama = e instanceof DOMException ? e.name : '';
  const [judul, saran] = PESAN[nama] ?? ['Kamera tidak bisa dibuka', 'Cabut dan pasang lagi kameranya, lalu coba lagi.'];
  return new GalatKamera(judul, saran);
}

function denganBatas<T>(kerja: Promise<T>, ms: number, galat: GalatKamera): Promise<T> {
  let pengatur: ReturnType<typeof setTimeout>;
  const batas = new Promise<never>((_, gagal) => (pengatur = setTimeout(() => gagal(galat), ms)));
  return Promise.race([kerja, batas]).finally(() => clearTimeout(pengatur));
}

async function bukaPerangkat(idKamera: string, saatPutus: (g: GalatKamera) => void): Promise<Kamera> {
  if (!navigator.mediaDevices) {
    throw new GalatKamera('Browser memblokir kamera', 'Buka aplikasi lewat alamat https:// atau http://localhost.');
  }
  const minta = (pilih: MediaTrackConstraints) =>
    navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...pilih } });
  const aliran = idKamera
    ? await minta({ deviceId: { exact: idKamera } }).catch((e: unknown) => {
        const hilang = e instanceof DOMException && ['OverconstrainedError', 'NotFoundError'].includes(e.name);
        if (hilang) return minta({ facingMode: 'user' });
        throw e;
      })
    : await minta({ facingMode: 'user' });

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = aliran;
  aliran.getVideoTracks()[0]!.onended = () => saatPutus(new GalatKamera('Kamera terputus', 'Periksa kabel kamera, lalu coba lagi.'));
  await video.play();

  return {
    jenis: 'perangkat',
    elemen: video,
    async jepret() {
      const gambar = await createImageBitmap(video);
      return { gambar, lebar: gambar.width, tinggi: gambar.height };
    },
    tutup() {
      aliran.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      video.srcObject = null;
    },
  };
}

interface KameraGphoto {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  capturePreviewAsBlob(): Promise<Blob>;
  captureImageAsFile(): Promise<File>;
}
interface PustakaGphoto {
  Camera: { new (): KameraGphoto; showPicker(): Promise<void> };
}

// Alamatnya sengaja berupa variabel supaya Vite tidak ikut membundel pustaka ini.
const ALAMAT_GPHOTO = '/gphoto2/build/camera.js';
const muatGphoto = () => import(/* @vite-ignore */ ALAMAT_GPHOTO) as Promise<PustakaGphoto>;

export const canonDidukung = () => 'usb' in navigator && globalThis.crossOriginIsolated;

/** Memunculkan daftar perangkat USB milik browser. Harus dipanggil dari ketukan pengguna. */
export async function pilihCanon() {
  const { Camera } = await muatGphoto();
  await Camera.showPicker();
}

const jeda = (ms: number) => new Promise((s) => setTimeout(s, ms));

async function bukaCanon(saatPutus: (g: GalatKamera) => void): Promise<Kamera> {
  if (!canonDidukung()) {
    throw new GalatKamera('Browser ini tidak bisa memakai Canon lewat USB', 'Pakai Chrome atau Edge di Android atau komputer.');
  }
  const izin = await navigator.usb.getDevices();
  if (!izin.length) {
    throw new GalatKamera('Canon belum dipasangkan', 'Nyalakan kamera, sambungkan kabel USB, lalu pasangkan di /pengaturan bagian Kamera.');
  }
  const { Camera } = await muatGphoto();
  const kamera = new Camera();
  const gagalSambung = new GalatKamera(
    'Canon tidak menjawab',
    'Matikan lalu nyalakan kamera, cabut dan pasang lagi kabel USB. Di Windows, driver kamera harus diganti ke WinUSB dulu.',
  );
  await denganBatas(kamera.connect(), 20_000, gagalSambung).catch(() => {
    throw gagalSambung;
  });

  const layar = document.createElement('canvas');
  const ctx = layar.getContext('2d')!;
  let aktif = true;
  let memotret = false;

  const ambilBingkai = async () => {
    const g = await createImageBitmap(await denganBatas(kamera.capturePreviewAsBlob(), 8000, gagalSambung));
    if (layar.width !== g.width || layar.height !== g.height) {
      layar.width = g.width;
      layar.height = g.height;
    }
    ctx.drawImage(g, 0, 0);
    g.close();
  };

  try {
    await ambilBingkai();
  } catch {
    void kamera.disconnect();
    throw gagalSambung;
  }

  void (async () => {
    let gagal = 0;
    while (aktif) {
      if (memotret) {
        await jeda(50);
        continue;
      }
      try {
        await ambilBingkai();
        gagal = 0;
      } catch {
        if (++gagal >= 5) {
          if (aktif) saatPutus(new GalatKamera('Canon terputus', 'Periksa baterai dan kabel USB, lalu coba lagi.'));
          return;
        }
        await jeda(200);
      }
    }
  })();

  return {
    jenis: 'canon',
    elemen: layar,
    async jepret() {
      memotret = true;
      try {
        const berkas = await denganBatas(
          kamera.captureImageAsFile(),
          15_000,
          new GalatKamera('Canon gagal memotret', 'Biasanya karena fokus tidak terkunci. Coba lagi, atau ubah lensa ke fokus manual.'),
        );
        const gambar = await createImageBitmap(berkas).catch(() => {
          throw new GalatKamera('Format foto Canon tidak terbaca', 'Ubah kualitas gambar di kamera dari RAW ke JPEG.');
        });
        return { gambar, lebar: gambar.width, tinggi: gambar.height };
      } finally {
        memotret = false;
      }
    },
    tutup() {
      aktif = false;
      void kamera.disconnect();
    },
  };
}

export type KeadaanKamera =
  | { status: 'membuka' }
  | { status: 'siap'; kamera: Kamera }
  | { status: 'galat'; galat: GalatKamera };

export function useKamera(p: Pick<Pengaturan, 'sumberKamera' | 'idKamera'>) {
  const [keadaan, setKeadaan] = useState<KeadaanKamera>({ status: 'membuka' });
  const [percobaan, setPercobaan] = useState(0);
  const [paksaPerangkat, setPaksaPerangkat] = useState(false);
  const sumber = paksaPerangkat ? 'perangkat' : p.sumberKamera;

  useEffect(() => {
    let aktif = true;
    let terbuka: Kamera | undefined;
    const saatPutus = (galat: GalatKamera) => aktif && setKeadaan({ status: 'galat', galat });
    setKeadaan({ status: 'membuka' });
    (sumber === 'canon' ? bukaCanon(saatPutus) : bukaPerangkat(p.idKamera, saatPutus)).then(
      (kamera) => {
        if (!aktif) return kamera.tutup();
        terbuka = kamera;
        setKeadaan({ status: 'siap', kamera });
      },
      (e: unknown) => aktif && setKeadaan({ status: 'galat', galat: keGalatKamera(e) }),
    );
    return () => {
      aktif = false;
      terbuka?.tutup();
    };
  }, [sumber, p.idKamera, percobaan]);

  const cobaLagi = useCallback(() => setPercobaan((n) => n + 1), []);
  const pakaiPerangkat = useCallback(() => setPaksaPerangkat(true), []);
  return { keadaan, sumber, cobaLagi, pakaiPerangkat };
}

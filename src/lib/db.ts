export type Format = 'strip' | 'tunggal';
export type StatusFoto = 'menunggu' | 'terunggah';

export interface Foto {
  id: string;
  acara: string;
  format: Format;
  dibuat: number;
  mini: Blob;
  ukuran: number;
  status: StatusFoto;
  driveId?: string;
  diDrive?: boolean;
  /** Strip dan satu foto dari sesi yang sama berbagi nilai ini dan satu folder Drive. */
  sesi?: string;
  folderSesi?: string;
  diFolder?: boolean;
  percobaan: number;
  cobaLagi: number;
  galat?: string;
  dicetak: number;
}

let koneksi: Promise<IDBDatabase> | undefined;

function buka(): Promise<IDBDatabase> {
  koneksi ??= new Promise((selesai, gagal) => {
    const r = indexedDB.open('photobooth', 1);
    r.onupgradeneeded = () => {
      const foto = r.result.createObjectStore('foto', { keyPath: 'id' });
      foto.createIndex('dibuat', 'dibuat');
      foto.createIndex('status', ['status', 'dibuat']);
      r.result.createObjectStore('berkas');
      r.result.createObjectStore('lain');
    };
    r.onsuccess = () => {
      r.result.onclose = () => (koneksi = undefined);
      selesai(r.result);
    };
    r.onerror = () => {
      koneksi = undefined;
      gagal(r.error);
    };
  });
  return koneksi;
}

type Toko = 'foto' | 'berkas' | 'lain';

/** Hasil baru dikembalikan setelah transaksi benar-benar selesai ditulis. */
async function transaksi<T>(toko: Toko[], mode: IDBTransactionMode, kerja: (tx: IDBTransaction, hasil: (v: T) => void) => void): Promise<T> {
  const db = await buka();
  return new Promise((selesai, gagal) => {
    const tx = db.transaction(toko, mode);
    let nilai: T;
    tx.oncomplete = () => selesai(nilai);
    tx.onerror = () => gagal(tx.error);
    tx.onabort = () => gagal(tx.error ?? new DOMException('Transaksi batal', 'AbortError'));
    kerja(tx, (v) => (nilai = v));
  });
}

export function simpanFoto(foto: Foto, berkas: Blob): Promise<void> {
  return transaksi(['foto', 'berkas'], 'readwrite', (tx) => {
    tx.objectStore('foto').put(foto);
    tx.objectStore('berkas').put(berkas, foto.id);
  });
}

export function ambilFoto(id: string): Promise<Foto | undefined> {
  return transaksi(['foto'], 'readonly', (tx, hasil) => {
    const r = tx.objectStore('foto').get(id);
    r.onsuccess = () => hasil(r.result);
  });
}

export function ambilBerkas(id: string): Promise<Blob | undefined> {
  return transaksi(['berkas'], 'readonly', (tx, hasil) => {
    const r = tx.objectStore('berkas').get(id);
    r.onsuccess = () => hasil(r.result);
  });
}

export function ubahFoto(id: string, perubahan: Partial<Foto>): Promise<Foto | undefined> {
  return transaksi(['foto'], 'readwrite', (tx, hasil) => {
    const toko = tx.objectStore('foto');
    const r = toko.get(id);
    r.onsuccess = () => {
      if (!r.result) return;
      const baru = { ...r.result, ...perubahan };
      toko.put(baru);
      hasil(baru);
    };
  });
}

export function hapusFoto(id: string): Promise<void> {
  return transaksi(['foto', 'berkas'], 'readwrite', (tx) => {
    tx.objectStore('foto').delete(id);
    tx.objectStore('berkas').delete(id);
  });
}

/** Foto terbaru lebih dulu. */
export function daftarFoto(jumlah: number): Promise<Foto[]> {
  return transaksi(['foto'], 'readonly', (tx, hasil) => {
    const daftar: Foto[] = [];
    hasil(daftar);
    const r = tx.objectStore('foto').index('dibuat').openCursor(null, 'prev');
    r.onsuccess = () => {
      if (!r.result || daftar.length >= jumlah) return;
      daftar.push(r.result.value);
      r.result.continue();
    };
  });
}

/** Foto yang dibuat sejak waktu tertentu, yang terlama lebih dulu. */
export function fotoSejak(ms: number): Promise<Foto[]> {
  return transaksi(['foto'], 'readonly', (tx, hasil) => {
    const r = tx.objectStore('foto').index('dibuat').getAll(IDBKeyRange.lowerBound(ms));
    r.onsuccess = () => hasil(r.result);
  });
}

const rentang = (status: StatusFoto, sampai = Infinity) => IDBKeyRange.bound([status, 0], [status, sampai]);

/** Foto dengan status tertentu, yang terlama lebih dulu. */
export function fotoBerstatus(status: StatusFoto, sampai?: number): Promise<Foto[]> {
  return transaksi(['foto'], 'readonly', (tx, hasil) => {
    const r = tx.objectStore('foto').index('status').getAll(rentang(status, sampai));
    r.onsuccess = () => hasil(r.result);
  });
}

export function hitungFoto(): Promise<{ semua: number; menunggu: number }> {
  return transaksi(['foto'], 'readonly', (tx, hasil) => {
    const nilai = { semua: 0, menunggu: 0 };
    hasil(nilai);
    const toko = tx.objectStore('foto');
    const a = toko.count();
    a.onsuccess = () => (nilai.semua = a.result);
    const b = toko.index('status').count(rentang('menunggu'));
    b.onsuccess = () => (nilai.menunggu = b.result);
  });
}

export function baca<T>(kunci: string): Promise<T | undefined> {
  return transaksi(['lain'], 'readonly', (tx, hasil) => {
    const r = tx.objectStore('lain').get(kunci);
    r.onsuccess = () => hasil(r.result);
  });
}

/** Baca lalu tulis dalam satu transaksi, aman bila dua tab berjalan bersamaan. */
export function perbarui<T, H = void>(kunci: string, ubah: (lama: T | undefined) => { baru: T | undefined; hasil?: H }): Promise<H> {
  return transaksi(['lain'], 'readwrite', (tx, hasil) => {
    const toko = tx.objectStore('lain');
    const r = toko.get(kunci);
    r.onsuccess = () => {
      const u = ubah(r.result);
      if (u.baru === undefined) toko.delete(kunci);
      else toko.put(u.baru, kunci);
      hasil(u.hasil as H);
    };
  });
}

export const tulis = <T>(kunci: string, nilai: T | undefined) => perbarui<T>(kunci, () => ({ baru: nilai }));

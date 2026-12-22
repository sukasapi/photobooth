import { fotoBerstatus, perbarui, tulis, ubahFoto, type Foto } from './db';

const API = 'https://www.googleapis.com/drive/v3';
const UNGGAH = 'https://www.googleapis.com/upload/drive/v3/files';
// Google membatasi unggahan multipart di 5 MB.
const BATAS_MULTIPART = 4_500_000;
const BATAS_WAKTU = 60_000;
// Gambar bingkai bisa belasan MB, sedangkan internet di lokasi acara sering lambat.
const BATAS_WAKTU_BESAR = 10 * 60_000;
const STOK_ID = 20;
const FOLDER = 'application/vnd.google-apps.folder';

export type KodeGalat =
  | 'jaringan'
  | 'belum_tersambung'
  | 'dicabut'
  | 'penuh'
  | 'izin_publik'
  | 'id_ditolak'
  | 'sesi_ditolak'
  | 'folder_hilang'
  | 'lain';

export class GalatDrive extends Error {
  constructor(
    readonly kode: KodeGalat,
    pesan: string,
  ) {
    super(pesan);
  }
}

let token: { nilai: string; sampai: number } | null = null;
export const lupakanToken = () => (token = null);

async function ambil(url: string, init?: RequestInit, batas = BATAS_WAKTU) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(batas) });
  } catch {
    throw new GalatDrive('jaringan', 'Tidak ada sambungan internet.');
  }
}

export interface StatusServer {
  dikonfigurasi: boolean;
  tersambung: boolean;
  alamatCallback: string;
  /** Upstash sudah diatur, jadi link pendek bisa dibuat. */
  pendek: boolean;
}

export async function statusServer(): Promise<StatusServer> {
  const r = await ambil('/api/drive/status');
  if (!r.ok) throw new GalatDrive('jaringan', 'Server tidak menjawab.');
  return r.json();
}

async function ambilToken() {
  if (token && token.sampai > Date.now()) return token.nilai;
  const r = await ambil('/api/drive/token', { method: 'POST' });
  const data = await r.json().catch(() => ({}));
  if (r.ok) {
    token = { nilai: data.token, sampai: Date.now() + (data.berlaku - 120) * 1000 };
    return token.nilai;
  }
  if (data.kode === 'dicabut') throw new GalatDrive('dicabut', 'Sambungan Google Drive terputus. Sambungkan lagi.');
  if (r.status === 401 || r.status === 503) throw new GalatDrive('belum_tersambung', 'Google Drive belum disambungkan.');
  throw new GalatDrive('jaringan', 'Google tidak menjawab.');
}

async function google(url: string, init: RequestInit = {}, batas = BATAS_WAKTU, ulang = true): Promise<Response> {
  const r = await ambil(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await ambilToken()}` } }, batas);
  if (r.status === 401 && ulang) {
    lupakanToken();
    return google(url, init, batas, false);
  }
  return r;
}

async function galatDari(r: Response) {
  const data = await r.json().catch(() => null);
  const alasan: string = data?.error?.errors?.[0]?.reason ?? '';
  if (alasan === 'storageQuotaExceeded') return new GalatDrive('penuh', 'Google Drive penuh. Kosongkan ruang atau pakai akun lain.');
  if (r.status === 429 || r.status >= 500 || /rateLimit/i.test(alasan)) return new GalatDrive('jaringan', 'Google sedang sibuk.');
  return new GalatDrive('lain', data?.error?.message ?? `Google menjawab dengan kode ${r.status}.`);
}

const kirimJson = (isi: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(isi),
});

export interface AkunDrive {
  email: string;
  terpakai: number;
  batas: number | null;
}

export async function akunDrive(): Promise<AkunDrive> {
  const r = await google(`${API}/about?fields=user(emailAddress),storageQuota(limit,usage)`);
  if (!r.ok) throw await galatDari(r);
  const d = await r.json();
  const email: string = d.user?.emailAddress ?? '';
  // ID file dan folder terikat pada akun. Ganti akun berarti stok lama tidak berlaku.
  const berganti = await perbarui<string, boolean>('akunDrive', (lama) => ({ baru: email, hasil: lama !== email }));
  if (berganti) {
    await Promise.all(['idDrive', 'folderDrive', 'folderSesi', 'folderSesiSiap'].map((k) => tulis(k, undefined)));
    for (const f of await fotoBerstatus('menunggu')) await ubahFoto(f.id, { driveId: undefined, diDrive: false, folderSesi: undefined });
  }
  return { email, terpakai: Number(d.storageQuota?.usage ?? 0), batas: d.storageQuota?.limit ? Number(d.storageQuota.limit) : null };
}

/** ID file dipesan selagi online, supaya QR tetap bisa dibuat ketika internet putus. */
export async function isiStokId() {
  const kurang = await perbarui<string[], boolean>('idDrive', (l) => ({ baru: l, hasil: (l?.length ?? 0) < STOK_ID / 2 }));
  if (!kurang) return;
  const r = await google(`${API}/files/generateIds?count=${STOK_ID}&space=drive&type=files`);
  if (!r.ok) throw await galatDari(r);
  const { ids } = (await r.json()) as { ids: string[] };
  await perbarui<string[]>('idDrive', (l) => ({ baru: [...(l ?? []), ...ids] }));
}

export const ambilIdStok = () => perbarui<string[], string | undefined>('idDrive', (l) => ({ baru: l?.slice(1), hasil: l?.[0] }));

export async function folderAcara(acara: string): Promise<string> {
  const ada = await perbarui<Record<string, string>, string | undefined>('folderDrive', (l) => ({ baru: l, hasil: l?.[acara] }));
  if (ada) return ada;
  const r = await google(`${API}/files?fields=id`, kirimJson({ name: `Photobooth - ${acara}`, mimeType: FOLDER }));
  if (!r.ok) throw await galatDari(r);
  const { id } = await r.json();
  await perbarui<Record<string, string>>('folderDrive', (l) => ({ baru: { ...l, [acara]: id } }));
  return id;
}

export const lupakanFolder = (acara: string) =>
  perbarui<Record<string, string>>('folderDrive', (l) => {
    const { [acara]: _, ...sisa } = l ?? {};
    return { baru: sisa };
  });

/** ID folder untuk satu sesi. Foto kedua dari sesi yang sama mendapat ID yang sama. */
export async function folderSesiUntuk(sesi: string): Promise<string | undefined> {
  const ada = await perbarui<Record<string, string>, string | undefined>('folderSesi', (l) => ({ baru: l, hasil: l?.[sesi] }));
  if (ada) return ada;
  const id = await ambilIdStok();
  if (!id) return undefined;
  return perbarui<Record<string, string>, string>('folderSesi', (l) =>
    l?.[sesi] ? { baru: l, hasil: l[sesi] } : { baru: { ...l, [sesi]: id }, hasil: id },
  );
}

export const lupakanFolderSesi = (sesi: string) =>
  perbarui<Record<string, string>>('folderSesi', (l) => {
    const { [sesi]: _, ...sisa } = l ?? {};
    return { baru: sisa };
  });

/** Folder berisi strip dan satu foto dari satu sesi, dibuka untuk link, supaya tamu cukup scan satu QR. */
export async function siapkanFolderSesi(id: string, induk: string, nama: string) {
  const siap = await perbarui<Record<string, true>, boolean>('folderSesiSiap', (l) => ({ baru: l, hasil: Boolean(l?.[id]) }));
  if (siap) return;
  const r = await google(`${API}/files?fields=id`, kirimJson({ id, name: nama, mimeType: FOLDER, parents: [induk] }));
  // 409 berarti folder sudah dibuat, hanya jawabannya yang hilang.
  if (r.status === 404) throw new GalatDrive('folder_hilang', 'Folder acara di Drive sudah dihapus.');
  if (r.status === 400) throw new GalatDrive('sesi_ditolak', 'ID folder sesi ditolak Google.');
  if (!r.ok && r.status !== 409) throw await galatDari(r);
  await bukaUntukTautan(id);
  await perbarui<Record<string, true>>('folderSesiSiap', (l) => ({ baru: { ...l, [id]: true } }));
}

function multipart(method: 'POST' | 'PATCH', meta: object, berkas: Blob): RequestInit {
  const batas = `pb${crypto.randomUUID()}`;
  return {
    method,
    headers: { 'Content-Type': `multipart/related; boundary=${batas}` },
    body: new Blob([
      `--${batas}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${batas}\r\nContent-Type: ${berkas.type}\r\n\r\n`,
      berkas,
      `\r\n--${batas}--`,
    ]),
  };
}

export async function unggahFoto(id: string, folder: string, nama: string, berkas: Blob) {
  const meta = { id, name: nama, mimeType: berkas.type, parents: [folder] };
  const r = await google(`${UNGGAH}?uploadType=multipart&fields=id`, multipart('POST', meta, berkas));
  // 409 berarti unggahan sebelumnya sudah sampai, hanya jawabannya yang hilang.
  if (r.ok || r.status === 409) return;
  if (r.status === 404) throw new GalatDrive('folder_hilang', 'Folder acara di Drive sudah dihapus.');
  if (r.status === 400) throw new GalatDrive('id_ditolak', 'ID file ditolak Google.');
  throw await galatDari(r);
}

export async function bukaUntukTautan(id: string) {
  const r = await google(`${API}/files/${id}/permissions?fields=id`, kirimJson({ type: 'anyone', role: 'reader' }));
  if (r.ok) return;
  if (r.status === 404) throw new GalatDrive('id_ditolak', 'File tidak ada lagi di Drive.');
  const galat = await galatDari(r);
  if (r.status === 403 && galat.kode === 'lain') {
    throw new GalatDrive('izin_publik', 'Akun Google ini tidak boleh berbagi lewat link publik. Pakai akun Google pribadi.');
  }
  throw galat;
}

export const tautanDrive = (id: string) => `https://drive.google.com/file/d/${id}/view`;
export const tautanFolder = (id: string) => `https://drive.google.com/drive/folders/${id}`;

/** Foto dari sesi strip dan satu foto memakai QR folder sesinya, foto lain memakai QR filenya sendiri. */
const linkPendek = new Map<string, Promise<string | null>>();

/** Link pendek di alamat booth untuk folder sesi atau satu foto. null kalau belum diatur, offline, atau gagal. */
export function buatLinkPendek(f: Pick<Foto, 'sesi' | 'folderSesi' | 'driveId'>): Promise<string | null> {
  const tujuan = f.sesi ? f.folderSesi && { jenis: 'folder', id: f.folderSesi } : f.driveId && { jenis: 'berkas', id: f.driveId };
  if (!tujuan) return Promise.resolve(null);
  const kunci = `${tujuan.jenis}:${tujuan.id}`;
  let janji = linkPendek.get(kunci);
  if (!janji) {
    janji = ambil('/api/drive/pendek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tujuan) })
      .then(async (r) => (r.ok ? ((await r.json()) as { tautan: string }).tautan : null))
      .catch(() => null);
    linkPendek.set(kunci, janji);
    // Yang gagal tidak diingat, supaya dicoba lagi saat internet kembali.
    void janji.then((t) => t || linkPendek.delete(kunci));
  }
  return janji;
}

export function tautanQr(f: Pick<Foto, 'sesi' | 'folderSesi' | 'driveId'>) {
  if (f.sesi) return f.folderSesi ? tautanFolder(f.folderSesi) : undefined;
  return f.driveId ? tautanDrive(f.driveId) : undefined;
}

export interface BerkasPengaturan {
  id: string;
  versi: string;
}

/** Mencari file pengaturan milik aplikasi ini. Pencarian Google kadang terlambat, jadi ID yang sudah dikenal ikut dicoba. */
export async function cariPengaturan(idDikenal?: string): Promise<BerkasPengaturan | undefined> {
  const q = "appProperties has { key='photobooth' and value='pengaturan' } and trashed=false";
  const r = await google(`${API}/files?${new URLSearchParams({ q, orderBy: 'modifiedTime desc', pageSize: '1', fields: 'files(id)' })}`);
  if (!r.ok) throw await galatDari(r);
  const id: string | undefined = (await r.json()).files?.[0]?.id ?? idDikenal;
  if (!id) return undefined;
  const rinci = await google(`${API}/files/${id}?fields=id,trashed,appProperties`);
  if (rinci.status === 404) return undefined;
  if (!rinci.ok) throw await galatDari(rinci);
  const d = await rinci.json();
  return d.trashed ? undefined : { id, versi: d.appProperties?.versi ?? '' };
}

export async function isiBerkas(id: string): Promise<Blob> {
  const r = await google(`${API}/files/${id}?alt=media`, {}, BATAS_WAKTU_BESAR);
  if (r.status === 404) throw new GalatDrive('id_ditolak', 'File tidak ada lagi di Drive.');
  if (!r.ok) throw await galatDari(r);
  return r.blob().catch(() => {
    throw new GalatDrive('jaringan', 'Unduhan dari Google Drive terputus.');
  });
}

/** Membuat file baru, atau menimpa file yang ID-nya diberikan. File ini tidak dibagikan ke siapa pun. */
export async function simpanBerkas(id: string | undefined, meta: object, isi: Blob): Promise<string> {
  const alamat = id ? `${UNGGAH}/${id}` : UNGGAH;
  const method = id ? 'PATCH' : 'POST';
  let r: Response;
  if (isi.size <= BATAS_MULTIPART) {
    r = await google(`${alamat}?uploadType=multipart&fields=id`, multipart(method, meta, isi), BATAS_WAKTU_BESAR);
  } else {
    r = await google(`${alamat}?uploadType=resumable&fields=id`, { ...kirimJson(meta), method });
    const sesi = r.headers.get('Location');
    if (r.ok && !sesi) throw new GalatDrive('lain', 'Google tidak memberi alamat unggahan.');
    if (sesi) r = await ambil(sesi, { method: 'PUT', body: isi }, BATAS_WAKTU_BESAR);
  }
  if (!r.ok) throw await galatDari(r);
  return (await r.json()).id;
}

export async function buangBerkas(id: string) {
  const r = await google(`${API}/files/${id}?fields=id`, { ...kirimJson({ trashed: true }), method: 'PATCH' });
  if (!r.ok && r.status !== 404) throw await galatDari(r);
}

export interface TautanPasang {
  tautan: string;
  sampai: number;
}

/** Tautan berwaktu untuk menyambungkan perangkat lain memakai sambungan browser ini. */
export async function buatTautanPasang(): Promise<TautanPasang> {
  const r = await ambil('/api/drive/tautan', { method: 'POST' });
  if (r.status === 401) throw new GalatDrive('belum_tersambung', 'Browser ini belum tersambung ke Google Drive.');
  if (!r.ok) throw new GalatDrive('jaringan', 'Server tidak menjawab.');
  return r.json();
}

export async function putuskanDrive() {
  await ambil('/api/drive/putus', { method: 'POST' });
  lupakanToken();
}

const KUNCI = 'pb_pin';
const KUNCI_BUKA = 'pb_terbuka';
const BATAS_SALAH = 5;
const LAMA_KUNCI = 60_000;
const LAMA_BUKA = 15 * 60_000;

interface DataPin {
  garam: string;
  sidik: string;
  salah: number;
  terkunciSampai: number;
}

const keHex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), (x) => x.toString(16).padStart(2, '0')).join('');

async function sidik(pin: string, garam: string) {
  const kunci = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return keHex(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(garam), iterations: 210_000 }, kunci, 256),
  );
}

function muat(): DataPin | null {
  try {
    return JSON.parse(localStorage.getItem(KUNCI) ?? 'null') as DataPin | null;
  } catch {
    return null;
  }
}

export const adaPin = () => muat() !== null;
export const pinSah = (pin: string) => /^\d{4,8}$/.test(pin);

export async function buatPin(pin: string) {
  const garam = keHex(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem(KUNCI, JSON.stringify({ garam, sidik: await sidik(pin, garam), salah: 0, terkunciSampai: 0 } satisfies DataPin));
  bukaKunci();
}

export type HasilPin = { ok: true } | { ok: false; tungguDetik?: number };

export async function cekPin(pin: string): Promise<HasilPin> {
  const data = muat();
  if (!data) return { ok: false };
  const sisa = data.terkunciSampai - Date.now();
  if (sisa > 0) return { ok: false, tungguDetik: Math.ceil(sisa / 1000) };
  if ((await sidik(pin, data.garam)) === data.sidik) {
    localStorage.setItem(KUNCI, JSON.stringify({ ...data, salah: 0, terkunciSampai: 0 }));
    bukaKunci();
    return { ok: true };
  }
  const salah = data.salah + 1;
  const kunci = salah >= BATAS_SALAH;
  localStorage.setItem(KUNCI, JSON.stringify({ ...data, salah: kunci ? 0 : salah, terkunciSampai: kunci ? Date.now() + LAMA_KUNCI : 0 }));
  return kunci ? { ok: false, tungguDetik: LAMA_KUNCI / 1000 } : { ok: false };
}

// sessionStorage bertahan saat pindah ke halaman izin Google dan kembali lagi.
export const bukaKunci = () => sessionStorage.setItem(KUNCI_BUKA, String(Date.now() + LAMA_BUKA));
export const kunciLagi = () => sessionStorage.removeItem(KUNCI_BUKA);
export const sedangTerbuka = () => Number(sessionStorage.getItem(KUNCI_BUKA) ?? 0) > Date.now();

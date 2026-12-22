// Penyimpanan kecil Upstash Redis lewat REST, dipakai untuk link pendek.
// Nama env dari integrasi Vercel (KV_*) atau dari Upstash langsung (UPSTASH_*).
export function gudang() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export async function perintah(g, ...argumen) {
  const r = await fetch(g.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${g.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(argumen),
    signal: AbortSignal.timeout(8000),
  });
  const isi = await r.json().catch(() => null);
  if (!r.ok || !isi || 'error' in isi) throw new Error(`Upstash ${r.status}: ${isi?.error ?? 'jawaban tidak terbaca'}`);
  return isi.result;
}

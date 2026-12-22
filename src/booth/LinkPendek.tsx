import { useEffect, useState, type CSSProperties } from 'react';
import type { Foto } from '../lib/db';
import { buatLinkPendek } from '../lib/drive';

interface Props {
  foto?: Pick<Foto, 'sesi' | 'folderSesi' | 'driveId'>;
  /** Tombol salin, untuk penyelenggara yang mengirim link lewat chat. */
  salin?: boolean;
}

/** Link pendek di bawah QR untuk HP yang tidak bisa scan. Tidak tampil kalau belum diatur atau internet putus. */
export function LinkPendek({ foto, salin }: Props) {
  const [tautan, setTautan] = useState<string | null>(null);
  const [disalin, setDisalin] = useState(false);
  const kunci = foto ? `${foto.sesi ?? ''}|${foto.folderSesi ?? ''}|${foto.driveId ?? ''}` : '';

  useEffect(() => {
    setTautan(null);
    if (!foto) return;
    let aktif = true;
    const coba = () => void buatLinkPendek(foto).then((t) => aktif && t && setTautan(t));
    coba();
    window.addEventListener('online', coba);
    return () => {
      aktif = false;
      window.removeEventListener('online', coba);
    };
    // Bergantung pada kunci, bukan objek foto, karena objeknya dibuat ulang tiap kali galeri dimuat.
  }, [kunci]);

  if (!tautan) return null;
  const u = new URL(tautan);
  return (
    <div className="link-pendek">
      <p>
        Tidak bisa scan? Ketik di browser HP:
        {/* Alamat dan /f/kode tidak pernah dipotong di tengah: tanda - di ujung baris bisa dikira pemenggal lalu tidak diketik */}
        <span className="angka" style={{ '--huruf-host': u.host.length } as CSSProperties}>
          <span className="link-host">{u.host}</span>
          <span className="link-jalur">{u.pathname}</span>
        </span>
      </p>
      {salin && (
        <button
          className="tombol tombol-garis"
          onClick={() =>
            void navigator.clipboard.writeText(tautan).then(
              () => setDisalin(true),
              () => setDisalin(false),
            )
          }
        >
          {disalin ? 'Link disalin' : 'Salin link'}
        </button>
      )}
    </div>
  );
}

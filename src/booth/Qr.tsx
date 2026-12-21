import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

export function Qr({ isi, keterangan }: { isi: string; keterangan: string }) {
  const [gambar, setGambar] = useState<string>();
  useEffect(() => {
    let aktif = true;
    void QRCode.toDataURL(isi, { errorCorrectionLevel: 'M', margin: 2, width: 720, color: { dark: '#1D2733', light: '#FFFFFF' } }).then(
      (g) => aktif && setGambar(g),
    );
    return () => {
      aktif = false;
    };
  }, [isi]);
  return gambar ? <img className="qr" src={gambar} alt={keterangan} width={360} height={360} /> : <div className="qr" aria-hidden="true" />;
}

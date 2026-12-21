import { useEffect, useRef, useState } from 'react';

/** Menghitung mundur, dan mulai lagi dari awal setiap layar disentuh. */
export function useMundur(detik: number, habis: () => void, aktif = true) {
  const [sisa, setSisa] = useState(detik);
  const habisRef = useRef(habis);
  habisRef.current = habis;

  useEffect(() => {
    if (!aktif) return;
    let batas = Date.now() + detik * 1000;
    const ulang = () => {
      batas = Date.now() + detik * 1000;
      setSisa(detik);
    };
    const t = setInterval(() => {
      const s = Math.ceil((batas - Date.now()) / 1000);
      setSisa(Math.max(0, s));
      if (s <= 0) {
        clearInterval(t);
        habisRef.current();
      }
    }, 500);
    addEventListener('pointerdown', ulang);
    addEventListener('keydown', ulang);
    return () => {
      clearInterval(t);
      removeEventListener('pointerdown', ulang);
      removeEventListener('keydown', ulang);
    };
  }, [detik, aktif]);
  return sisa;
}

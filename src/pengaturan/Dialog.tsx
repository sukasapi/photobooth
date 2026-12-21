import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  buka: boolean;
  judul: string;
  children: ReactNode;
  tutup: () => void;
  aksi?: string;
  jalankan?: () => void;
}

/** Elemen dialog bawaan browser: Escape menutup dan fokus terkurung di dalamnya. */
export function Dialog({ buka, judul, children, tutup, aksi, jalankan }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (buka) ref.current?.showModal();
    else ref.current?.close();
  }, [buka]);
  return (
    <dialog ref={ref} onClose={tutup} aria-label={judul}>
      {buka && (
        <>
          <h2>{judul}</h2>
          <div>{children}</div>
          <div className="baris-tombol">
            <button className="tombol tombol-garis" onClick={tutup}>
              {aksi ? 'Batal' : 'Tutup'}
            </button>
            {aksi && (
              <button className="tombol tombol-hijau" onClick={jalankan}>
                {aksi}
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

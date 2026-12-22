import type { Format } from '../lib/db';
import type { useKamera } from '../lib/kamera';
import { BAWAAN, namaAplikasi, usePengaturan, type FotoTunggal } from '../lib/pengaturan';
import { useSamakan } from '../lib/samakan';
import type { Sesi } from '../lib/sesi';
import { useSinkron } from '../lib/sinkron';
import { NAMA_FORMAT, useBingkai } from '../lib/tampilan';
import { Cermin } from './Cermin';
import { Lembar } from './Lembar';

interface Props {
  kamera: ReturnType<typeof useKamera>;
  mulai: (sesi: Sesi) => void;
}

const AJAKAN_KEDUANYA: Record<FotoTunggal, string> = {
  pilih: 'Kamu dapat strip 4 foto dan satu foto favoritmu. Hitung mundur langsung berjalan.',
  terakhir: 'Kamu dapat strip 4 foto, dan foto terakhirnya juga jadi satu foto besar. Hitung mundur langsung berjalan.',
  tambahan: 'Kamu difoto 5 kali: 4 untuk strip, 1 untuk satu foto besar. Hitung mundur langsung berjalan.',
};

function Pilihan({ format, siap, mulai }: { format: Format; siap: boolean; mulai: (s: Sesi) => void }) {
  const bingkai = useBingkai(usePengaturan(), format);
  return (
    <button className="pilihan" disabled={!siap} onClick={() => mulai(format)}>
      <span className="pilihan-kertas" aria-hidden="true">
        <Lembar format={format} bingkai={bingkai} keterangan="" />
      </span>
      <span className="pilihan-nama">{NAMA_FORMAT[format]}</span>
    </button>
  );
}

function PilihanKeduanya({ siap, mulai }: { siap: boolean; mulai: (s: Sesi) => void }) {
  const p = usePengaturan();
  const strip = useBingkai(p, 'strip');
  const tunggal = useBingkai(p, 'tunggal');
  return (
    <button className="pilihan pilihan-keduanya" disabled={!siap} onClick={() => mulai('keduanya')}>
      <span className="pilihan-kertas" aria-hidden="true">
        <Lembar format="strip" bingkai={strip} keterangan="" />
        <Lembar format="tunggal" bingkai={tunggal} keterangan="" />
      </span>
      <span className="pilihan-nama">Mulai foto</span>
    </button>
  );
}

export function Awal({ kamera, mulai }: Props) {
  const p = usePengaturan();
  const { sambungan } = useSinkron();
  useSamakan();
  const siap = kamera.keadaan.status === 'siap';
  const nama = namaAplikasi(p);
  const judul = p.acara.trim() || nama;
  const keduanya = p.modeFoto === 'keduanya';
  return (
    <main className="booth awal">
      <section className="awal-cermin" aria-label="Pratinjau kamera">
        <Cermin {...kamera} cermin={p.cermin} />
      </section>
      <section className="awal-pilih">
        <div>
          {nama !== BAWAAN.namaAplikasi && nama !== judul && <p className="awal-merek">{nama}</p>}
          <h1>{judul}</h1>
        </div>
        <p className="awal-ajakan">{keduanya ? AJAKAN_KEDUANYA[p.fotoTunggal] : 'Pilih bentuk fotonya. Hitung mundur langsung berjalan.'}</p>
        {keduanya ? (
          <PilihanKeduanya siap={siap} mulai={mulai} />
        ) : (
          <div className="pilihan-daftar">
            <Pilihan format="strip" siap={siap} mulai={mulai} />
            <Pilihan format="tunggal" siap={siap} mulai={mulai} />
          </div>
        )}
        <p className="catatan">
          {sambungan === 'tersambung'
            ? 'Foto disimpan di perangkat ini dan di Google Drive penyelenggara. Siapa pun yang punya kode QR bisa membukanya.'
            : 'Foto disimpan di perangkat ini.'}
        </p>
      </section>
    </main>
  );
}

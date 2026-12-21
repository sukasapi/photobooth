import type { Format } from '../lib/db';
import type { useKamera } from '../lib/kamera';
import { usePengaturan } from '../lib/pengaturan';
import { useSinkron } from '../lib/sinkron';
import { NAMA_FORMAT, useBingkai } from '../lib/tampilan';
import { Cermin } from './Cermin';
import { Lembar } from './Lembar';

interface Props {
  kamera: ReturnType<typeof useKamera>;
  pilih: (format: Format) => void;
}

function Pilihan({ format, siap, pilih }: { format: Format; siap: boolean; pilih: (f: Format) => void }) {
  const bingkai = useBingkai(usePengaturan(), format);
  return (
    <button className="pilihan" disabled={!siap} onClick={() => pilih(format)}>
      <span className="pilihan-kertas" aria-hidden="true">
        <Lembar format={format} bingkai={bingkai} keterangan="" />
      </span>
      <span className="pilihan-nama">{NAMA_FORMAT[format]}</span>
    </button>
  );
}

export function Awal({ kamera, pilih }: Props) {
  const p = usePengaturan();
  const { sambungan } = useSinkron();
  const siap = kamera.keadaan.status === 'siap';
  return (
    <main className="booth awal">
      <section className="awal-cermin" aria-label="Pratinjau kamera">
        <Cermin {...kamera} cermin={p.cermin} />
      </section>
      <section className="awal-pilih">
        <h1>{p.acara.trim() || 'Photobooth'}</h1>
        <p className="awal-ajakan">Pilih bentuk fotonya. Hitung mundur langsung berjalan.</p>
        <div className="pilihan-daftar">
          <Pilihan format="strip" siap={siap} pilih={pilih} />
          <Pilihan format="tunggal" siap={siap} pilih={pilih} />
        </div>
        <p className="catatan">
          {sambungan === 'tersambung'
            ? 'Foto disimpan di perangkat ini dan di Google Drive penyelenggara. Siapa pun yang punya QR-nya bisa membuka foto.'
            : 'Foto disimpan di perangkat ini.'}
        </p>
      </section>
    </main>
  );
}

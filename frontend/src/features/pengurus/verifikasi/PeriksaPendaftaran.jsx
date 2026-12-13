import { useEffect, useState } from 'react';
import { Check, Eye, Info, Loader2, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Ringkasan } from '@/features/anggota/Alur';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import {
  KepalaAlur,
  KepalaKonfirmasi,
  NotaHasil,
  PilihAlasan,
  PilihKeputusan,
  SetelahIni,
  TombolLanjut,
} from '../alur';
import { getAnggota, verifikasiAnggota } from './api';
import { FotoKtp } from './FotoKtp';
import { kartu, pill, warna } from './gaya';

const LANGKAH = ['Periksa KTP & data', 'Keputusan', 'Konfirmasi'];
const ALASAN = [
  'Foto KTP tidak terbaca',
  'NIK sudah terdaftar',
  'Nama tidak sesuai KTP',
  'Lainnya',
];
const TAG = {
  menunggu: ['Menunggu', 'bg-[#e8f0fe] text-[#2563eb]'],
  aktif: ['Aktif', 'bg-[#e7f6ec] text-[#059638]'],
  ditolak: ['Ditolak', 'bg-[#fdecec] text-[#dc2626]'],
  nonaktif: ['Nonaktif', 'bg-[#f5f7f6] text-[#667085]'],
};
const lapisKartu = 'mx-auto w-full max-w-155 space-y-4 rounded-3xl bg-white p-5 sm:p-6';

/**
 * FR-42 · Figma S-03 (periksa), S-05/S-05b (keputusan & alasan), S-05c/d (konfirmasi), S-06 (nota).
 * @param {{ id: string, onKembali: (pesan?: string) => void, onBerubah: () => void }} props
 */
export function PeriksaPendaftaran({ id, onKembali, onBerubah }) {
  const [muat, setMuat] = useState({ data: null, galat: '' });
  const a = muat.data;
  useJudul(
    'Verifikasi Pendaftaran',
    a ? `${a.kode_pendaftaran}, ${a.nama_sesuai_ktp}` : 'Memuat data pendaftaran',
  );

  const [langkah, setLangkah] = useState(1);
  const [cocok, setCocok] = useState([]);
  const [keputusan, setKeputusan] = useState(null); // 'terima' | 'tolak'
  const [pilihAlasan, setPilihAlasan] = useState(ALASAN[0]);
  const [lainnya, setLainnya] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [diterima, setDiterima] = useState(null);

  useEffect(() => {
    let batal = false;
    getAnggota(id).then(
      (data) => !batal && setMuat({ data, galat: '' }),
      (e) => !batal && setMuat({ data: null, galat: e.message }),
    );
    return () => {
      batal = true;
    };
  }, [id]);

  const kembaliDaftar = <KepalaAlur label="Daftar pendaftaran" onKembali={() => onKembali()} />;
  if (muat.galat)
    return (
      <div className="space-y-4">
        {kembaliDaftar}
        <Alert variant="error">{muat.galat}</Alert>
      </div>
    );
  if (!a)
    return (
      <p className="flex items-center gap-2 text-sm text-[#667085]">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
      </p>
    );

  const menunggu = a.status_akun === 'menunggu';
  const [labelTag, warnaTag] = TAG[a.status_akun] ?? TAG.menunggu;
  const alasan = pilihAlasan === 'Lainnya' ? lainnya.trim() : pilihAlasan;
  const alasanSah = alasan.length >= 5;
  const tolak = keputusan === 'tolak';
  const namaDepan = a.nama_sesuai_ktp.split(' ')[0];

  async function kirim() {
    setProses(true);
    setGalat('');
    try {
      const hasil = await verifikasiAnggota(
        id,
        tolak ? { aksi: 'tolak', alasan } : { aksi: 'terima' },
      );
      onBerubah();
      if (tolak) onKembali(`Pendaftaran ${hasil.nama_sesuai_ktp} ditolak.`);
      else setDiterima(hasil);
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  const dataDiri = [
    ['Nama sesuai KTP', a.nama_sesuai_ktp],
    ['NIK', a.nik_tersamar],
    ['Alamat', a.alamat],
    ['Nomor HP', a.nomor_telepon],
  ];

  // Langkah 1: foto KTP + data yang dicocokkan (juga tampilan baca untuk status aktif/ditolak).
  if (langkah === 1)
    return (
      <div className="space-y-4">
        <KepalaAlur
          label="Daftar pendaftaran"
          onKembali={() => onKembali()}
          langkah={menunggu ? LANGKAH : undefined}
          aktif={1}
        />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className={cn(kartu, 'space-y-3')} aria-labelledby="judul-ktp">
            <div className="flex items-center justify-between gap-2">
              <h2 id="judul-ktp" className="font-semibold text-[#101828]">
                Foto KTP
              </h2>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', warnaTag)}>
                {labelTag}
              </span>
            </div>
            <FotoKtp key={a.ktp_berkas_id} berkasId={a.ktp_berkas_id} />
            <p className="text-xs text-[#667085]">
              Pastikan foto jelas, tidak terpotong, dan bukan hasil edit.
            </p>
          </section>

          <section className={cn(kartu, 'space-y-3')} aria-labelledby="judul-cocok">
            <div>
              <h2 id="judul-cocok" className="font-semibold text-[#101828]">
                {menunggu ? 'Cocokkan dengan foto' : 'Data pendaftaran'}
              </h2>
              {menunggu && (
                <p className="mt-1 text-xs text-[#667085]">
                  Data diisi sendiri oleh calon anggota. Centang yang sudah sesuai.
                </p>
              )}
            </div>
            <ul className="space-y-2.5">
              {dataDiri.map(([label, nilai]) => {
                const ok = cocok.includes(label);
                const isi = (
                  <>
                    {menunggu && (
                      <span
                        aria-hidden
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-md',
                          ok ? 'bg-[#059638] text-white' : 'border border-[#d0d5dd] bg-white',
                        )}
                      >
                        {ok && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block text-xs text-[#667085]">{label}</span>
                      <span className="block font-semibold wrap-break-word text-[#101828]">
                        {nilai}
                      </span>
                    </span>
                  </>
                );
                const kelas = cn(
                  'flex min-h-13 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm',
                  ok ? 'bg-[#e7f6ec]' : 'bg-[#f5f7f6]',
                );
                return (
                  <li key={label}>
                    {menunggu ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={ok}
                        onClick={() =>
                          setCocok((c) => (ok ? c.filter((x) => x !== label) : [...c, label]))
                        }
                        className={kelas}
                      >
                        {isi}
                      </button>
                    ) : (
                      <div className={kelas}>{isi}</div>
                    )}
                  </li>
                );
              })}
              {a.kode_anggota && (
                <li className="flex justify-between gap-3 rounded-xl bg-[#e7f6ec] px-3.5 py-3 text-sm">
                  <span className="text-[#667085]">Kode anggota</span>
                  <span className="font-semibold text-[#0b5d2a]">{a.kode_anggota}</span>
                </li>
              )}
              {a.alasan_tolak && (
                <li className="rounded-xl bg-[#fdecec] px-3.5 py-3 text-sm">
                  <span className="block text-xs text-[#667085]">Alasan ditolak</span>
                  <span className="font-semibold text-[#b42318]">{a.alasan_tolak}</span>
                </li>
              )}
            </ul>
            {menunggu && (
              <p className="flex items-center gap-2 rounded-xl bg-[#e8f0fe] px-3 py-2.5 text-xs text-[#101828]">
                <Info className="size-4 shrink-0 text-[#2563eb]" aria-hidden />
                Kode anggota dibuat otomatis saat pendaftaran diterima.
              </p>
            )}
          </section>
        </div>
        {menunggu && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#667085]">
              Ada data yang tidak sesuai? Lanjut, lalu pilih Tolak di langkah berikutnya.
            </p>
            <TombolLanjut onClick={() => setLangkah(2)}>Lanjut ke keputusan</TombolLanjut>
          </div>
        )}
      </div>
    );

  // Langkah 2: keputusan (S-05), lalu layar alasan bila menolak (S-05b).
  if (langkah === 2 || langkah === 2.5) {
    const layarAlasan = langkah === 2.5;
    return (
      <div className="space-y-4">
        <KepalaAlur
          label="Kembali"
          onKembali={() => setLangkah(layarAlasan ? 2 : 1)}
          langkah={LANGKAH}
          aktif={2}
        />
        <section className={lapisKartu}>
          {layarAlasan ? (
            <>
              <div>
                <h2 className="font-heading text-xl font-bold text-[#101828]">Alasan penolakan</h2>
                <p className="mt-1 text-sm text-[#667085]">
                  Pilih alasan. Calon anggota akan melihatnya.
                </p>
              </div>
              <PilihAlasan pilihan={ALASAN} nilai={pilihAlasan} onPilih={setPilihAlasan}>
                {pilihAlasan === 'Lainnya' && (
                  <label className="block">
                    <span className="sr-only">Tulis alasan</span>
                    <textarea
                      value={lainnya}
                      onChange={(e) => setLainnya(e.target.value)}
                      maxLength={200}
                      rows={3}
                      placeholder="Tulis alasan (minimal 5 karakter)"
                      className="w-full rounded-xl border border-[#e4e7ec] px-3.5 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm"
                    />
                  </label>
                )}
              </PilihAlasan>
            </>
          ) : (
            <>
              <h2 className="font-heading text-xl font-bold text-[#101828]">
                Terima pendaftaran {a.nama_sesuai_ktp}?
              </h2>
              <PilihKeputusan
                nilai={keputusan}
                onPilih={setKeputusan}
                terima={['Terima', 'Akun aktif dan kode anggota dibuat.']}
                tolak={['Tolak', 'Calon anggota boleh mendaftar ulang.']}
              />
            </>
          )}
          <div className="flex justify-end gap-2.5 max-sm:flex-col">
            <button
              type="button"
              onClick={() => setLangkah(layarAlasan ? 2 : 1)}
              className={cn(pill, warna.soft, 'max-sm:hidden')}
            >
              Kembali
            </button>
            <TombolLanjut
              disabled={layarAlasan ? !alasanSah : !keputusan}
              onClick={() => setLangkah(tolak && !layarAlasan ? 2.5 : 3)}
            />
          </div>
        </section>
      </div>
    );
  }

  // Langkah 3: konfirmasi akhir.
  const baris = tolak
    ? [
        ['Nomor pendaftaran', a.kode_pendaftaran],
        ['Nama sesuai KTP', a.nama_sesuai_ktp, 'font-semibold'],
        ['Keputusan', 'Tolak', 'font-semibold text-[#dc2626]'],
        ['Alasan', alasan],
      ]
    : [
        ['Nomor pendaftaran', a.kode_pendaftaran],
        ['Nama sesuai KTP', a.nama_sesuai_ktp, 'font-semibold'],
        ['NIK', a.nik_tersamar],
        ['Alamat', a.alamat],
        ['Nomor HP', a.nomor_telepon],
        ['Keputusan', 'Terima', 'font-semibold text-[#059638]'],
      ];
  return (
    <div className="space-y-4">
      <KepalaAlur
        label="Kembali"
        onKembali={() => setLangkah(tolak ? 2.5 : 2)}
        langkah={LANGKAH}
        aktif={3}
      />
      <section className={lapisKartu}>
        <KepalaKonfirmasi
          Ikon={tolak ? X : Eye}
          bahaya={tolak}
          judul={`${tolak ? 'Tolak' : 'Terima'} pendaftaran ${a.nama_sesuai_ktp}?`}
          sub={
            tolak
              ? 'Cek sekali lagi. Alasan ini akan dilihat calon anggota.'
              : 'Cek sekali lagi. Data ini akan menjadi data anggota.'
          }
        />
        <Ringkasan baris={baris} />
        <SetelahIni
          bahaya={tolak}
          butir={
            tolak
              ? ['Calon anggota melihat alasan penolakan', 'Calon anggota boleh mendaftar ulang']
              : [
                  a.username
                    ? `Akun ${namaDepan} aktif dan bisa masuk dengan nama pengguna ${a.username}`
                    : `Akun ${namaDepan} aktif dan bisa masuk`,
                  'Kode anggota dibuat otomatis',
                ]
          }
        />
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={() => setLangkah(1)}
            disabled={proses}
            className={cn(pill, warna.soft)}
          >
            Kembali periksa
          </button>
          <button
            type="button"
            onClick={kirim}
            disabled={proses}
            className={cn(pill, tolak ? warna.danger : warna.lime, 'max-sm:h-12')}
          >
            {proses ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : tolak ? (
              <X className="size-4" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
            {tolak ? 'Tolak pendaftaran' : 'Terima pendaftaran'}
          </button>
        </div>
      </section>

      {diterima && (
        <NotaHasil
          judul="Pendaftaran diterima"
          sub={`Akun ${namaDepan} kini aktif dan bisa masuk${a.username ? ' dengan nama pengguna di bawah' : ''}.`}
          baris={[
            ['Kode anggota', diterima.kode_anggota, 'font-semibold text-[#059638]'],
            ['Nama', diterima.nama_sesuai_ktp],
            ...(a.username ? [['Nama pengguna', a.username]] : []),
          ]}
          aksi={
            <button
              type="button"
              onClick={() => onKembali()}
              className={cn(pill, warna.lime, 'w-full')}
            >
              Kembali ke daftar
            </button>
          }
        />
      )}
    </div>
  );
}

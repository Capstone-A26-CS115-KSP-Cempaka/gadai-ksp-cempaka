import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { ambilParameter, ubahParameter, ubahPersenPinjaman } from '@/api/parameter';
import { Alert } from '@/components/ui/alert';
import { formatAngka, formatPersen, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Isian, Lembar, kolom } from '../master-data/ModalMasterData';
import { kartu, pill, warna } from '../verifikasi/gaya';

/**
 * Parameter gadai (FR-05): Pengurus melihat & mengubah, Pemilik hanya melihat.
 * Modul: pengurus (dipakai juga di pemilik) · Penanggung jawab: Hafizh
 */

const BARU = 'Berlaku untuk pengajuan dan transaksi baru. Transaksi lama tidak berubah.';
const LANGSUNG = 'Langsung berlaku untuk semua gadai aktif.';

// kali: faktor disimpan sebagai pecahan (0,9) tetapi ditampilkan dan diisi sebagai persen (90).
const GRUP = [
  [
    'Bunga & masa gadai',
    [
      ['bunga_persen', 'Bunga per bulan', '%', BARU],
      [
        'masa_gadai_bulan',
        'Masa gadai',
        'bulan',
        'Langsung tampil di ketentuan pengajuan dan jadwal bunga anggota.',
      ],
    ],
  ],
  [
    'Jatuh tempo & lelang',
    [
      ['ambang_jatuh_tempo_hari', 'Pengingat sebelum jatuh tempo', 'hari', LANGSUNG],
      ['batas_lelang_bulan', 'Siap lelang setelah menunggak', 'bulan', LANGSUNG],
    ],
  ],
  [
    'Pengajuan',
    [
      [
        'batas_kedatangan_hari',
        'Batas datang ke kantor',
        'hari',
        'Berlaku untuk pengajuan yang diterima setelah ini.',
      ],
      [
        'maks_pengajuan_aktif',
        'Pengajuan aktif per anggota',
        'pengajuan',
        'Berlaku untuk pengajuan berikutnya.',
      ],
      ['faktor_pinjaman_min', 'Pinjaman minimal dari maksimal', '%', BARU, 100],
    ],
  ],
  [
    'Kondisi barang',
    ['a', 'b', 'c'].map((g) => [
      `faktor_grade_${g}`,
      `Faktor grade ${g.toUpperCase()}`,
      '%',
      'Berlaku untuk peninjauan barang berikutnya.',
      100,
    ]),
  ],
  [
    'Harga acuan',
    [
      [
        'hari_tinjau_harga',
        'Harga perlu ditinjau setelah',
        'hari',
        'Langsung berlaku di Master Data.',
      ],
    ],
  ],
];

const denganSatuan = (n, satuan) =>
  satuan === '%' ? formatPersen(n) : `${formatAngka(n)} ${satuan}`;
/** Pecahan ↔ persen tanpa galat koma (0,29 × 100 = 28,999…). */
const bulat = (n) => Math.round(n * 1e4) / 1e4;

/** @param {{ item: { judul, satuan, berlaku, nilai, min, maks, langkah, simpan }, onTutup, onSelesai }} p */
function ModalUbah({ item, onTutup, onSelesai }) {
  const [isi, setIsi] = useState(item.nilai ?? '');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const rentang = `${denganSatuan(item.min, item.satuan)} sampai ${denganSatuan(item.maks, item.satuan)}`;
  const n = Number(isi);
  const diLuar = isi !== '' && !(n >= item.min && n <= item.maks); // NaN juga di luar rentang
  const valid = isi !== '' && !diLuar && n !== item.nilai;

  async function kirim(e) {
    e.preventDefault();
    setProses(true);
    setGalat('');
    try {
      await item.simpan(n);
      onSelesai(`${item.judul} diubah menjadi ${denganSatuan(n, item.satuan)}.`);
    } catch (err) {
      setGalat(err.details?.[0]?.message ?? err.message);
      setProses(false);
    }
  }

  return (
    <Lembar judul="Ubah parameter" sub={item.judul} onTutup={onTutup}>
      <form className="space-y-3.5" onSubmit={kirim} noValidate>
        <Isian label={`${item.judul} (${item.satuan})`}>
          <input
            type="number"
            inputMode="decimal"
            className={kolom}
            value={isi}
            min={item.min}
            max={item.maks}
            step={item.langkah}
            onChange={(e) => setIsi(e.target.value)}
            autoFocus
            required
            aria-invalid={diLuar || undefined}
            aria-describedby="rentang-parameter"
          />
        </Isian>
        {diLuar && (
          <p role="alert" className="text-xs font-medium text-[#dc2626]">
            Nilai harus {rentang}.
          </p>
        )}
        <p id="rentang-parameter" className="text-xs text-[#667085]">
          {rentang}. {item.berlaku}
        </p>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex gap-2.5">
          <button type="button" onClick={onTutup} className={cn(pill, warna.soft, 'flex-1 px-3')}>
            Batal
          </button>
          <button
            type="submit"
            disabled={!valid || proses}
            className={cn(pill, warna.lime, 'flex-1 px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan
          </button>
        </div>
      </form>
    </Lembar>
  );
}

/** Satu baris parameter: judul, keterangan, nilai, tombol ubah (`label` = nama lengkap untuk tombol). */
function Baris({ judul, label = judul, ket, nilai, onUbah }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold wrap-break-word text-[#101828]">{judul}</p>
        {ket && <p className="text-xs wrap-break-word text-[#667085]">{ket}</p>}
      </div>
      <p className="shrink-0 text-right font-heading text-base font-bold text-[#101828]">{nilai}</p>
      {onUbah && (
        <button
          type="button"
          onClick={onUbah}
          aria-label={`Ubah ${label}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white hover:bg-[#eceeed]"
        >
          <Pencil className="size-4" aria-hidden />
        </button>
      )}
    </li>
  );
}

/** @param {{ bisaUbah?: boolean }} props tanpa bisaUbah = hanya lihat (Pemilik) */
export function DaftarParameter({ bisaUbah = false }) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');
  const [modal, setModal] = useState(null);

  const muat = useCallback(() => {
    ambilParameter().then(
      (d) => {
        setGalat('');
        setData(d);
      },
      (e) => setGalat(e.message),
    );
  }, []);
  useEffect(muat, [muat]);

  const buka = (item) => {
    setPesan('');
    setModal(item);
  };
  const perKunci = Object.fromEntries((data?.parameter ?? []).map((p) => [p.kunci, p]));
  const persen = data?.rentang_persen;

  return (
    <div className="space-y-4">
      {pesan && <Alert variant="success">{pesan}</Alert>}
      {galat && <Alert variant="error">{galat}</Alert>}
      {!data && !galat && (
        <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />
      )}

      {data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4">
            {GRUP.map(([grup, isi]) => (
              <section key={grup} className={cn(kartu, 'space-y-3')}>
                <h2 className="font-heading text-base font-bold text-[#101828]">{grup}</h2>
                <ul className="space-y-2">
                  {isi.map(([kunci, judul, satuan, berlaku, kali = 1]) => {
                    const p = perKunci[kunci];
                    const nilai = p.nilai === null ? null : bulat(p.nilai * kali);
                    return (
                      <Baris
                        key={kunci}
                        judul={judul}
                        ket={
                          p.diubah_pada &&
                          `Diubah ${p.diubah_oleh} · ${formatTanggalJam(p.diubah_pada)}`
                        }
                        nilai={nilai === null ? 'Belum diisi' : denganSatuan(nilai, satuan)}
                        onUbah={
                          bisaUbah
                            ? () =>
                                buka({
                                  judul,
                                  satuan,
                                  berlaku,
                                  nilai,
                                  min: bulat(p.min * kali),
                                  maks: bulat(p.maks * kali),
                                  langkah: bulat(kali / 10 ** p.desimal),
                                  simpan: (n) => ubahParameter(kunci, bulat(n / kali)),
                                })
                            : undefined
                        }
                      />
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <section className={cn(kartu, 'space-y-3')}>
            <div>
              <h2 className="font-heading text-base font-bold text-[#101828]">
                Pinjaman maksimal per jenis barang
              </h2>
              <p className="text-xs text-[#667085]">Persentase dari nilai taksiran.</p>
            </div>
            <ul className="space-y-2">
              {data.jenis_barang.map((j) => (
                <Baris
                  key={j.id}
                  judul={j.nama}
                  label={`Pinjaman maksimal ${j.nama}`}
                  ket={j.aktif ? null : 'Nonaktif'}
                  nilai={denganSatuan(j.persen_pinjaman_maks, '%')}
                  onUbah={
                    bisaUbah
                      ? () =>
                          buka({
                            judul: `Pinjaman maksimal ${j.nama}`,
                            satuan: '%',
                            berlaku: BARU,
                            nilai: j.persen_pinjaman_maks,
                            min: persen.min,
                            maks: persen.maks,
                            langkah: 10 ** -persen.desimal,
                            simpan: (n) => ubahPersenPinjaman(j.id, n),
                          })
                      : undefined
                  }
                />
              ))}
            </ul>
          </section>
        </div>
      )}

      {modal && (
        <ModalUbah
          item={modal}
          onTutup={() => setModal(null)}
          onSelesai={(teks) => {
            setModal(null);
            setPesan(teks);
            muat();
          }}
        />
      )}
    </div>
  );
}

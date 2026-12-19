import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { Kotak } from './BarisKpi';
import { PilihPeriode } from './PilihPeriode';
import { angka, juta, nominal, persen, rentangBulan, tanggalPendek } from './format';
import { kosongkanSimpanan, useAnalitik, useInfoAnalitik, useKetentuan } from './useAnalitik';
import { usePeriode } from './usePeriode';
import { bacaTarget, simulasiBunga, simulasiTunggakan } from './whatif.js';

/**
 * Halaman What-if Simulator untuk Pemilik. Pemilik bisa melihat gambaran pendapatan bunga bila
 * tarif bunga diganti, atau pinjaman menunggak bila rasio tunggakan diganti, dari data aktual.
 */

const SKENARIO = [
  ['bunga', 'Tarif bunga'],
  ['tunggakan', 'Rasio tunggakan'],
];

const BATAS = { bunga: [0, 10], tunggakan: [0, 20] };

const ASUMSI_DASAR = 'Baseline valid: tidak kosong dan tidak nol, data aktual tidak berubah.';
const ASUMSI = {
  bunga: [
    'Pinjaman beredar dan jumlah gadai dianggap tetap.',
    'Estimasi = pendapatan bunga aktual × bunga target ÷ bunga aktual; Selisih = Estimasi − Aktual.',
    ASUMSI_DASAR,
    'Hasil tidak boleh dibaca sebagai prediksi atau jaminan kenaikan pendapatan.',
  ],
  tunggakan: [
    'Jumlah gadai aktif dan rata-rata pinjaman yang menunggak dianggap tetap.',
    'Estimasi = pinjaman menunggak aktual × rasio target ÷ rasio aktual; Selisih = Estimasi − Aktual.',
    ASUMSI_DASAR,
    'Hasil tidak boleh dibaca sebagai prediksi atau jaminan tunggakan turun.',
  ],
};

const jt = (v) => juta(v, 1);
const bertanda = (n, format) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${format(Math.abs(n))}`;

export function WhatIfPage() {
  useJudul('What-if Simulator', 'Simulasi dari data aktual');
  const infoHasil = useInfoAnalitik();
  const periode = usePeriode(infoHasil.data);
  const { berperiode, snapshot } = periode.api;
  const [skenario, setSkenario] = useState('bunga');
  // Nilai penggeser baru dipakai setelah tombol Jalankan simulasi ditekan.
  const [geser, setGeser] = useState(null);
  const [target, setTarget] = useState(null);
  const [ketik, setKetik] = useState(null); // teks kotak target selama diketik
  const bunga = skenario === 'bunga';

  const pendapatan = useAnalitik('pendapatan-bunga', berperiode, 0, bunga);
  const jenisBarang = useAnalitik('jenis-barang', snapshot, 0, bunga);
  const tunggakan = useAnalitik('tunggakan', berperiode, 0, !bunga);
  const ketentuan = useKetentuan();

  useEffect(() => kosongkanSimpanan, []);

  const pd = pendapatan.data;
  const pinjaman = jenisBarang.data?.total_pinjaman;
  const tarif = ketentuan.data?.bunga_persen;
  const t1 = tunggakan.data?.per_bulan.at(-1);
  const rasioAktual = t1?.gadai_aktif ? (t1.menunggak / t1.gadai_aktif) * 100 : null;
  const nilaiTarget = target ?? (bunga ? tarif : rasioAktual);
  const nilaiGeser = geser ?? nilaiTarget;
  const [min, max] = BATAS[skenario];

  const hasil = bunga
    ? simulasiBunga({ pendapatan: pd?.total, tarif, target: nilaiTarget })
    : simulasiTunggakan({
        gadaiAktif: t1?.gadai_aktif,
        menunggak: t1?.menunggak,
        pinjamanMenunggak: t1?.pinjaman_menunggak,
        target: nilaiTarget,
      });
  const sumber = bunga ? [pendapatan, ketentuan] : [tunggakan];
  const memuat = sumber.some((h) => h.memuat);
  const galat = sumber.some((h) => h.galat);

  const ganti = (kunci) => {
    setSkenario(kunci);
    setGeser(null);
    setTarget(null);
  };
  const reset = () => {
    setGeser(null);
    setTarget(null);
  };

  const dasar = bunga
    ? [
        ['Pendapatan bunga', jt(pd?.total)],
        ['Pinjaman beredar', pinjaman == null ? '-' : nominal(pinjaman)],
        ['Bunga aktual', tarif == null ? '-' : `${persen(tarif)}/bln`],
      ]
    : [
        ['Gadai aktif', angka(t1?.gadai_aktif)],
        ['Gadai menunggak', angka(t1?.menunggak)],
        ['Rasio aktual', persen(rasioAktual)],
      ];
  const waktuAktual = bunga
    ? pd && rentangBulan(pd.periode.dari, pd.periode.sampai)
    : tunggakan.data && tanggalPendek(tunggakan.data.periode.batas);

  const selisihBaik = hasil && (bunga ? hasil.selisih > 0 : hasil.selisih < 0);
  const kpi = [
    {
      judul: bunga ? 'Pendapatan bunga aktual' : 'Pinjaman menunggak aktual',
      nilai: hasil && jt(hasil.aktual),
      keterangan:
        hasil &&
        (bunga
          ? `Bunga ${persen(tarif)} per bulan`
          : `${angka(t1.menunggak)} gadai · ${persen(hasil.rasio)}`),
    },
    {
      judul: (
        <span className="flex items-center justify-between gap-2">
          Estimasi
          <span className="rounded-full bg-[#99FF00] px-2 text-[10px] leading-4 font-bold text-secondary">
            SIMULASI
          </span>
        </span>
      ),
      nilai: hasil && jt(hasil.estimasi),
      keterangan:
        hasil &&
        (bunga
          ? `Pinjaman tetap × bunga ${persen(nilaiTarget)}`
          : `Rasio tunggakan ${persen(nilaiTarget)}`),
      nada: 'sorot',
    },
    {
      judul: 'Selisih',
      nilai: hasil && bertanda(hasil.selisih, jt),
      keterangan:
        hasil &&
        (bunga
          ? `${bertanda((hasil.selisih / hasil.aktual) * 100, persen)} dari aktual`
          : `${bertanda(hasil.menunggakEstimasi - t1.menunggak, angka)} gadai menunggak`),
      nada: hasil?.selisih ? (selisihBaik ? 'baik' : 'jelek') : undefined,
    },
  ];

  const batang =
    hasil &&
    (bunga
      ? [
          ['Pendapatan bunga', hasil.aktual, hasil.estimasi, jt],
          ['Bunga per bulan', tarif, nilaiTarget, persen],
          ['Pinjaman beredar', pinjaman, pinjaman, nominal],
        ]
      : [
          ['Gadai menunggak', t1.menunggak, hasil.menunggakEstimasi, angka],
          ['Rasio tunggakan', hasil.rasio, nilaiTarget, persen],
          ['Pinjaman menunggak', hasil.aktual, hasil.estimasi, jt],
        ]);

  return (
    <div className="kursor-tangan space-y-4">
      <p className="flex items-start gap-2 rounded-xl bg-[#FFF7ED] px-3.5 py-2.5 text-sm">
        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
        Simulasi bukan prediksi — hanya gambaran dari asumsi yang dipilih, data aktual tidak
        berubah.
      </p>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Pengaturan */}
        <section className="flex flex-col gap-4 rounded-2xl bg-white p-4">
          <div>
            <h2 className="text-sm font-semibold">Pengaturan Simulasi</h2>
            <p className="text-xs text-muted-foreground">Pilih skenario & asumsi</p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Skenario</p>
            <div role="tablist" className="flex gap-1 rounded-xl bg-[#E9EDEB] p-1">
              {SKENARIO.map(([kunci, label]) => (
                <button
                  key={kunci}
                  type="button"
                  role="tab"
                  aria-selected={skenario === kunci}
                  onClick={() => ganti(kunci)}
                  className={cn(
                    'min-h-11 flex-1 rounded-lg px-2 text-sm sm:min-h-9',
                    skenario === kunci
                      ? 'bg-secondary font-semibold text-white'
                      : 'font-medium text-muted-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Periode</p>
            <PilihPeriode
              info={infoHasil.data}
              infoGagal={Boolean(infoHasil.galat)}
              onCobaLagiInfo={infoHasil.muatUlang}
              periode={periode}
              penuh
            />
          </div>
          <div className="space-y-2 rounded-[10px] bg-[#F5F7F6] p-3 text-xs">
            <p className="font-medium text-muted-foreground uppercase">
              Aktual · {waktuAktual ?? '-'}
            </p>
            {dasar.map(([label, nilai]) => (
              <p key={label} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{label}</span>
                <span className="text-[13px] font-semibold">{nilai}</span>
              </p>
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="target-simulasi"
                className="text-xs font-medium text-muted-foreground"
              >
                {bunga ? 'Target bunga per bulan' : 'Target rasio tunggakan'}
              </label>
              <span className="flex items-center rounded-lg border border-border px-2.5 py-1 text-[13px] font-semibold tabular-nums focus-within:ring-2 focus-within:ring-ring">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={
                    bunga ? 'Ketik target bunga per bulan' : 'Ketik target rasio tunggakan'
                  }
                  value={ketik ?? angka(nilaiGeser, 1)}
                  disabled={!hasil}
                  onChange={(e) => {
                    const teks = e.target.value;
                    const n = bacaTarget(teks, min, max);
                    // Di luar batas langsung tampil sebagai batasnya.
                    setKetik(
                      n != null && n !== Number(teks.replace(',', '.')) ? angka(n, 1) : teks,
                    );
                    if (n != null) setGeser(n);
                  }}
                  onBlur={() => setKetik(null)}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  className="w-9 bg-transparent text-right outline-none disabled:opacity-60"
                />
                %
              </span>
            </div>
            <input
              id="target-simulasi"
              type="range"
              min={min}
              max={max}
              step={0.1}
              value={nilaiGeser ?? min}
              disabled={!hasil}
              onChange={(e) => setGeser(Number(e.target.value))}
              className="w-full accent-secondary disabled:opacity-60"
            />
            <div className="flex justify-between text-[11px] text-[#98A2B3]" aria-hidden>
              <span>{persen(min, 0)}</span>
              <span>{persen((min + max) / 2, 0)}</span>
              <span>{persen(max, 0)}</span>
            </div>
          </div>
          <div className="mt-auto space-y-2 pt-2">
            <Button
              variant="secondary"
              className="w-full rounded-[10px]"
              disabled={!hasil || geser == null}
              onClick={() => {
                setTarget(geser);
                setGeser(null);
              }}
            >
              Jalankan simulasi
            </Button>
            <Button
              variant="outline"
              className="w-full rounded-[10px] bg-white"
              disabled={target == null && geser == null}
              onClick={reset}
            >
              Reset ke aktual
            </Button>
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {kpi.map((k, i) => (
              <Kotak key={i} {...k} gagal={galat || (!memuat && !hasil)} />
            ))}
          </div>

          {/* Aktual dan simulasi */}
          <section className="flex-1 rounded-2xl bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Aktual vs Simulasi</h2>
                <p className="text-xs text-muted-foreground">Perbandingan per metrik</p>
              </div>
              <div className="flex gap-4 text-xs" aria-hidden>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-4 bg-[#D0D5DD]" /> Aktual
                </span>
                {target != null && (
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-4 bg-secondary" /> Simulasi
                  </span>
                )}
              </div>
            </div>
            {batang ? (
              <>
                <div className="mt-4 grid h-60 grid-cols-3 border-b border-[#E4E7EC]">
                  {batang.map(([label, aktual, simulasi, format]) => {
                    // Batang simulasi baru muncul setelah simulasi dijalankan.
                    const nilai = target == null ? [aktual] : [aktual, simulasi];
                    const maks = Math.max(...nilai.map((v) => v ?? 0));
                    return (
                      <div key={label} className="flex items-end justify-center">
                        {nilai.map((v, i) => (
                          <div
                            key={i}
                            className={cn(
                              'flex h-full w-10 flex-col items-center justify-end xl:w-14',
                              // Kolom simulasi melebar dari nol agar batang aktual bergeser pelan.
                              i &&
                                'ml-2 transition-[width,margin] duration-500 ease-out motion-reduce:transition-none xl:ml-4 starting:ml-0 starting:w-0',
                            )}
                          >
                            <span
                              className={cn(
                                'mb-1 text-center font-heading text-[10px] leading-tight font-bold sm:text-[11px]',
                                i
                                  ? 'text-secondary transition-opacity delay-300 duration-300 motion-reduce:transition-none starting:opacity-0'
                                  : 'text-muted-foreground',
                              )}
                            >
                              <span className="sr-only">
                                {label} {i ? 'simulasi' : 'aktual'}:{' '}
                              </span>
                              {v == null ? '-' : format(v)}
                            </span>
                            <div
                              className={cn(
                                'w-full origin-bottom rounded-t-[3px] transition-[height,scale] duration-500 ease-out motion-reduce:transition-none',
                                i ? 'bg-secondary starting:scale-y-0' : 'bg-[#D0D5DD]',
                              )}
                              style={{ height: `${maks ? (v / maks) * 85 : 0}%` }}
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 grid grid-cols-3 text-center text-[11px] text-muted-foreground">
                  {batang.map(([label]) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
              </>
            ) : (
              <p className="grid h-60 place-items-center text-sm text-muted-foreground">
                {memuat
                  ? 'Memuat data aktual…'
                  : galat
                    ? 'Data aktual gagal dimuat.'
                    : !bunga && t1?.gadai_aktif
                      ? 'Tidak ada gadai menunggak pada periode ini, jadi simulasi tunggakan belum bisa dihitung.'
                      : 'Belum ada data aktual pada periode ini.'}
              </p>
            )}
          </section>

          <section className="rounded-2xl bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Asumsi Simulasi</h2>
              <span className="rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {bunga ? 'Skenario bunga' : 'Skenario tunggakan'}
              </span>
            </div>
            <ul className="mt-3 space-y-2.5 text-[13px]">
              {ASUMSI[skenario].map((a) => (
                <li key={a} className="flex items-start gap-3">
                  <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-[#99FF00]">
                    <Check className="size-3 text-secondary" strokeWidth={3} aria-hidden />
                  </span>
                  {a}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

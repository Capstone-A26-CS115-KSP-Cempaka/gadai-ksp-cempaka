import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { IkonPermata } from '@/features/pengurus/ikon';
import { Lencana } from '@/features/pengurus/pemantauan/Lencana';
import { PilihanBulat } from '@/features/pengurus/PilihanBulat';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { rupiahRingkas } from './format';

const ambil = (url) => api.get(url).then((r) => r.data);

/** "6 merek · Apple Rp12 jt … Axioo Rp2,5 jt" (merek dengan nilai acuan tertinggi & terendah). */
function ringkasMerek(merek) {
  const urut = [...merek].sort((a, b) => b.nilai_acuan - a.nilai_acuan);
  const teks = (m) => `${m.nama} ${rupiahRingkas(m.nilai_acuan).replace('Rp ', 'Rp')}`;
  if (urut.length === 0) return 'Belum ada merek';
  return urut.length === 1
    ? `1 merek, ${teks(urut[0])}`
    : `${urut.length} merek, ${teks(urut[0])} … ${teks(urut.at(-1))}`;
}

function Kunci({ label, nilai, satuan }) {
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs font-semibold text-[#101828]">{label}</p>
      <p className="flex h-11 items-center gap-2 rounded-xl border border-border bg-muted px-3 text-sm">
        <span className="flex-1 text-[#101828]">{nilai}</span>
        <span className="text-xs text-muted-foreground">{satuan}</span>
        <Lock
          className="size-3.5 text-muted-foreground"
          aria-label="Hanya Pengurus yang dapat mengubah"
        />
      </p>
    </div>
  );
}

/**
 * Harga acuan per merek, model & tahun, hanya baca (PRD 2.1 Master Data "Lihat"; IA pemilik
 * Ketentuan). Sumber harga & riwayat tidak ditampilkan (khusus Pengurus).
 */
function HargaAcuan({ katalog }) {
  const [jenisId, setJenisId] = useState('');
  const [merekId, setMerekId] = useState('');
  const [model, setModel] = useState(null);
  const [galat, setGalat] = useState('');
  const jenis = katalog.find((j) => String(j.id) === jenisId);
  const merek = jenis?.merek.find((m) => String(m.id) === merekId);

  useEffect(() => {
    if (!merekId) return undefined;
    let usang = false;
    api.get('/master-data/model', { params: { merek_id: merekId } }).then(
      (r) => !usang && setModel(r.data.data),
      (err) => !usang && setGalat(err.message),
    );
    return () => {
      usang = true;
    };
  }, [merekId]);

  return (
    <section className={kartu} aria-labelledby="judul-harga">
      <h2 id="judul-harga" className="font-heading font-bold text-[#101828]">
        Harga acuan per model & tahun
      </h2>
      <p className="text-xs text-muted-foreground">Hanya baca, diatur oleh Pengurus</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="space-y-1 text-xs font-semibold text-muted-foreground">
          <p>Jenis barang</p>
          <PilihanBulat
            label="Jenis barang"
            penuh
            saringan={false}
            value={jenisId}
            onChange={(v) => {
              setJenisId(v);
              setMerekId('');
              setModel(null);
            }}
            pilihan={[
              { nilai: '', label: 'Pilih jenis' },
              ...katalog.map((j) => ({ nilai: String(j.id), label: j.nama })),
            ]}
          />
        </div>
        <div className="space-y-1 text-xs font-semibold text-muted-foreground">
          <p>Merek</p>
          <PilihanBulat
            label="Merek"
            penuh
            saringan={false}
            disabled={!jenis}
            value={merekId}
            onChange={(v) => {
              setMerekId(v);
              setModel(null);
              setGalat('');
            }}
            pilihan={[
              { nilai: '', label: 'Pilih merek' },
              ...(jenis?.merek ?? []).map((m) => ({ nilai: String(m.id), label: m.nama })),
            ]}
          />
        </div>
      </div>
      {merek && (
        <p className="mt-3 text-sm text-[#101828]">
          Nilai acuan merek {merek.nama}: <b>{formatRupiah(merek.nilai_acuan)}</b>
        </p>
      )}
      {galat && <Alert variant="error">{galat}</Alert>}
      {merekId && !model && !galat && <p className="mt-3 text-sm text-muted-foreground">Memuat…</p>}
      {model?.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Merek ini tidak punya model.</p>
      )}
      {model?.length > 0 && (
        <ul className="mt-3 space-y-2">
          {model.map((m) => (
            <li key={m.id} className="rounded-2xl bg-muted p-3">
              <p className="text-sm font-semibold text-[#101828]">
                {m.nama}
                {m.aktif === false && ' (nonaktif)'}
              </p>
              {m.nilai_acuan?.length ? (
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                  {m.nilai_acuan.map((t) => (
                    <div key={t.id} className="flex justify-between gap-2">
                      <dt className={t.aktif === false ? 'text-muted-foreground line-through' : ''}>
                        {t.tahun}
                      </dt>
                      <dd className="font-medium text-[#101828]">{formatRupiah(t.nilai_acuan)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-xs text-muted-foreground">Belum ada baris tahun.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ketentuan gadai untuk Pemilik, hanya baca (Figma "P11 Ketentuan" 101:4669). */
export function KetentuanPage() {
  useJudul('Ketentuan Gadai', 'Katalog barang & ketentuan yang berlaku');
  const [katalog, setKatalog] = useState(null);
  const [param, setParam] = useState(null);
  const [rekening, setRekening] = useState(null);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    const gagal = (err) => setGalat(err.message);
    ambil('/katalog/jenis-barang').then((d) => setKatalog(d.jenis_barang), gagal);
    ambil('/parameter').then((d) => setParam(d.data), gagal);
    ambil('/rekening-koperasi').then((d) => setRekening(d.data), gagal);
  }, []);

  const p = Object.fromEntries((param?.parameter ?? []).map((x) => [x.kunci, x.nilai]));
  const terakhir = (param?.parameter ?? []).reduce(
    (a, x) => (!a || x.diubah_pada > a.diubah_pada ? x : a),
    null,
  );
  const batas = p.batas_lelang_bulan;
  const ambang = param && [
    ['mendekati_jatuh_tempo', `${p.ambang_jatuh_tempo_hari} hari lagi atau kurang`],
    ['menunggak', batas > 2 ? `1–${batas - 2} jatuh tempo` : '1 jatuh tempo'],
    ['mendekati_lelang', `${batas - 1} jatuh tempo`],
    ['siap_lelang', `${batas} jatuh tempo`],
  ];
  const rekAktif = rekening?.filter((r) => r.aktif).map((r) => r.nama_bank);
  const aturan = [
    ['Tebus', 'Pokok + bunga penuh bulan belum dibayar'],
    ['Denda / biaya admin', 'Tidak ada'],
    ['Nilai acuan', 'Per merek, model & tahun'],
    ['Rekening tujuan', rekAktif ? `${rekAktif.join(', ') || '-'} (aktif)` : '…'],
  ];

  return (
    <div className="space-y-4">
      <p className="flex gap-2 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Katalog, harga acuan per model & tahun, aturan gadai, dan rekening tujuan diatur oleh
          Pengurus, setiap perubahan tercatat
          {terakhir &&
            `, terakhir ${formatTanggal(terakhir.diubah_pada)} oleh ${terakhir.diubah_oleh}`}
          .
        </span>
      </p>
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)] lg:items-start">
        <section className={kartu} aria-labelledby="judul-katalog">
          <h2 id="judul-katalog" className="font-heading font-bold text-[#101828]">
            Katalog barang
          </h2>
          {katalog && (
            <p className="text-xs text-muted-foreground">
              {katalog.length} jenis, {katalog.reduce((n, j) => n + j.merek.length, 0)} merek,
              persentase pinjaman per jenis
            </p>
          )}
          {!katalog && !galat && <p className="mt-3 text-sm text-muted-foreground">Memuat…</p>}
          <ul className="mt-3 space-y-2">
            {katalog?.map((j) => (
              <li key={j.id} className="flex items-center gap-3 rounded-2xl bg-muted p-2 pr-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16a34a]">
                  <IkonPermata className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[#101828]">{j.nama}</span>
                  <span className="block truncate text-xs max-sm:line-clamp-2 max-sm:whitespace-normal text-muted-foreground">
                    {j.satuan !== 'unit' && `per ${j.satuan}, `}
                    {ringkasMerek(j.merek)}
                  </span>
                </span>
                <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-[#99ff00]">
                  {j.persen_pinjaman_maks}%
                </span>
                <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              </li>
            ))}
          </ul>
        </section>

        <section className={kartu} aria-labelledby="judul-parameter">
          <h2 id="judul-parameter" className="mb-3 font-heading font-bold text-[#101828]">
            Parameter gadai
          </h2>
          {!param && !galat && <p className="text-sm text-muted-foreground">Memuat…</p>}
          {param && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Kunci label="Bunga per bulan" nilai={p.bunga_persen} satuan="%" />
                <Kunci label="Masa gadai" nilai={p.masa_gadai_bulan} satuan="bulan" />
                <Kunci label="Batas kedatangan" nilai={p.batas_kedatangan_hari} satuan="hari" />
                <Kunci
                  label="Pinjaman minimal"
                  nilai={Math.round(p.faktor_pinjaman_min * 100)}
                  satuan="% maks."
                />
              </div>
              <h3 className="mt-5 border-t border-border pt-4 text-sm font-semibold text-[#101828]">
                Ambang peringatan
              </h3>
              <dl className="mt-3 space-y-2.5">
                {ambang.map(([penanda, teks]) => (
                  <div key={penanda} className="flex items-center justify-between gap-3">
                    <dt>
                      <Lencana penanda={penanda} />
                    </dt>
                    <dd className="text-right text-sm font-medium text-[#101828]">{teks}</dd>
                  </div>
                ))}
              </dl>
              <dl className="mt-4 space-y-2.5 border-t border-border pt-4 text-sm">
                {aturan.map(([label, nilai]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium text-[#101828]">{nilai}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
      </div>
      {katalog && <HargaAcuan katalog={katalog} />}
    </div>
  );
}

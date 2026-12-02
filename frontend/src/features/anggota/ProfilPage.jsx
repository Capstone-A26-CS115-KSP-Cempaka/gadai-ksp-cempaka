import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  FileText,
  Gem,
  Inbox,
  Info,
  Lock,
  LogOut,
  MessageSquareText,
} from 'lucide-react';
import { ambilProfil, ubahKataSandi } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ModalKeluar } from './ModalKeluar';
import { useJudul } from './useJudul';

/**
 * Halaman Profil anggota (Figma A14): data diri, ubah kata sandi, panduan, dan keluar.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Data diri hanya dibaca; perubahan dilakukan di kantor dengan KTP asli.
 */

const PANDUAN = [
  {
    to: '/anggota/ajukan',
    ikon: Inbox,
    judul: 'Cara mengajukan gadai',
    sub: 'Dari isi data barang sampai datang ke kantor',
  },
  {
    to: '/anggota/gadai',
    ikon: Gem,
    judul: 'Membaca Gadai Saya',
    sub: 'Jadwal bunga, status, dan biaya tebus',
  },
  {
    to: '/anggota/gadai',
    ikon: FileText,
    judul: 'Kuitansi & surat gadai',
    sub: 'Mengunduh bukti pembayaran',
  },
  {
    to: '/anggota/asisten',
    ikon: MessageSquareText,
    judul: 'Bertanya ke asisten',
    sub: 'Topik yang bisa dijawab asisten',
  },
];

// "3201********0118" → "3201 •••• •••• 0118"
const tampilNik = (nik) => nik?.replace(/\*/g, '•').replace(/(.{4})(?=.)/g, '$1 ') ?? '-';
const bulanTahun = (tgl) =>
  tgl
    ? new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(tgl))
    : '-';

function Baris({ label, nilai, className }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 text-right font-semibold break-words ${className ?? ''}`}>{nilai}</dd>
    </div>
  );
}

export function FormKataSandi() {
  const [isi, setIsi] = useState({ kata_sandi_lama: '', kata_sandi_baru: '' });
  const [galat, setGalat] = useState({});
  const [pesan, setPesan] = useState(null);
  const [proses, setProses] = useState(false);

  const ganti = (e) => {
    setIsi({ ...isi, [e.target.name]: e.target.value });
    setGalat({ ...galat, [e.target.name]: undefined, umum: undefined });
    setPesan(null);
  };

  const kirim = async (e) => {
    e.preventDefault();
    const g = {};
    if (!isi.kata_sandi_lama) g.kata_sandi_lama = 'Kata sandi lama wajib diisi.';
    if (isi.kata_sandi_baru.length < 8 || isi.kata_sandi_baru.length > 72)
      g.kata_sandi_baru = 'Kata sandi baru minimal 8 karakter, maksimal 72.';
    setGalat(g);
    if (Object.keys(g).length) return;
    setProses(true);
    try {
      const { message } = await ubahKataSandi(isi);
      setIsi({ kata_sandi_lama: '', kata_sandi_baru: '' });
      setPesan(message);
    } catch (err) {
      const perKolom = Object.fromEntries(err.details.map((d) => [d.field, d.message]));
      setGalat(Object.keys(perKolom).length ? perKolom : { umum: err.message });
    } finally {
      setProses(false);
    }
  };

  const kolom = (name, label, placeholder, autoComplete) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type="password"
        ikon={Lock}
        value={isi[name]}
        onChange={ganti}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={72}
        invalid={!!galat[name]}
        aria-describedby={galat[name] ? `${name}-galat` : undefined}
      />
      {galat[name] && (
        <p id={`${name}-galat`} className="text-sm text-destructive">
          {galat[name]}
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={kirim} noValidate className="flex flex-1 flex-col gap-4">
      {kolom('kata_sandi_lama', 'Kata sandi lama', '', 'current-password')}
      {kolom('kata_sandi_baru', 'Kata sandi baru', 'Minimal 8 karakter', 'new-password')}
      {galat.umum && <Alert variant="error">{galat.umum}</Alert>}
      {pesan && <Alert variant="success">{pesan}</Alert>}
      <Button type="submit" variant="secondary" loading={proses} className="mt-auto rounded-full">
        Simpan Kata Sandi
      </Button>
    </form>
  );
}

export function ProfilPage() {
  useJudul('Profil', 'Akun dan keamanan');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);
  const [keluar, setKeluar] = useState(false);

  useEffect(() => {
    ambilProfil().then(setProfil, (err) => setGalat(err.message));
  }, []);

  const a = profil?.anggota;
  const nama = a?.nama_sesuai_ktp ?? profil?.username ?? '';
  const inisial = nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <section className="rounded-2xl bg-background p-5" aria-labelledby="judul-data-diri">
          <h2 id="judul-data-diri" className="sr-only">
            Data diri
          </h2>
          {galat && <Alert variant="error">{galat}</Alert>}
          {!profil && !galat && <p className="text-sm text-muted-foreground">Memuat profil…</p>}
          {profil && (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-success/10 font-heading text-lg font-bold text-success">
                  {inisial}
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-lg font-bold break-words">{nama}</p>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden /> Akun Aktif
                  </span>
                </div>
              </div>
              <dl className="mt-4">
                <Baris
                  label="Kode anggota"
                  nilai={a?.kode_anggota ?? '-'}
                  className="text-success"
                />
                <Baris label="Nama sesuai KTP" nilai={a?.nama_sesuai_ktp ?? '-'} />
                <Baris label="NIK" nilai={tampilNik(a?.nik_tersamar)} />
                <Baris label="Alamat" nilai={a?.alamat ?? '-'} />
                <Baris label="Nomor HP" nilai={a?.nomor_telepon ?? '-'} />
                <Baris
                  label="Anggota sejak"
                  nilai={bulanTahun(a?.diverifikasi_pada ?? a?.dibuat_pada)}
                />
                <Baris label="Nama pengguna" nilai={profil.username} />
              </dl>
              <p className="mt-3 flex gap-2 rounded-xl bg-blue-50 p-3 text-xs text-foreground">
                <Info className="size-4 shrink-0 text-blue-600" aria-hidden />
                Perubahan data diri dilakukan di kantor koperasi dengan membawa KTP asli.
              </p>
            </>
          )}
        </section>

        <section
          className="flex flex-1 flex-col rounded-2xl bg-background p-5"
          aria-labelledby="judul-sandi"
        >
          <h2 id="judul-sandi" className="mb-4 font-heading font-bold">
            Ubah kata sandi
          </h2>
          <FormKataSandi />
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section className="flex-1 rounded-2xl bg-background p-5" aria-labelledby="judul-panduan">
          <h2 id="judul-panduan" className="mb-4 font-heading font-bold">
            Panduan penggunaan
          </h2>
          <ul className="space-y-2">
            {PANDUAN.map(({ to, ikon: Ikon, judul, sub }) => (
              <li key={judul}>
                <Link
                  to={to}
                  className="flex min-h-14 items-center gap-3 rounded-xl bg-muted p-3 hover:bg-muted/70"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background">
                    <Ikon className="size-4 text-success" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{judul}</span>
                    <span className="block text-xs text-muted-foreground">{sub}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-background p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10">
            <LogOut className="size-5 text-destructive" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Keluar dari portal</p>
            <p className="text-xs text-muted-foreground">Keluar dari akun di perangkat ini</p>
          </div>
          <Button variant="destructive" className="rounded-full" onClick={() => setKeluar(true)}>
            Keluar
          </Button>
        </section>
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}

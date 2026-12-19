import { forwardRef, useEffect, useState } from 'react';
import { Clock, Delete, Lock } from 'lucide-react';
import { lihatNik } from '@/api/auth';
import { cn } from '@/lib/utils';
import { kelasAbu, kelasUtama } from './Alur';

/**
 * PIN 6 digit untuk membuka NIK lengkap di Profil (Figma SA-03b, SA-61..61c, MSA-61..61c).
 * Penanggung jawab: Hafizh.
 */

const PANJANG_PIN = 6;
const TEKS_LUPA_PIN = 'Lupa PIN? Atur ulang di kantor koperasi dengan membawa KTP asli.';
/** Hanya angka, berhenti di 6 digit. */
export const rapikanPin = (v = '') => v.replace(/\D/g, '').slice(0, PANJANG_PIN);

/**
 * 6 kotak PIN. Satu input asli (transparan) menutupi kotak, jadi papan angka HP,
 * tempel, dan pembaca layar tetap jalan; kotak hanya tampilan.
 * @param {{ nilai: string, invalid?: boolean } & React.InputHTMLAttributes} props
 */
export const IsianPin = forwardRef(function IsianPin(
  { nilai = '', invalid, className, ...props },
  ref,
) {
  return (
    <div className={cn('relative w-fit', className)}>
      <input
        ref={ref}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={PANJANG_PIN}
        aria-invalid={invalid || undefined}
        className="peer absolute inset-0 z-10 w-full cursor-text text-transparent caret-transparent opacity-0"
        {...props}
      />
      <div className="flex gap-2 sm:gap-3" aria-hidden>
        {Array.from({ length: PANJANG_PIN }, (_, i) => (
          <span
            key={i}
            className={cn(
              'flex size-11 items-center justify-center rounded-xl border-2 border-border bg-background sm:size-12',
              invalid
                ? 'border-destructive bg-destructive/10'
                : i === Math.min(nilai.length, PANJANG_PIN - 1) &&
                    'peer-focus-visible:border-[#0b5d2a] peer-focus:border-[#0b5d2a]',
            )}
          >
            {i < nilai.length && (
              <span
                className={cn(
                  'size-2.5 rounded-full',
                  invalid ? 'bg-destructive' : 'bg-foreground',
                )}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
});

/** Papan angka di HP (Figma MSA-61): titik di atas, tombol 0–9 dan hapus. */
function PapanAngka({ nilai, onChange, invalid }) {
  // Setelah PIN salah, tombol berikutnya memulai PIN baru.
  const awal = invalid ? '' : nilai;
  const tekan = (d) => onChange(rapikanPin(awal + d));
  const tombol =
    'flex h-12 items-center justify-center rounded-xl bg-muted font-heading text-xl font-semibold active:bg-border';
  return (
    <div className="sm:hidden">
      <div className="flex justify-center gap-3" aria-hidden>
        {Array.from({ length: PANJANG_PIN }, (_, i) => (
          <span
            key={i}
            className={cn(
              'size-3.5 rounded-full border-2',
              invalid
                ? 'border-destructive bg-destructive'
                : i < nilai.length
                  ? 'border-[#0b3d22] bg-[#0b3d22]'
                  : 'border-border',
            )}
          />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => tekan(d)} className={tombol}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => tekan('0')} className={tombol}>
          0
        </button>
        <button
          type="button"
          onClick={() => onChange(awal.slice(0, -1))}
          aria-label="Hapus satu angka"
          className="flex h-12 items-center justify-center rounded-xl active:bg-muted"
        >
          <Delete className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Sisa waktu kunci "mm:ss", diperbarui tiap detik. */
function useHitungMundur(sampai) {
  const [kini, setKini] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setKini(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const detik = Math.max(0, Math.ceil((new Date(sampai).getTime() - kini) / 1000));
  return `${String(Math.floor(detik / 60)).padStart(2, '0')}:${String(detik % 60).padStart(2, '0')}`;
}

function Dikunci({ sampai, onTutup }) {
  const sisa = useHitungMundur(sampai);
  return (
    <>
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Lock className="size-6" aria-hidden />
      </span>
      <h2 id="judul-pin" className="mt-3 font-heading text-lg font-bold">
        PIN dikunci sementara
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        PIN salah 3 kali berturut-turut. Demi keamanan, coba lagi setelah waktu habis.
      </p>
      <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-xl bg-muted px-4 py-2 text-sm font-semibold">
        <Clock className="size-4" aria-hidden /> Coba lagi dalam {sisa}
      </p>
      <button type="button" autoFocus onClick={onTutup} className={cn(kelasUtama, 'mt-5 w-full')}>
        Mengerti
      </button>
      <p className="mt-4 text-xs text-muted-foreground">{TEKS_LUPA_PIN}</p>
    </>
  );
}

/**
 * Jendela Masukkan PIN. Layar lebar: modal tengah dengan 6 kotak (SA-61).
 * HP: lembar bawah dengan papan angka, terkirim otomatis di digit ke-6 (MSA-61).
 * @param {{ onBerhasil: (nik: string) => void, onTutup: () => void }} props
 */
export function ModalPin({ onBerhasil, onTutup }) {
  const [pin, setPin] = useState('');
  const [salah, setSalah] = useState(null);
  const [kunci, setKunci] = useState(null);
  const [lupa, setLupa] = useState(false);
  const [proses, setProses] = useState(false);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onTutup]);

  const kirim = async (nilai = pin) => {
    if (nilai.length !== PANJANG_PIN || proses) return;
    setProses(true);
    try {
      const { nik } = await lihatNik(nilai);
      onBerhasil(nik);
    } catch (err) {
      if (err.code === 'PIN_DIKUNCI') setKunci(err.details[0]?.terkunci_sampai);
      else setSalah(err.details[0]?.message ?? err.message);
    } finally {
      setProses(false);
    }
  };
  const ganti = (v) => {
    setSalah(null);
    setPin(v);
    // HP: kirim otomatis setelah digit ke-6 dari papan angka.
    if (v.length === PANJANG_PIN) kirim(v);
  };
  const ulangi = () => {
    setSalah(null);
    setPin('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4"
      onClick={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-pin"
        className="w-full rounded-t-3xl bg-background px-5 pt-3 pb-6 text-center sm:max-w-110 sm:rounded-3xl sm:p-7"
      >
        <span
          className="mx-auto mb-4 block h-1 w-10 rounded-full bg-border sm:hidden"
          aria-hidden
        />
        {kunci ? (
          <Dikunci sampai={kunci} onTutup={onTutup} />
        ) : (
          <>
            <span
              className={cn(
                'mx-auto flex size-14 items-center justify-center rounded-full',
                salah ? 'bg-destructive/10 text-destructive' : 'bg-[#e7f6ec] text-[#0b5d2a]',
              )}
            >
              <Lock className="size-6" aria-hidden />
            </span>
            <h2 id="judul-pin" className="mt-3 font-heading text-lg font-bold">
              Masukkan PIN
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ketik 6 digit PIN Anda untuk melihat NIK lengkap.
            </p>
            <form
              className="mt-5"
              onSubmit={(e) => {
                e.preventDefault();
                kirim();
              }}
            >
              <IsianPin
                nilai={pin}
                invalid={!!salah}
                autoFocus
                aria-label="PIN 6 digit"
                value={pin}
                onChange={(e) => {
                  setSalah(null);
                  setPin(rapikanPin(e.target.value));
                }}
                className="mx-auto max-sm:hidden"
              />
              <PapanAngka nilai={pin} onChange={ganti} invalid={!!salah} />
              {salah && (
                <p
                  role="alert"
                  className="mx-auto mt-4 w-fit rounded-full bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive"
                >
                  {salah}
                </p>
              )}
              <button
                type="button"
                onClick={() => setLupa((v) => !v)}
                aria-expanded={lupa}
                className="mt-3 min-h-11 text-xs font-semibold text-[#0b5d2a]"
              >
                Lupa PIN?
              </button>
              {lupa && (
                <p className="text-xs text-muted-foreground">
                  Atur ulang PIN di kantor koperasi dengan membawa KTP asli.
                </p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3 max-sm:hidden">
                <button type="button" onClick={onTutup} className={kelasAbu}>
                  Batal
                </button>
                {salah ? (
                  <button type="button" onClick={ulangi} className={kelasUtama}>
                    Coba lagi
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={pin.length !== PANJANG_PIN || proses}
                    className={kelasUtama}
                  >
                    {proses ? 'Memeriksa…' : 'Lihat NIK'}
                  </button>
                )}
              </div>
              {salah && (
                <button
                  type="button"
                  onClick={ulangi}
                  className={cn(kelasAbu, 'mt-3 w-full sm:hidden')}
                >
                  Coba lagi
                </button>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { cn } from '@/lib/utils';
import { tandaiOnboarding as tandai } from './sesiOnboarding';
import { bacaPilihan, buatPemutar } from './suaraSplash';

const LIME = 'bg-[#99ff00]';
/** Kata di bawah bar, dipilih menurut persen muat. */
const KATA = [
  [100, 'Siap melayani'],
  [74, 'Transparan'],
  [37, 'Akurat'],
  [0, 'Cepat'],
];
const HURUF = [...'Cempaka'];
/**
 * Waktu (ms) mulai tiap tahap, mengikuti urutan frame Figma:
 * 1 muat (OB02–OB05), 2 bar melebar (OB06), 3 tutup penuh (OB07), 4 wordmark (OB08–OB09),
 * 5 melebur ke logo (OB10), 6 logo (OB11), 7 buka landing (OB12), 8 selesai.
 */
const JADWAL = [400, 4300, 5000, 5800, 7400, 8200, 9100, 10200];
/** Persen muat melompat bertahap seperti frame OB02–OB05 (0, 37, 74, 100), tiap lompatan digit berputar. */
const MUAT = [
  [1300, 37],
  [2400, 74],
  [3500, 100],
];
/** Efek suara per tahap (lihat suaraSplash.js); logo muncul 500 ms setelah tahap 5 dimulai. */
const SUARA_TAHAP = { 2: ['melebar'], 3: ['tutup'], 4: ['huruf'], 5: ['logo', 500], 7: ['buka'] };
/** Navbar masuk dari 60px di bawah posisinya (translate-y-15 di Navbar). */
const TURUN_NAV = 60;

function Angka({ nilai }) {
  return (
    <span className="inline-block h-[1em] overflow-hidden">
      <span
        className="flex flex-col transition-transform duration-800 ease-[cubic-bezier(0.65,0,0.35,1)]"
        style={{ transform: `translateY(-${nilai * 10}%)` }}
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <span key={d} className="h-[1em]">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Layar pembuka landing page (Figma "Section Onboarding"), bisa dilewati. */
export function Onboarding({ ticker, onBuka, onSelesai }) {
  const [tahap, setTahap] = useState(0);
  const [persen, setPersen] = useState(0);
  const [terbang, setTerbang] = useState(null);
  const tanda = useRef(null);
  const pemutar = useRef(null);
  // 'nyala' | 'mati' (dimatikan pengunjung) | 'terblokir' (browser menunggu interaksi) | null (memeriksa)
  const [suara, setSuara] = useState(null);

  useEffect(() => {
    const akar = document.documentElement;
    akar.style.overflow = 'hidden';
    window.scrollTo(0, 0);

    const p = buatPemutar();
    pemutar.current = p;
    // resume() asinkron: periksa sebentar kemudian apakah browser mengizinkan suara.
    const cek = setTimeout(
      () => setSuara(p.aktif() ? 'nyala' : bacaPilihan() === 'mati' ? 'mati' : 'terblokir'),
      150,
    );
    const suaraTunda = [];

    const waktu = JADWAL.map((ms, i) =>
      setTimeout(() => {
        const t = i + 1;
        setTahap(t);
        const [efek, tunda = 0] = SUARA_TAHAP[t] ?? [];
        if (efek) suaraTunda.push(setTimeout(() => p.mainkan(efek), tunda));
        if (t === 7) {
          // Logo terbang ke logo navbar (diukur saat navbar masih di posisi tersembunyi).
          const m = tanda.current?.getBoundingClientRect();
          // Ada dua logo (navbar HP dan laptop); pakai yang tampil.
          const n = [...document.querySelectorAll('[data-logo-navbar]')]
            .map((el) => el.getBoundingClientRect())
            .find((r) => r.width);
          if (m && n) {
            const dx = n.left + n.width / 2 - (m.left + m.width / 2);
            const dy = n.top - TURUN_NAV + n.height / 2 - (m.top + m.height / 2);
            setTerbang(`translate(${dx}px, ${dy}px) scale(${n.width / m.width})`);
          }
          onBuka(true);
        }
        if (t === 8) {
          tandai();
          onSelesai(false);
        }
      }, ms),
    );

    const muat = MUAT.map(([ms, nilai], i) =>
      setTimeout(() => {
        setPersen(nilai);
        p.mainkan('muat', i);
      }, ms),
    );

    return () => {
      [cek, ...waktu, ...muat, ...suaraTunda].forEach(clearTimeout);
      p.tutup();
      akar.style.overflow = '';
    };
  }, [onBuka, onSelesai]);

  const ubahSuara = async () => {
    const p = pemutar.current;
    if (suara === 'nyala') {
      p.matikan();
      setSuara('mati');
    } else {
      setSuara((await p.nyalakan()) ? 'nyala' : 'terblokir');
    }
  };

  const lewati = () => {
    tandai();
    onBuka(true);
    onSelesai(false);
  };

  const digit = String(persen).padStart(3, '0');
  const kata = KATA.find(([batas]) => persen >= batas)[1];
  const hud = tahap === 1;
  const tickerTampil = tahap === 1 || tahap === 5 || tahap === 6;
  const muncul = (ya) => (ya ? 'translate-y-0 opacity-100' : 'translate-y-2.5 opacity-0');

  const ukuranTanda =
    tahap >= 7 && terbang
      ? { transform: terbang, opacity: 0 }
      : tahap === 6 || tahap === 7
        ? { transform: 'scale(1)', opacity: 1 }
        : tahap === 5
          ? { transform: 'scale(0.667)', opacity: 1 }
          : { transform: 'scale(0.25)', opacity: 0 };

  return (
    <div className={cn('fixed inset-0 z-70 overflow-hidden', tahap >= 7 && 'pointer-events-none')}>
      <div aria-hidden className="absolute inset-0">
        {/* Atmosfer: hijau gelap + cahaya hijau yang bergeser dari bawah ke tengah. */}
        <div
          className={cn(
            'absolute inset-0 bg-[#0f2a1d] transition-opacity duration-1000',
            tahap >= 7 && 'opacity-0',
          )}
        >
          <div
            className={cn(
              'absolute top-1/2 left-1/2 size-[max(110vmin,900px)] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(9,140,58,0.85),rgba(9,140,58,0.25)_40%,transparent_68%)] transition-[translate,opacity] duration-1400 ease-out',
              tahap === 0 && 'opacity-40',
              tahap >= 5 ? '-translate-y-1/2' : 'translate-y-[5%]',
            )}
          />
          <div
            style={{ top: '-30%', right: '-10%' }}
            className="absolute size-[70vmin] animate-melayang rounded-full bg-[radial-gradient(circle,rgba(110,190,20,0.4),transparent_65%)]"
          />
        </div>

        {/* HUD: merek, keterangan, ticker. */}
        <div
          className={cn(
            'absolute top-6 left-4 flex items-center gap-2.5 transition duration-700 sm:top-8 sm:left-10',
            muncul(hud),
          )}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-white p-1">
            <img src={logo} alt="" className="size-full object-contain" />
          </span>
          <span className="font-heading text-lg font-bold text-white">KSP Cempaka</span>
        </div>
        <p
          className={cn(
            'absolute top-10 right-10 hidden text-xs text-white/60 transition duration-700 md:block',
            muncul(hud),
          )}
        >
          Platform Gadai Koperasi
        </p>
        <p
          className={cn(
            'absolute right-10 bottom-10 hidden max-w-75 text-right text-sm text-white/60 transition duration-700 lg:block',
            muncul(hud),
          )}
        >
          Menyiapkan pencatatan dan pemantauan transaksi gadai
        </p>
        <ul
          className={cn(
            'absolute bottom-10 left-1/2 hidden -translate-x-1/2 gap-12 text-xs whitespace-nowrap text-white/60 transition-opacity duration-700 md:flex',
            tickerTampil ? 'opacity-100' : 'opacity-0',
          )}
        >
          {ticker.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>

        {/* Bar muat + kata. */}
        <div
          className={cn(
            'absolute top-1/2 left-1/2 w-33 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-500',
            tahap >= 2 && 'opacity-0',
          )}
        >
          <div className="h-4 overflow-hidden rounded-full bg-white/15">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-800 ease-[cubic-bezier(0.65,0,0.35,1)]',
                LIME,
              )}
              style={{ width: `${persen}%` }}
            />
          </div>
          <p
            className={cn(
              'absolute top-full left-1/2 mt-4 -translate-x-1/2 text-sm font-semibold whitespace-nowrap text-white/70 transition duration-700',
              hud ? 'opacity-100' : 'opacity-0',
            )}
          >
            <span key={kata} className="block animate-naik">
              {kata}
            </span>
          </p>
        </div>

        {/* Angka besar 000–100 yang berputar per digit. */}
        <p className="absolute bottom-0 left-4 overflow-hidden font-heading text-[clamp(96px,14vw,200px)] leading-none font-semibold text-white tabular-nums sm:left-8">
          <span
            className={cn(
              'flex transition-transform duration-700 ease-in',
              tahap >= 2 && 'translate-y-full',
            )}
          >
            {[...digit].map((d, i) => (
              <Angka key={i} nilai={Number(d)} />
            ))}
          </span>
        </p>

        {/* Bar lime melebar ke samping, lalu menutup layar, lalu memudar. */}
        <div
          className={cn(
            'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 transition-[width,height,border-radius,opacity] duration-700 ease-[cubic-bezier(0.7,0,0.3,1)]',
            LIME,
            tahap < 2 && 'h-4 w-33 rounded-full opacity-0',
            tahap === 2 && 'h-4 w-screen',
            (tahap === 3 || tahap === 4) && 'h-dvh w-screen',
            tahap >= 5 && 'h-dvh w-screen opacity-0 duration-1000',
          )}
        />

        {/* Wordmark "Cempaka": huruf naik bergantian, lalu keluar ke atas. */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center text-secondary">
          <p
            className={cn(
              'mb-3 text-xs transition duration-700 sm:text-sm',
              tahap === 4 ? 'opacity-100' : 'opacity-0',
            )}
          >
            Koperasi Simpan Pinjam
          </p>
          <p className="flex justify-center font-heading text-[clamp(52px,6vw,84px)] leading-[1.15] font-bold">
            {HURUF.map((h, i) => (
              <span key={i} className="overflow-hidden">
                <span
                  style={{ transitionDelay: `${i * 70}ms` }}
                  className={cn(
                    'block transition-transform duration-700 ease-[cubic-bezier(0.65,0,0.35,1)]',
                    tahap < 4 && 'translate-y-full',
                    tahap >= 5 && '-translate-y-full',
                  )}
                >
                  {h}
                </span>
              </span>
            ))}
          </p>
        </div>

        {/* Logo yang membesar lalu terbang ke navbar. */}
        <img
          ref={tanda}
          src={logo}
          alt=""
          style={{
            ...ukuranTanda,
            transition:
              tahap >= 7
                ? 'transform 1000ms cubic-bezier(0.7,0,0.3,1), opacity 300ms ease 800ms'
                : tahap === 5
                  ? // muncul setelah huruf wordmark mulai keluar, supaya tidak bertumpuk
                    'transform 800ms cubic-bezier(0.34,1.56,0.64,1) 500ms, opacity 500ms ease 500ms'
                  : 'transform 800ms cubic-bezier(0.34,1.56,0.64,1), opacity 500ms ease',
          }}
          className="absolute top-1/2 left-1/2 -mt-12 -ml-12 size-24 object-contain brightness-0 invert"
        />
      </div>

      {tahap < 7 && (
        <div className="absolute top-5 right-4 flex items-center gap-2 sm:top-auto sm:right-10 sm:bottom-24 lg:bottom-28">
          {suara && (
            <button
              type="button"
              onClick={ubahSuara}
              aria-pressed={suara === 'nyala'}
              aria-label={suara === 'nyala' ? 'Matikan suara' : 'Nyalakan suara'}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-secondary/80 text-xs font-semibold text-white/80 transition hover:text-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                suara === 'nyala' ? 'w-11 justify-center' : 'px-4',
              )}
            >
              {suara === 'nyala' ? (
                <Volume2 className="size-4" aria-hidden />
              ) : (
                <>
                  <VolumeX className="size-4" aria-hidden /> Nyalakan suara
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={lewati}
            className="min-h-11 rounded-full border border-white/15 bg-secondary/80 px-5 text-xs font-semibold text-white/80 transition hover:text-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            Lewati
          </button>
        </div>
      )}
    </div>
  );
}

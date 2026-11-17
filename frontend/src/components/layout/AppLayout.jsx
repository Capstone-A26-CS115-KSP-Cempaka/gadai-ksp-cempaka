import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Kerangka halaman untuk semua peran: navbar atas + drawer di ponsel
 * (sesuai keputusan desain: bukan bottom tab bar, karena ini web responsif).
 * `menu` = [{ to: '/pengurus/pengajuan', label: 'Pengajuan' }, ...]
 * Tambahkan item menu HANYA bila halamannya sudah berfungsi (NFR-13: tanpa "segera hadir").
 */
export function AppLayout({ judulPeran, menu = [] }) {
  const { logout } = useAuth();
  const [terbuka, setTerbuka] = useState(false);

  const linkClass = ({ isActive }) =>
    cn(
      'flex min-h-11 items-center rounded-md px-3 text-sm font-medium',
      isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
    );

  return (
    <div className="min-h-dvh bg-muted">
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <button
            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted md:hidden"
            onClick={() => setTerbuka(true)}
            aria-label="Buka menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="font-heading text-lg font-bold">
            KSP Cempaka <span className="font-normal text-muted-foreground">· {judulPeran}</span>
          </div>
          <nav className="ml-6 hidden gap-1 md:flex">
            {menu.map((m) => (
              <NavLink key={m.to} to={m.to} end className={linkClass}>
                {m.label}
              </NavLink>
            ))}
          </nav>
          <Button variant="ghost" className="ml-auto" onClick={logout}>
            <LogOut className="size-4" /> <span className="hidden sm:inline">Keluar</span>
          </Button>
        </div>
      </header>

      {terbuka && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setTerbuka(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-background p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-heading font-bold">{judulPeran}</span>
              <button
                className="inline-flex size-11 items-center justify-center rounded-md hover:bg-muted"
                onClick={() => setTerbuka(false)}
                aria-label="Tutup menu"
              >
                <X className="size-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {menu.map((m) => (
                <NavLink
                  key={m.to}
                  to={m.to}
                  end
                  className={linkClass}
                  onClick={() => setTerbuka(false)}
                >
                  {m.label}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * Kolom isian gaya shadcn/ui.
 * Prop opsional: `ikon` = komponen ikon lucide di kiri, `akhir` = elemen di kanan
 * (mis. tanda centang), sesuai pola kolom di Figma.
 */
export const Input = forwardRef(function Input(
  { className, invalid, ikon: Ikon, akhir, ...props },
  ref,
) {
  const input = (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'flex min-h-11 w-full rounded-md border border-border bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        invalid && 'border-destructive focus-visible:ring-destructive',
        Ikon && 'pl-10',
        akhir && 'pr-10',
        className,
      )}
      {...props}
    />
  );
  if (!Ikon && !akhir) return input;
  return (
    <div className="relative">
      {Ikon && (
        <Ikon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      )}
      {input}
      {akhir && <span className="absolute top-1/2 right-3 -translate-y-1/2">{akhir}</span>}
    </div>
  );
});

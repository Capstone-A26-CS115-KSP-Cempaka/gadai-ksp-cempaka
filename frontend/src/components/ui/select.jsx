import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Dropdown bawaan browser dengan gaya yang sama seperti `Input` (tinggi 44 px, sudut 12 px).
 * Isi pilihan lewat `children` (<option>).
 */
export const Select = forwardRef(function Select({ className, invalid, ...props }, ref) {
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          'flex min-h-11 w-full appearance-none rounded-md border border-border bg-background pr-10 pl-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
          invalid && 'border-destructive focus-visible:ring-destructive',
          className,
        )}
        {...props}
      />
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
});

import { cn } from '@/lib/utils';

const styles = {
  error: 'border-destructive/30 bg-destructive/10 text-destructive',
  success: 'border-success/30 bg-success/10 text-success',
  info: 'border-border bg-muted text-foreground',
};

// Pesan berhasil / gagal yang mudah dipahami (NFR-01).
export function Alert({ variant = 'info', className, ...props }) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('rounded-md border px-4 py-3 text-sm', styles[variant], className)}
      {...props}
    />
  );
}

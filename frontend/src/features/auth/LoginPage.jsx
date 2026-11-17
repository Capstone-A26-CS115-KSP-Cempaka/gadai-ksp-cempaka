import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { useAuth } from './AuthContext';
import { berandaPeran } from '@/routes/paths';

export function LoginPage() {
  const { sesi, login } = useAuth();
  const navigate = useNavigate();
  const [galat, setGalat] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { username: '', password: '' } });

  if (sesi) return <Navigate to={berandaPeran(sesi.peran)} replace />;

  const onSubmit = async (nilai) => {
    setGalat(null);
    try {
      const data = await login(nilai);
      navigate(berandaPeran(data.peran), { replace: true });
    } catch (err) {
      setGalat(err.message);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted px-4 py-10">
      <Card className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">Masuk</h1>
        <p className="mt-1 text-sm text-muted-foreground">KSP Cempaka Charta Sejahtera</p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {galat && <Alert variant="error">{galat}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              autoComplete="username"
              invalid={!!errors.username}
              {...register('username', { required: 'Username wajib diisi.' })}
            />
            {errors.username && (
              <p className="text-sm text-destructive">{errors.username.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              invalid={!!errors.password}
              {...register('password', { required: 'Password wajib diisi.' })}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" loading={isSubmitting}>
            {isSubmitting ? 'Memproses…' : 'Masuk'}
          </Button>
        </form>
      </Card>
    </main>
  );
}

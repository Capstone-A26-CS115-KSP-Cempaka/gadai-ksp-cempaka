// Service berisi logika. Di modul lain, di sinilah Prisma dipanggil.
export async function checkHealth() {
  return {
    status: 'ok',
    service: 'gadai-backend',
    waktu: new Date().toISOString(),
  };
}

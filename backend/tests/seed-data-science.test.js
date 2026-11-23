/**
 * Tes skrip seed data science: pembaca CSV, konversi nilai, dan kontrak kolom dengan CSV dari notebook.
 * Tanpa basis data; pemuatan penuh diuji manual ke basis data uji (lihat README).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  KOLOM,
  bacaCsv,
  benar,
  besar,
  bulat,
  desimal,
  infoDatabase,
  literal,
  sqlInsert,
  tanggal,
  teks,
  waktu,
} from '../prisma/seed-data-science.js';

const DIR_CSV = path.resolve(import.meta.dirname, '../../dashboard/data/processed');

describe('konversi nilai CSV', () => {
  it('sel kosong menjadi null', () => {
    for (const ubah of [teks, bulat, besar, desimal, waktu, tanggal]) expect(ubah('')).toBeNull();
  });

  it('angka, nominal besar, desimal, dan benar/salah', () => {
    expect(bulat('2021')).toBe(2021);
    expect(besar('17557320000')).toBe(17_557_320_000n);
    expect(desimal('4.8')).toBe('4.8');
    expect([benar('true'), benar('false')]).toEqual([true, false]);
  });

  it('waktu WIB disimpan sebagai UTC', () => {
    expect(waktu('2021-11-01T09:02:00+07:00').toISOString()).toBe('2021-11-01T02:02:00.000Z');
  });

  it('waktu tanpa offset zona atau tidak valid → galat', () => {
    expect(() => waktu('2021-11-01T09:02:00')).toThrow(/offset/);
    expect(() => waktu('bukan-waktu+07:00')).toThrow(/tidak valid/);
  });

  it('tanggal tanpa jam untuk kolom @db.Date', () => {
    expect(tanggal('2023-09-01').toISOString()).toBe('2023-09-01T00:00:00.000Z');
    expect(() => tanggal('01/09/2023')).toThrow(/tidak valid/);
  });
});

describe('literal SQL untuk INSERT', () => {
  it('teks di-escape dan ditulis Unicode', () => {
    expect(literal("Ds. Sumber'an")).toBe("N'Ds. Sumber''an'");
    expect(literal("x'); DROP TABLE Anggota; --")).toBe("N'x''); DROP TABLE Anggota; --'");
  });

  it('null, angka, nominal besar, dan benar/salah', () => {
    expect([literal(null), literal(undefined)]).toEqual(['NULL', 'NULL']);
    expect([literal(2021), literal(17_557_320_000n), literal('4.8')]).toEqual([
      '2021',
      '17557320000',
      "N'4.8'",
    ]);
    expect([literal(true), literal(false)]).toEqual(['1', '0']);
    expect(() => literal(Number.NaN)).toThrow(/tidak valid/);
  });

  it('waktu ditulis UTC dalam format ISO tanpa zona', () => {
    expect(literal(waktu('2021-11-01T09:02:00+07:00'))).toBe("'2021-11-01 02:02:00.000'");
    expect(literal(tanggal('2023-09-01'))).toBe("'2023-09-01 00:00:00.000'");
  });

  it('satu INSERT multi-baris dengan urutan kolom tetap', () => {
    const sql = sqlInsert('Pengguna', [
      { username: 'rina', peran: 'pengurus' },
      { username: "o'neil", peran: 'pengurus' },
    ]);
    expect(sql).toBe(
      "INSERT INTO [dbo].[Pengguna] ([username], [peran]) VALUES (N'rina', N'pengurus'), (N'o''neil', N'pengurus');",
    );
  });
});

describe('bantuan', () => {
  it('info basis data tanpa kata sandi', () => {
    const info = infoDatabase(
      'sqlserver://localhost:14330;database=gadai;user=sa;password=Rahasia1!',
    );
    expect(info).toBe('localhost:14330 / gadai');
    expect(info).not.toMatch(/Rahasia/);
  });
});

describe('bacaCsv', () => {
  const tulis = (isi) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-ds-'));
    fs.writeFileSync(path.join(dir, 'Pengguna.csv'), isi);
    return dir;
  };

  it('membaca teks berkoma di dalam tanda kutip', () => {
    const baris = bacaCsv(tulis('username,peran\n"rina, ganda",pengurus\n'), 'Pengguna');
    expect(baris).toEqual([{ username: 'rina, ganda', peran: 'pengurus' }]);
  });

  it('kolom tidak sesuai kontrak → galat', () => {
    expect(() => bacaCsv(tulis('username,role\nrina,pengurus\n'), 'Pengguna')).toThrow(/kontrak/);
  });

  it('file tidak ada → galat jelas', () => {
    expect(() => bacaCsv(os.tmpdir(), 'TidakAda')).toThrow(/tidak ditemukan/);
  });
});

// Kontrak dengan notebook: berjalan bila CSV seeder sudah ada di dashboard/data/processed.
describe.skipIf(!fs.existsSync(path.join(DIR_CSV, 'Anggota.csv')))(
  'CSV seeder dari notebook',
  () => {
    it.each(Object.keys(KOLOM))('%s.csv sesuai kontrak kolom', (nama) => {
      expect(bacaCsv(DIR_CSV, nama).length).toBeGreaterThan(0);
    });

    it('semua waktu dan tanggal bisa dibaca', () => {
      const transaksi = bacaCsv(DIR_CSV, 'TransaksiGadai');
      for (const r of transaksi) {
        expect(waktu(r.tanggal_gadai)).toBeInstanceOf(Date);
        expect(tanggal(r.jatuh_tempo)).toBeInstanceOf(Date);
      }
    });
  },
);

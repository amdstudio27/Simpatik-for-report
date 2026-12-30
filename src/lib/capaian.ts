export const BATAS_CAPAIAN = 151;

export const PREDIKAT = [
  { nama: 'SANGAT BAIK', min: 90, rentang: 'Nilai 90–100', bg: '#e6f6ea', garis: '#c9ead3', warna: '#15803d' },
  { nama: 'BAIK', min: 85, rentang: 'Nilai 85–89', bg: '#e8effd', garis: '#d0ddf9', warna: '#1d4ed8' },
  { nama: 'CUKUP', min: 80, rentang: 'Nilai 80–84', bg: '#fdf5e0', garis: '#f6e7b8', warna: '#b45309' },
  { nama: 'KURANG', min: 0, rentang: 'Nilai di bawah 80', bg: '#fdecec', garis: '#f7d4d4', warna: '#b91c1c' },
];

export const predikat = (nilai: number) => (PREDIKAT.find(p => nilai >= p.min) || PREDIKAT[3]).nama.toLowerCase();

// Kata pertama berupa nama atau singkatan tetap berhuruf kapital.
const NAMA = /^(al[-\s]|allah\b|pancasila\b|indonesia\b|makassar\b|lontara\b|[A-Z]{2,})/;
const NAMA_BEBAS = /^(al-|allah\b|pancasila\b|indonesia\b|makassar\b|lontara\b)/i;

export function kalimatCapaian(teks: string, level: string) {
  let isi = teks.trim()
    .replace(/^memiliki kemampuan( yang (sangat baik|baik|cukup|kurang))?( dalam)?\s*/i, '')
    .replace(/^(peserta didik|siswa)( mampu)?\s+/i, '')
    .replace(/^dalam\s+/i, '')
    .replace(/[\s,;.]+$/, '');
  if (!isi) return '';
  if (!NAMA.test(isi) && !NAMA_BEBAS.test(isi)) isi = isi.charAt(0).toLowerCase() + isi.slice(1);
  return 'Memiliki kemampuan yang ' + level + ' dalam ' + isi + '.';
}

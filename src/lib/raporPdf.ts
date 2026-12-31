import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from './supabase';

async function all(table: string, filter: (q: any) => any, order = 'id'): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filter(supabase.from(table).select('*')).order(order).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}

export async function muatSemester(yid: number, tahun: string, semester: string) {
  const byId = (q: any) => q.eq('tahun_ajaran_id', yid).eq('semester', semester);
  const [siswa, riwayat, nilai, capaian, ekskul, namaEkskul, prestasi, catatan, atur] = await Promise.all([
    all('siswa', q => q),
    all('riwayat_kelas_siswa', q => q.eq('tahun_ajaran_id', yid)),
    all('simpatik_nilai_rapor', q => q.eq('tahun_ajaran', tahun).in('semester', [semester, semester === 'Ganjil' ? '1' : '2'])),
    all('capaian_siswa', byId),
    all('penilaian_ekstrakurikuler', byId),
    all('ekstrakurikuler', q => q),
    all('prestasi_siswa', byId),
    all('catatan_wali_kelas', byId),
    all('simpatik_pengaturan_rapor', q => q.eq('tahun_pelajaran', tahun).eq('semester', semester)),
  ]);
  const kelas = new Map<any, number>(riwayat.map(r => [r.siswa_id, r.kelas_id]));
  const murid = siswa.filter(s => kelas.has(s.id)).map(s => ({ ...s, kelas: kelas.get(s.id)! + 6 })).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
  if (!murid.length || !nilai.length) throw new Error('Data semester ini kosong atau tidak dapat dibaca.');
  return { tahun, semester, murid, nilai, capaian, ekskul, namaEkskul, prestasi, catatan, atur };
}

export type DataSemester = Awaited<ReturnType<typeof muatSemester>>;

export function buatRapor(d: DataSemester, kelas: number) {
  const doc = new jsPDF();
  const table = (head: string[], body: any[][], y: number) => {
    autoTable(doc, { startY: y, head: [head], body, theme: 'grid', styles: { fontSize: 8, cellPadding: 1.5 }, headStyles: { fillColor: [7, 107, 58] } });
    return (doc as any).lastAutoTable.finalY + 4;
  };
  const atur = d.atur.find(a => String(a.kelas) === String(kelas)) || {};
  d.murid.filter(s => s.kelas === kelas).forEach((s, i) => {
    if (i) doc.addPage();
    const mine = (rows: any[]) => rows.filter(r => r.siswa_id === s.id);
    doc.setFontSize(13).text('LAPORAN HASIL BELAJAR', 105, 14, { align: 'center' });
    doc.setFontSize(9);
    doc.text(`Nama: ${s.nama}\nNIS / NISN: ${s.nis || '-'} / ${s.nisn || '-'}\nSekolah: SMP Islam Al-Wasi'`, 14, 22);
    doc.text(`Kelas: ${kelas}\nSemester: ${d.semester}\nTahun Pelajaran: ${d.tahun}`, 140, 22);
    const eks = (m: string) => ['pramuka', 'osis', 'tahfiz quran'].includes(m.replace(/'/g, '').toLowerCase());
    let y = table(['No', 'Mata Pelajaran', 'Nilai', 'Capaian Kompetensi'], mine(d.nilai).filter(n => !eks(n.mapel)).map((n, x) => [x + 1, n.mapel, n.nilai, mine(d.capaian).find(c => c.mapel === n.mapel)?.teks || '']), 36);
    y = table(['Ekstrakurikuler', 'Predikat', 'Keterangan'], mine(d.ekskul).map(e => [d.namaEkskul.find(n => n.id === e.ekstrakurikuler_id)?.nama || '', e.predikat, e.keterangan]), y);
    y = table(['Jenis Prestasi', 'Keterangan'], mine(d.prestasi).map(p => [p.jenis, p.keterangan]), y);
    const c = mine(d.catatan)[0] || {};
    y = table(['Sakit', 'Izin', 'Tanpa Keterangan'], [[c.sakit ?? 0, c.izin ?? 0, c.alpa ?? 0]], y);
    y = table(['Catatan Wali Kelas'], [[c.catatan || '-']], y);
    if (y > 255) { doc.addPage(); y = 20; }
    doc.text(`Orang Tua/Wali\n\n\n\n....................`, 14, y + 6);
    doc.text(`Kepala Sekolah\n\n\n\n${atur.kepala_sekolah || '....................'}`, 80, y + 6);
    doc.text(`${atur.tanggal || ''}\nWali Kelas\n\n\n${atur.wali_kelas || '....................'}`, 145, y + 6);
  });
  return doc;
}

export const namaFile = (d: DataSemester, kelas: number, awalan = 'Rapor') => `${awalan}_Kelas_${kelas}_${d.semester}_${d.tahun.replace('/', '-')}.pdf`;

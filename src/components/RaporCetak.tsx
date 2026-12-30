import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { jsPDF, GState } from 'jspdf';
import autoTable, { type UserOptions } from 'jspdf-autotable';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';
import { kalimatCapaian, predikat } from '../lib/capaian';
import { simulasiAktif } from '../lib/simulasi';
import PdfPreview from './PdfPreview';

export type RaporSiswa = {
  id: number; nama: string | null;
  own: { mapel: string; nilai: string | number | null }[];
  note?: { catatan: string | null; sakit: number; izin: number; alpa: number };
};
type Info = { ids: Map<number, string>; capaian: Map<number, string>; kepala: string; logo: string };

const MAPEL = ['Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila dan Kewarganegaraan', 'Bahasa Indonesia', 'Matematika', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Bahasa Inggris', 'Seni Budaya', 'Pendidikan Jasmani, Olahraga dan Kesehatan', 'Prakarya', 'TIK', 'Bahasa Daerah', "Baca Tulis Al-Qur'an", 'Bahasa Arab', 'Dirasah Islamiyah', 'Tahsin', 'Bacaan Sholat, Doa dan Zikir', 'Tahfiz'];
// Wali kelas diambil dari contoh rapor; kelas lain belum diketahui.
const WALI: Record<number, string> = { 7: 'Meidina Sri Hanum, S.Pd., Gr' };
const LOGO = 'https://raw.githubusercontent.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-/main/public/logo-alwasi.png';

// Logo bersifat hiasan: bila gagal diambil, rapor tetap dibuat tanpa watermark.
async function ambilLogo() {
  try {
    const blob = await (await fetch(LOGO)).blob();
    return await new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => resolve(''); r.readAsDataURL(blob); });
  } catch { return ''; }
}

function buatPdf(students: RaporSiswa[], tingkat: number, refs: Refs, info: Info) {
  const doc = new jsPDF({ unit: 'mm', format: [216, 330] });
  const teks = (isi: string, x: number, y: number, tebal = false, size = 9, align: 'left' | 'center' = 'left') => {
    doc.setFont('helvetica', tebal ? 'bold' : 'normal').setFontSize(size).text(isi, x, y, { align });
  };
  const tabel = (opsi: UserOptions) => {
    autoTable(doc, {
      theme: 'grid', margin: { left: 8, right: 8, top: 18, bottom: 8 }, rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 8, textColor: 0, lineColor: 0, lineWidth: 0.2, fillColor: false, valign: 'middle', cellPadding: 1.3 },
      headStyles: { fillColor: [221, 221, 221], halign: 'center', fontStyle: 'bold' },
      ...opsi,
    });
    return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  const halaman = (s: RaporSiswa) => {
    if (info.logo) {
      doc.setGState(new GState({ opacity: 0.1 }));
      doc.addImage(info.logo, 'PNG', 58, 105, 100, 100, 'logo');
      doc.setGState(new GState({ opacity: 1 }));
    }
    if (simulasiAktif) teks('SIMULASI', 185, 10, true, 14);
    const kiri = [['Nama', s.nama || ''], ['NIS / NISN', info.ids.get(s.id) || ''], ['Nama Sekolah', "SMP Islam Al-Wasi'"], ['Alamat', 'Jl. Kuri Lompo, Nisombalia, Kec. Marusu, Kabupaten Maros']];
    const kanan = [['Kelas', String(tingkat)], ['Fase', 'D'], ['Semester', refs.semester], ['Tahun Pelajaran', refs.tahun]];
    kiri.forEach(([label, isi], i) => { teks(label, 8, 18 + i * 4.5); teks(': ' + isi, 36, 18 + i * 4.5, i === 0 || i === 2); });
    kanan.forEach(([label, isi], i) => { teks(label, 148, 18 + i * 4.5); teks(': ' + isi, 178, 18 + i * 4.5); });
    doc.setLineWidth(0.3).line(8, 34, 208, 34);
  };

  students.forEach((s, urutan) => {
    if (urutan) doc.addPage();
    halaman(s);
    teks('LAPORAN HASIL BELAJAR SEMESTER ' + refs.semester, 108, 42, true, 11, 'center');
    tabel({
      startY: 47,
      head: [['No', 'Mata Pelajaran', 'Nilai Akhir', 'Capaian Kompetensi']],
      body: MAPEL.map((name, i) => {
        const raw = s.own.find(o => o.mapel === name)?.nilai;
        const mapel = refs.mapel.find(m => m.nama === name) || refs.mapel[i];
        // Nilai belum masuk: kolom capaian ikut dikosongkan.
        const capaian = raw == null ? '' : kalimatCapaian((mapel && info.capaian.get(mapel.id)) || '', predikat(Number(raw)));
        return [String(i + 1), name === 'TIK' ? 'Teknologi Informasi dan Komunikasi' : name, raw == null ? '' : String(raw), capaian];
      }),
      columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 62 }, 2: { cellWidth: 15, halign: 'center' }, 3: { halign: 'center' } },
      bodyStyles: { minCellHeight: 10 },
    });

    doc.addPage();
    halaman(s);
    const kosong = (kolom: number) => [1, 2, 3].map(n => [String(n), ...Array<string>(kolom).fill('')]);
    teks('Ekstra Kurikuler', 8, 42, true);
    let y = tabel({ startY: 44, head: [['No', 'Kegiatan Ekstra Kurikuler', 'Predikat', 'Keterangan']], body: kosong(3), columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 18 } } });
    teks('Prestasi', 8, y + 9, true);
    y = tabel({ startY: y + 11, head: [['No', 'Jenis Prestasi', 'Keterangan']], body: kosong(2), columnStyles: { 0: { cellWidth: 10 } } });
    teks('KETIDAKHADIRAN', 8, y + 9, true);
    const hari = (n?: number) => (n ?? '') + ' hari';
    y = tabel({ startY: y + 11, tableWidth: 100, body: [['Sakit', hari(s.note?.sakit)], ['Izin', hari(s.note?.izin)], ['Tanpa Keterangan', hari(s.note?.alpa)]] });
    teks('CATATAN WALI KELAS', 8, y + 9, true);
    y = tabel({ startY: y + 11, body: [[s.note?.catatan || '']], styles: { fontSize: 9, textColor: 0, lineColor: 0, lineWidth: 0.2, fillColor: false, minCellHeight: 20 } });
    y += 22;
    const tanggal = refs.semester === 'Ganjil' && refs.tahun.includes('2026/2027') ? '18 Desember 2026' : '______________';
    teks('Mengetahui:', 18, y); teks('Orang Tua/Wali,', 18, y + 4); teks('______________', 18, y + 28);
    teks('Wali Kelas,', 83, y + 4); teks(WALI[tingkat] || '______________', 83, y + 28, true);
    teks('Maros, ' + tanggal, 146, y); teks('Kepala Sekolah,', 146, y + 4); teks(info.kepala, 146, y + 28, true);
  });
  return doc;
}

export default function RaporCetak({ students, tingkat, refs, onDone }: { students: RaporSiswa[]; tingkat: number; refs: Refs; onDone: () => void }) {
  const [hasil, setHasil] = useState<{ data: Uint8Array; doc: jsPDF } | null>(null);
  const nama = (students.length === 1 ? 'Rapor ' + (students[0].nama || '') : 'Rapor Kelas ' + tingkat) + (simulasiAktif ? ' (SIMULASI)' : '') + '.pdf';

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const kelasIds = refs.kelas.filter(k => Number(k.tingkat) === tingkat).map(k => k.id);
        const [st, cap, sch, logo] = await Promise.all([
          supabase.from('siswa').select('id,nis,nisn').in('kelas_id', kelasIds),
          supabase.from('capaian_kompetensi').select('mapel_id,teks').in('kelas_id', kelasIds).eq('tahun_ajaran_id', refs.tahunId as number).eq('semester', refs.semester),
          supabase.from('pengaturan_sekolah').select('kepala_sekolah').limit(1).maybeSingle(),
          ambilLogo(),
        ]);
        const failure = st.error || cap.error || sch.error;
        if (failure) throw failure;
        const doc = buatPdf(students, tingkat, refs, {
          ids: new Map((st.data || []).map(s => [Number(s.id), [s.nis, s.nisn].filter(Boolean).join(' / ')])),
          capaian: new Map((cap.data || []).map(c => [Number(c.mapel_id), String(c.teks || '')])),
          kepala: String((sch.data as { kepala_sekolah?: string } | null)?.kepala_sekolah || ''),
          logo,
        });
        if (alive) setHasil({ doc, data: new Uint8Array(doc.output('arraybuffer')) });
      } catch (e) {
        window.alert(errText(e, 'PDF rapor gagal dibuat.'));
        if (alive) onDone();
      }
    })();
    return () => { alive = false; };
  }, []);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Pratinjau PDF rapor" style={{ position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', flexDirection: 'column', background: '#475569' }}>
      <div style={{ display: 'flex', gap: 8, padding: 10, paddingTop: 22, background: '#1e293b' }}>
        <button type="button" className="btn-outline" style={{ background: '#fff' }} onClick={onDone}>Tutup</button>
        <button type="button" className="btn-primary" style={{ flex: 1 }} disabled={!hasil} onClick={() => hasil?.doc.save(nama)}>Unduh PDF</button>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
        {hasil ? <PdfPreview data={hasil.data} /> : <p style={{ color: '#fff', textAlign: 'center' }}>Menyiapkan PDF…</p>}
      </div>
    </div>,
    document.body,
  );
}

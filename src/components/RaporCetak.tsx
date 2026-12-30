import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';

export type RaporSiswa = {
  id: number; nama: string | null;
  own: { mapel: string; nilai: string | number | null }[];
  note?: { catatan: string | null; sakit: number; izin: number; alpa: number };
};
type Info = { ids: Map<number, string>; capaian: Map<number, string>; kepala: string };

const MAPEL = ['Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila dan Kewarganegaraan', 'Bahasa Indonesia', 'Matematika', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Bahasa Inggris', 'Seni Budaya', 'Pendidikan Jasmani, Olahraga dan Kesehatan', 'Prakarya', 'TIK', 'Bahasa Daerah', "Baca Tulis Al-Qur'an", 'Bahasa Arab', 'Dirasah Islamiyah', 'Tahsin', 'Bacaan Sholat, Doa dan Zikir', 'Tahfiz'];
// Wali kelas diambil dari contoh rapor; kelas lain belum diketahui.
const WALI: Record<number, string> = { 7: 'Meidina Sri Hanum, S.Pd., Gr' };
const LOGO = 'https://raw.githubusercontent.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-/main/public/logo-alwasi.png';
const CSS = `
.rr-root{display:none}
@media print{
@page{size:216mm 330mm;margin:0}
html,body{margin:0!important;padding:0!important;background:#fff!important}
body>*:not(.rr-root){display:none!important}
.rr-root{display:block!important;color:#000;font:9pt Arial,Helvetica,sans-serif}
.rr-root *{visibility:visible!important}
.rr-page{position:relative;box-sizing:border-box;width:216mm;min-height:329mm;padding:18mm 8mm 8mm;break-after:page}
.rr-mark{position:absolute;left:58mm;top:105mm;width:100mm;opacity:.1}
.rr-page table{position:relative;width:100%;border-collapse:collapse}
.rr-page th,.rr-page td{border:1px solid #000;padding:1mm 1.5mm;vertical-align:middle}
.rr-page th{background:#ddd;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rr-page tr{break-inside:avoid}
.rr-id{display:grid;grid-template-columns:28mm 1fr 32mm 30mm;gap:1mm;border-bottom:1px solid #000;padding-bottom:1mm}
.rr-page h2{text-align:center;font-size:11pt;margin:5mm 0}
.rr-page h3{font-size:9pt;margin:7mm 0 1mm}
.rr-sign{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6mm;margin-top:20mm}
.rr-sign div{display:flex;flex-direction:column}
.rr-sign b{margin-top:20mm}
}`;

export default function RaporCetak({ students, tingkat, refs, onDone }: { students: RaporSiswa[]; tingkat: number; refs: Refs; onDone: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const kelasIds = refs.kelas.filter(k => Number(k.tingkat) === tingkat).map(k => k.id);
        const [st, cap, sch] = await Promise.all([
          supabase.from('siswa').select('id,nis,nisn').in('kelas_id', kelasIds),
          supabase.from('capaian_kompetensi').select('mapel_id,teks').in('kelas_id', kelasIds).eq('tahun_ajaran_id', refs.tahunId as number).eq('semester', refs.semester),
          supabase.from('pengaturan_sekolah').select('kepala_sekolah').limit(1).maybeSingle(),
        ]);
        const failure = st.error || cap.error || sch.error;
        if (failure) throw failure;
        if (alive) setInfo({
          ids: new Map((st.data || []).map(s => [Number(s.id), [s.nis, s.nisn].filter(Boolean).join(' / ')])),
          capaian: new Map((cap.data || []).map(c => [Number(c.mapel_id), String(c.teks || '')])),
          kepala: String(sch.data?.kepala_sekolah || ''),
        });
      } catch (e) {
        window.alert(errText(e, 'Data rapor gagal dimuat.'));
        if (alive) onDone();
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!info) return;
    window.addEventListener('afterprint', onDone);
    const timer = window.setTimeout(() => window.print(), 600);
    return () => { window.clearTimeout(timer); window.removeEventListener('afterprint', onDone); };
  }, [info]);

  if (!info) return <p className="muted">Menyiapkan rapor…</p>;

  const capaian = (name: string, index: number, nilai: number | null) => {
    // Nilai belum masuk: kolom capaian ikut dikosongkan.
    if (nilai === null) return '';
    const mapel = refs.mapel.find(m => m.nama === name) || refs.mapel[index];
    const text = (mapel && info.capaian.get(mapel.id) || '').trim();
    if (!text) return text;
    const level = nilai >= 90 ? 'sangat baik' : nilai >= 85 ? 'baik' : nilai >= 80 ? 'cukup' : 'kurang';
    const lead = 'Memiliki kemampuan yang ' + level;
    if (/^memiliki kemampuan/i.test(text)) return text.replace(/^memiliki kemampuan( yang (sangat baik|baik|cukup|kurang))?/i, lead);
    return lead + (/^dalam\b/i.test(text) ? ' ' : ' dalam ') + text;
  };
  const blankRows = (cols: number) => [1, 2, 3].map(n => (
    <tr key={n} style={{ height: '7mm' }}><td>{n}</td>{Array.from({ length: cols }, (_, i) => <td key={i} />)}</tr>
  ));

  return createPortal(
    <div className="rr-root">
      <style>{CSS}</style>
      {students.map(s => {
        const identity = (
          <div className="rr-id">
            <span>Nama</span><b>: {s.nama}</b><span>Kelas</span><span>: {tingkat}</span>
            <span>NIS / NISN</span><span>: {info.ids.get(s.id)}</span><span>Fase</span><span>: D</span>
            <span>Nama Sekolah</span><b>: SMP Islam Al-Wasi’</b><span>Semester</span><span>: {refs.semester}</span>
            <span>Alamat</span><span>: Jl. Kuri Lompo, Nisombalia, Kec. Marusu, Kabupaten Maros</span><span>Tahun Pelajaran</span><span>: {refs.tahun}</span>
          </div>
        );
        return (
          <div key={s.id}>
            <section className="rr-page">
              <img className="rr-mark" src={LOGO} alt="" />
              {identity}
              <h2>LAPORAN HASIL BELAJAR SEMESTER {refs.semester}</h2>
              <table>
                <thead><tr><th style={{ width: '10mm' }}>No</th><th style={{ width: '64mm' }}>Mata Pelajaran</th><th style={{ width: '15mm' }}>Nilai Akhir</th><th>Capaian Kompetensi</th></tr></thead>
                <tbody>
                  {MAPEL.map((name, i) => {
                    const raw = s.own.find(o => o.mapel === name)?.nilai;
                    return (
                      <tr key={name} style={{ height: '10mm' }}>
                        <td style={{ textAlign: 'center' }}>{i + 1}</td>
                        <td>{name === 'TIK' ? 'Teknologi Informasi dan Komunikasi' : name}</td>
                        <td style={{ textAlign: 'center' }}>{raw}</td>
                        <td style={{ textAlign: 'center', fontSize: '8pt' }}>{capaian(name, i, raw == null ? null : Number(raw))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
            <section className="rr-page">
              <img className="rr-mark" src={LOGO} alt="" />
              {identity}
              <h3>Ekstra Kurikuler</h3>
              <table><thead><tr><th>No</th><th>Kegiatan Ekstra Kurikuler</th><th>Predikat</th><th>Keterangan</th></tr></thead><tbody>{blankRows(3)}</tbody></table>
              <h3>Prestasi</h3>
              <table><thead><tr><th>No</th><th>Jenis Prestasi</th><th>Keterangan</th></tr></thead><tbody>{blankRows(2)}</tbody></table>
              <h3>KETIDAKHADIRAN</h3>
              <table style={{ width: '50%' }}><tbody>
                <tr><td>Sakit</td><td>{s.note?.sakit} hari</td></tr>
                <tr><td>Izin</td><td>{s.note?.izin} hari</td></tr>
                <tr><td>Tanpa Keterangan</td><td>{s.note?.alpa} hari</td></tr>
              </tbody></table>
              <h3>CATATAN WALI KELAS</h3>
              <table><tbody><tr style={{ height: '20mm' }}><td style={{ verticalAlign: 'top' }}>{s.note?.catatan}</td></tr></tbody></table>
              <div className="rr-sign">
                <div><span>Mengetahui:</span><span>Orang Tua/Wali,</span><b>______________</b></div>
                <div><span>&nbsp;</span><span>Wali Kelas,</span><b>{WALI[tingkat] || '______________'}</b></div>
                <div><span>Maros, {refs.semester === 'Ganjil' && refs.tahun.includes('2026/2027') ? '18 Desember 2026' : '______________'}</span><span>Kepala Sekolah,</span><b>{info.kepala}</b></div>
              </div>
            </section>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

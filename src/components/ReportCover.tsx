import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, FileDown, LoaderCircle, Maximize2, Printer, RefreshCw, Search, Users, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import '../report-cover.css';

type ClassRow = { id: number; nama: string; tingkat: number };
type StudentRow = {
  id: number; nama: string | null; nis: string | null; nisn: string | null; kelas_id: number | null; status: string;
  tempat_lahir: string | null; tanggal_lahir: string | null; jenis_kelamin: string | null; agama: string | null;
  alamat: string | null; no_hp: string | null; nama_ayah: string | null; nama_ibu: string | null;
  pekerjaan_ayah: string | null; pekerjaan_ibu: string | null; nama_wali: string | null; no_hp_wali: string | null;
  asal_sekolah: string | null; tahun_masuk: number | null; anak_ke: number | null; status_dalam_keluarga: string | null;
  alamat_orang_tua: string | null; pekerjaan_wali: string | null; alamat_wali: string | null; tanggal_diterima: string | null;
  kelas: { nama: string; tingkat: number } | null;
};
type SchoolRow = {
  nama_sekolah: string | null; npsn: string | null; alamat: string | null; kecamatan: string | null;
  kabupaten: string | null; provinsi: string | null; telepon: string | null; email: string | null;
  website: string | null; kepala_sekolah: string | null; nip_kepala_sekolah: string | null;
};

const TUT_WURI_LOGO = 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/eb/Logo-Tut-Wuri-Handayani-PNG-Warna.png/500px-Logo-Tut-Wuri-Handayani-PNG-Warna.png';
const NSS = '202190109003';
const SCHOOL_LOGO = 'https://raw.githubusercontent.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-/main/public/logo-alwasi.png';
const STUDENT_DETAIL_SELECT = 'id,nama,nis,nisn,kelas_id,status,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,alamat,no_hp,nama_ayah,nama_ibu,pekerjaan_ayah,pekerjaan_ibu,nama_wali,no_hp_wali,asal_sekolah,tahun_masuk,anak_ke,status_dalam_keluarga,alamat_orang_tua,pekerjaan_wali,alamat_wali,tanggal_diterima,kelas(nama,tingkat)';
// Siswa tidak aktif: datanya tetap di Supabase, hanya disembunyikan dari sampul rapor.
const INACTIVE_STUDENT_IDS = new Set([
  71, // Afika
  121, // Muh. Irgy Regino
  125, // Muh. Nisar
]);

function value(input: string | number | null | undefined) {
  return input === null || input === undefined ? '' : String(input).trim();
}
function display(input: string | number | null | undefined) { const text = value(input); return text || '-'; }
function numberWordsId(input: number): string {
  if (!Number.isInteger(input) || input < 0 || input > 999) return '';
  const words = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
  if (input < 10) return words[input];
  if (input === 10) return 'sepuluh';
  if (input === 11) return 'sebelas';
  if (input < 20) return words[input - 10] + ' belas';
  if (input < 100) return words[Math.floor(input / 10)] + ' puluh' + (input % 10 ? ' ' + numberWordsId(input % 10) : '');
  if (input === 100) return 'seratus';
  if (input < 200) return 'seratus' + (input % 100 ? ' ' + numberWordsId(input % 100) : '');
  return words[Math.floor(input / 100)] + ' ratus' + (input % 100 ? ' ' + numberWordsId(input % 100) : '');
}
function childOrderLabel(input: number | null) {
  if (input === null) return '-';
  const words = numberWordsId(input);
  return words ? input + ' (' + words + ')' : String(input);
}
function studentAddress(input: string | null | undefined) {
  const address = value(input);
  if (!address) return '-';
  return address
    .replace(/,?\s*\bRT\s*\.?\s*\d{1,3}\s*\/\s*RW\s*\.?\s*\d{1,3}\b/gi, '')
    .replace(/,?\s*\b(?:RT|RW)\s*\.?\s*\d{1,3}\b/gi, '')
    .replace(/,?\s*\b(?:kode\s*pos|pos(?:tal)?)\s*:?\s*\d{5}\b/gi, '')
    .replace(/,?\s*\b\d{5}\b(?=\s*(?:,|$))/g, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/^,\s*|,\s*$/g, '')
    .trim() || '-';
}
function dateId(input: string | null) {
  if (!input) return '';
  const date = new Date(input + 'T00:00:00');
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
function websiteLabel(input: string | null | undefined) {
  return value(input).replace(/^https?:\/\//i, '').replace(/\/$/, '');
}
const SCHOOL_ADDRESS = 'Jl. Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kabupaten Maros';
function schoolAddress() {
  return 'Jl. Kuri Lompo, Desa Nisombalia, Kec. Marusu, Kabupaten Maros, Sulawesi Selatan';
}
function normalizeMotherOccupation(input: string | null | undefined) {
  const occupation = value(input);
  if (!occupation) return '-';
  const normalized = occupation.toLocaleLowerCase('id-ID')
    .replace(/[._-]+/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
  if (/^(?:irt|ibu rumah tangga|rumah tangga|pengurus rumah tangga|mengurus rumah tangga|mengurus rumah tangga sendiri)$/.test(normalized)) {
    return 'Ibu Rumah Tangga';
  }
  return occupation;
}
function CoverPages({ student, school }: { student: StudentRow; school: SchoolRow | null }) {
  const schoolName = value(school?.nama_sekolah) || 'SMP Islam Al-Wasi’';
  const npsn = value(school?.npsn) || '40300223';
  const address = schoolAddress();
  const phone = value(school?.telepon);
  const email = value(school?.email);
  const headmaster = value(school?.kepala_sekolah);
  const acceptedDate = dateId(student.tanggal_diterima);
  const signPlace = value(school?.kabupaten).replace(/^Kabupaten\s+/i, '') || 'Maros';
  const gender = student.jenis_kelamin === 'L' ? 'Laki-laki' : student.jenis_kelamin === 'P' ? 'Perempuan' : '';
  const birth = [value(student.tempat_lahir), dateId(student.tanggal_lahir)].filter(Boolean).join(', ');
  const studentPhone = value(student.no_hp);
  const parentPhone = value(student.no_hp_wali);

  return (
    <>
      <section className="cover-sheet cover-page-one">
        <img className="tut-wuri-logo" src={TUT_WURI_LOGO} alt="Tut Wuri Handayani" />
        <h1>RAPOR PESERTA DIDIK</h1>
        <h2>SEKOLAH MENENGAH PERTAMA (SMP)</h2>
        <div className="school-identity">
          <h3>{schoolName.toLocaleUpperCase('id-ID')}</h3>
          <h4>TERAKREDITASI “B”</h4>
          <strong>NSS: {NSS} <span>NPSN: {npsn}</span></strong>
          <p>{address}</p>
          <p>{phone ? 'Telp. ' + phone : ''}{email ? ' · email: ' + email : ''}</p>
        </div>
        <img className="school-logo cover-school-logo" src={SCHOOL_LOGO} alt="Logo resmi SMP Islam Al-Wasi’" />
        <div className="student-cover-field">
          <label>Nama Peserta Didik</label>
          <strong>{value(student.nama).toLocaleUpperCase('id-ID') || '-'}</strong>
        </div>
        <div className="student-cover-field nis-field">
          <label>NIS/NISN</label>
          <strong>{display([value(student.nis), value(student.nisn)].filter(Boolean).join(' / '))}</strong>
        </div>
        <div className="ministry-title">
          <strong>KEMENTERIAN PENDIDIKAN DAN KEBUDAYAAN</strong>
          <strong>REPUBLIK INDONESIA</strong>
        </div>
      </section>

      <section className="cover-sheet cover-page-two">
        <img className="school-logo watermark-logo" src={SCHOOL_LOGO} alt="" aria-hidden="true" />
        <h2>RAPOR PESERTA DIDIK</h2>
        <h3>SEKOLAH MENENGAH PERTAMA</h3>
        <h3>(SMP)</h3>
        <div className="school-data-list">
          <div><b>Nama Sekolah</b><span>:</span><span>{schoolName}</span></div>
          <div><b>NSS</b><span>:</span><span>{NSS}</span></div>
          <div><b>NPSN</b><span>:</span><span>{npsn}</span></div>
          <div><b>Alamat Sekolah</b><span>:</span><span>{SCHOOL_ADDRESS}</span></div>
          <div><b></b><span></span><span>{phone ? 'HP. ' + phone : '-'}</span></div>
          <div><b>Kecamatan</b><span>:</span><span>{display(school?.kecamatan)}</span></div>
          <div><b>Kabupaten/Kota</b><span>:</span><span>{value(school?.kabupaten).replace(/^Kabupaten\s+/i, '')}</span></div>
          <div><b>Provinsi</b><span>:</span><span>{display(school?.provinsi)}</span></div>
          <div><b>Website</b><span>:</span><span>{display(websiteLabel(school?.website))}</span></div>
          <div><b>E-mail</b><span>:</span><span>surel@smpialwasi-maros.sch.id</span></div>
        </div>
      </section>

      <section className="cover-sheet cover-page-three">
        <img className="school-logo watermark-logo" src={SCHOOL_LOGO} alt="" aria-hidden="true" />
        <h2>PETUNJUK PENGGUNAAN</h2>
        <ol>
          <li>Laporan Capaian Hasil Belajar ini digunakan selama peserta didik mengikuti pembelajaran di Sekolah Menengah Pertama.</li>
          <li>Apabila peserta didik pindah sekolah, Laporan Capaian Hasil Belajar dibawa oleh peserta didik yang bersangkutan sebagai bukti pencapaian kompetensi.</li>
          <li>Apabila Laporan Capaian Hasil Belajar Peserta Didik hilang, dapat diganti dengan Laporan Capaian Hasil Belajar pengganti dan diisi dengan nilai dan deskripsi yang dikutip dari Buku Induk Sekolah asal peserta didik dan disahkan oleh Kepala Sekolah yang bersangkutan.</li>
          <li>Laporan Capaian Hasil Belajar peserta didik ini harus dilengkapi dengan pas foto terbaru ukuran 3 x 4 cm dan pengisiannya dilakukan oleh wali kelas.</li>
        </ol>
        <div className="grade-notes">
          <strong>Keterangan Predikat:</strong>
          <p><span>A : Sangat Baik</span><span>= 90 – 100</span></p>
          <p><span>B : Baik</span><span>= 85 – 89</span></p>
          <p><span>C : Cukup</span><span>= 80 – 84</span></p>
          <p><span>D : Kurang</span><span>= 79 ke bawah</span></p>
        </div>
      </section>

      <section className="cover-sheet cover-page-four">
        <img className="school-logo watermark-logo" src={SCHOOL_LOGO} alt="" aria-hidden="true" />
        <h2>KETERANGAN TENTANG DIRI PESERTA DIDIK</h2>
        <table className="biodata-table" aria-label="Keterangan tentang diri peserta didik">
          <colgroup>
            <col style={{ width: '0.7cm' }} />
            <col style={{ width: 'calc(40% - 0.7cm)' }} />
            <col className="biodata-col-colon" />
            <col className="biodata-col-value" />
          </colgroup>
          <tbody>
            <tr><td>1.</td><td>Nama Peserta Didik (lengkap)</td><td className="biodata-colon">:</td><td className="student-name-value">{display(student.nama)}</td></tr>
            <tr><td>2.</td><td>Nomor Induk Siswa/NISN</td><td className="biodata-colon">:</td><td>{[value(student.nis), value(student.nisn)].filter(Boolean).join(' / ')}</td></tr>
            <tr><td>3.</td><td>Tempat dan Tanggal Lahir</td><td className="biodata-colon">:</td><td>{display(birth)}</td></tr>
            <tr><td>4.</td><td>Jenis Kelamin</td><td className="biodata-colon">:</td><td>{display(gender)}</td></tr>
            <tr><td>5.</td><td>Agama</td><td className="biodata-colon">:</td><td>{display(student.agama)}</td></tr>
            <tr><td>6.</td><td>Status dalam Keluarga</td><td className="biodata-colon">:</td><td>{display(student.status_dalam_keluarga)}</td></tr>
            <tr><td>7.</td><td>Anak ke</td><td className="biodata-colon">:</td><td>{childOrderLabel(student.anak_ke)}</td></tr>
            <tr><td>8.</td><td>Alamat Peserta Didik</td><td className="biodata-colon">:</td><td>{studentAddress(student.alamat)}</td></tr>
            <tr><td>9.</td><td>Nomor Telepon Rumah</td><td className="biodata-colon">:</td><td>{display(studentPhone)}</td></tr>
            <tr><td>10.</td><td>Sekolah/Madrasah Asal</td><td className="biodata-colon">:</td><td>{display(student.asal_sekolah)}</td></tr>
            <tr className="biodata-parent"><td>11.</td><td>Diterima di Sekolah ini</td><td></td><td></td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">Di Kelas</td><td className="biodata-colon">:</td><td>{display(student.kelas?.nama)}</td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">Pada Tanggal</td><td className="biodata-colon">:</td><td>{display(acceptedDate)}</td></tr>
            <tr className="biodata-parent"><td>12.</td><td>Nama Orang Tua</td><td></td><td></td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">a. Ayah</td><td className="biodata-colon">:</td><td>{display(student.nama_ayah)}</td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">b. Ibu</td><td className="biodata-colon">:</td><td>{display(student.nama_ibu)}</td></tr>
            <tr><td>13.</td><td>Alamat Orang Tua</td><td className="biodata-colon">:</td><td>{display(student.alamat_orang_tua)}</td></tr>
            <tr><td>14.</td><td>Nomor Telepon Rumah/HP</td><td className="biodata-colon">:</td><td>{display(parentPhone)}</td></tr>
            <tr className="biodata-parent"><td>15.</td><td>Pekerjaan Orang Tua</td><td></td><td></td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">a. Ayah</td><td className="biodata-colon">:</td><td>{display(student.pekerjaan_ayah)}</td></tr>
            <tr className="biodata-child"><td></td><td className="biodata-child-label">b. Ibu</td><td className="biodata-colon">:</td><td>{normalizeMotherOccupation(student.pekerjaan_ibu)}</td></tr>
            <tr><td>16.</td><td>Nama Wali Peserta Didik</td><td className="biodata-colon">:</td><td>{display(student.nama_wali)}</td></tr>
            <tr><td>17.</td><td>Alamat Wali Peserta Didik</td><td className="biodata-colon">:</td><td>{display(student.alamat_wali)}</td></tr>
            <tr><td>18.</td><td>Pekerjaan Wali Peserta Didik</td><td className="biodata-colon">:</td><td>{display(student.pekerjaan_wali)}</td></tr>
          </tbody>
        </table>
        <div className="signature-block">
          <p>{signPlace}{acceptedDate ? ', ' + acceptedDate : ''}</p>
          <p>Kepala Sekolah,</p>
          <div className="signature-space"></div>
          <strong>{display(headmaster)}</strong>
          <span>NIP. {display(school?.nip_kepala_sekolah)}</span>
        </div>
      </section>
    </>
  );
}

export default function ReportCover() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [school, setSchool] = useState<SchoolRow | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printBatch, setPrintBatch] = useState<StudentRow[] | null>(null);
  const [expandedPreview, setExpandedPreview] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'biodata' | 'preview'>('biodata');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const refreshStudentDetails = useCallback(async () => {
    if (!selectedId) return;
    setDetailLoading(true);
    setDetailError('');
    const { data, error: refreshError } = await supabase
      .from('siswa')
      .select(STUDENT_DETAIL_SELECT)
      .eq('id', Number(selectedId))
      .maybeSingle();
    if (refreshError) {
      setDetailError(refreshError.message || 'Data siswa gagal diperbarui dari Supabase.');
    } else if (!data) {
      setDetailError('Data siswa tidak ditemukan di Supabase.');
    } else {
      const latest = data as unknown as StudentRow;
      setStudents(current => current.map(row => row.id === latest.id ? latest : row));
    }
    setDetailLoading(false);
  }, [selectedId]);

  useEffect(() => {
    if (!detailOpen || !selectedId) return;
    void refreshStudentDetails();
    const channel = supabase
      .channel('report-student-detail-' + selectedId)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'siswa',
        filter: 'id=eq.' + selectedId,
      }, () => { void refreshStudentDetails(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [detailOpen, selectedId, refreshStudentDetails]);

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      setError('');
      const [studentResult, classResult, schoolResult] = await Promise.all([
        supabase.from('siswa').select('id,nama,nis,nisn,kelas_id,status,tempat_lahir,tanggal_lahir,jenis_kelamin,agama,alamat,no_hp,nama_ayah,nama_ibu,pekerjaan_ayah,pekerjaan_ibu,nama_wali,no_hp_wali,asal_sekolah,tahun_masuk,anak_ke,status_dalam_keluarga,alamat_orang_tua,pekerjaan_wali,alamat_wali,tanggal_diterima,kelas(nama,tingkat)').eq('status', 'disetujui').order('nama').limit(1000),
        supabase.from('kelas').select('id,nama,tingkat').order('tingkat'),
        supabase.from('pengaturan_sekolah').select('nama_sekolah,npsn,alamat,kecamatan,kabupaten,provinsi,telepon,email,website,kepala_sekolah,nip_kepala_sekolah').limit(1).maybeSingle()
      ]);
      if (!alive) return;
      const failure = studentResult.error || classResult.error || schoolResult.error;
      if (failure) setError(failure.message || 'Data sampul rapor gagal dimuat.');
      else {
        const rows = ((studentResult.data || []) as unknown as StudentRow[]).filter(row => !INACTIVE_STUDENT_IDS.has(row.id));
        setStudents(rows);
        setClasses((classResult.data || []) as ClassRow[]);
        setSchool((schoolResult.data || null) as SchoolRow | null);
        setSelectedId(current => current || (rows[0] ? String(rows[0].id) : ''));
      }
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, []);

  const filteredStudents = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('id-ID');
    return students.filter(student => {
      const classMatch = classFilter === 'all' || String(student.kelas_id ?? '') === classFilter;
      const searchMatch = !needle || [student.nama, student.nis, student.nisn].some(item => value(item).toLocaleLowerCase('id-ID').includes(needle));
      return classMatch && searchMatch;
    });
  }, [students, classFilter, search]);
  const selectedStudent = filteredStudents.find(student => String(student.id) === selectedId) || filteredStudents[0] || null;

  useEffect(() => {
    if (selectedStudent && String(selectedStudent.id) !== selectedId) setSelectedId(String(selectedStudent.id));
  }, [selectedStudent, selectedId]);

  useEffect(() => {
    if (!printBatch) return;
    const previousTitle = document.title;
    const studentName = printBatch.length === 1 ? value(printBatch[0].nama) : '';
    document.title = studentName ? 'Sampul Rapor ' + studentName : 'Sampul Rapor';
    const afterPrint = () => setPrintBatch(null);
    window.addEventListener('afterprint', afterPrint);
    const timer = window.setTimeout(() => window.print(), 400);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', afterPrint);
      document.title = previousTitle;
    };
  }, [printBatch]);

  const classStudents = classFilter === 'all' ? [] : students.filter(student => String(student.kelas_id ?? '') === classFilter);

  return (
    <>
      <div className="cover-app">
        <div className="cover-toolbar">
          <div><p className="eyebrow">DOKUMEN PESERTA DIDIK</p><h2>Sampul Rapor</h2><p className="cover-subtitle">Pratinjau halaman 1 dan 4 · Cetak lengkap 4 halaman sampul rapor.</p></div>
          <div className="cover-count"><Users size={17}/><strong>{students.length}</strong><span>siswa aktif</span></div>
        </div>
        {error && <div className="cover-error"><AlertCircle size={17}/>{error}</div>}
        <div className="cover-workspace">
          <aside className="student-picker">
            <div className="picker-controls">
              <label className="cover-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Cari nama, NIS, atau NISN"/></label>
              <select value={classFilter} onChange={event => setClassFilter(event.target.value)} aria-label="Filter kelas">
                <option value="all">Semua kelas</option>
                {classes.map(row => <option key={row.id} value={String(row.id)}>{row.nama}</option>)}
              </select>
            </div>
            <div className="student-list-heading"><strong>Daftar Peserta Didik</strong><span>{filteredStudents.length}</span></div>
            {loading ? <div className="cover-loading"><LoaderCircle className="spin"/>Memuat data siswa…</div> : (
              <div className="student-list">
                {filteredStudents.map(student => <button key={student.id} className={'student-option ' + (selectedStudent?.id === student.id ? 'active' : '')} onClick={() => { setSelectedId(String(student.id)); setDetailTab('biodata'); setDetailError(''); setDetailOpen(true); }}>
                  <span className="student-initial">{value(student.nama).slice(0, 1) || '?'}</span>
                  <span className="student-option-meta"><strong>{value(student.nama) || 'Nama belum diisi'}</strong><small>{value(student.nis) || 'NIS kosong'} · {value(student.kelas?.nama) || 'Belum ada kelas'}</small></span>
                </button>)}
                {!filteredStudents.length && <div className="cover-empty">Tidak ada siswa yang cocok dengan pencarian.</div>}
              </div>
            )}
            <div className="cover-print-actions">
              <button className="cover-primary" disabled={!selectedStudent || loading} onClick={() => selectedStudent && setPrintBatch([selectedStudent])}><Printer size={16}/> Cetak Siswa</button>
              <button className="cover-secondary" disabled={!classStudents.length || loading} onClick={() => setPrintBatch(classStudents)}><FileDown size={16}/> Cetak Kelas</button>
              <button className="cover-secondary" disabled={!students.length || loading} onClick={() => setPrintBatch(students)}><Users size={16}/> Cetak Semua ({students.length})</button>
            </div>
            <p className="cover-note">Setiap siswa menghasilkan 4 halaman. Pada dialog cetak, pilih “Simpan sebagai PDF”. Ukuran kertas Letter, skala 100%, margin default: tanpa margin.</p>
          </aside>
          <section className="cover-preview">
            {selectedStudent ? <>
              <div className="preview-heading"><div><strong>Pratinjau Sampul</strong><span>{value(selectedStudent.nama)} · {value(selectedStudent.kelas?.nama)} · Menampilkan halaman 1 dan 4</span></div><button className="preview-expand" onClick={() => setExpandedPreview(true)}><Maximize2 size={14}/> Buka halaman pratinjau</button></div>
              <div className="preview-pages"><CoverPages student={selectedStudent} school={school}/></div>
            </> : <div className="cover-empty large">{loading ? 'Memuat data…' : 'Pilih siswa untuk melihat sampul rapor.'}</div>}
          </section>
        </div>
      </div>

      {detailOpen && selectedStudent && <div className="student-detail-overlay" role="dialog" aria-modal="true" aria-label="Detail rapor siswa">
        <section className="student-detail-dialog">
          <header className="student-detail-header">
            <button className="student-detail-back" onClick={() => setDetailOpen(false)} aria-label="Kembali ke daftar siswa"><ArrowLeft size={21}/></button>
            <div className="student-detail-heading">
              <strong>{value(selectedStudent.nama) || 'Nama belum diisi'}</strong>
              <span>{value(selectedStudent.nis) || 'NIS kosong'} · {value(selectedStudent.kelas?.nama) || 'Belum ada kelas'}</span>
            </div>
            <button className="student-detail-refresh" onClick={() => void refreshStudentDetails()} disabled={detailLoading} aria-label="Perbarui data dari Supabase"><RefreshCw size={18} className={detailLoading ? 'spin' : ''}/></button>
          </header>
          <nav className="student-detail-tabs" role="tablist" aria-label="Detail siswa">
            <button role="tab" aria-selected={detailTab === 'biodata'} className={detailTab === 'biodata' ? 'active' : ''} onClick={() => setDetailTab('biodata')}>Biodata Siswa</button>
            <button role="tab" aria-selected={detailTab === 'preview'} className={detailTab === 'preview' ? 'active' : ''} onClick={() => setDetailTab('preview')}>Pratinjau</button>
          </nav>
          <div className="student-detail-body">
            {detailError && <div className="cover-error"><AlertCircle size={16}/>{detailError}</div>}
            {detailLoading && <div className="cover-loading"><LoaderCircle className="spin"/>Mengambil data terbaru dari Supabase…</div>}
            {!detailLoading && detailTab === 'biodata' && <>
              <div className="student-biodata-title">
                <span className="student-initial large">{value(selectedStudent.nama).slice(0, 1) || '?'}</span>
                <div><h2>{value(selectedStudent.nama) || 'Nama belum diisi'}</h2><p>{value(selectedStudent.kelas?.nama) || 'Belum ada kelas'} · NIS {display(selectedStudent.nis)}</p></div>
              </div>
              <h3 className="student-biodata-section-title">Keterangan tentang diri peserta didik</h3>
              <div className="student-biodata-list">
                {[
                  { label: '1. Nama Peserta Didik (lengkap)', value: display(selectedStudent.nama) },
                  { label: '2. Nomor Induk Siswa/NISN', value: display([value(selectedStudent.nis), value(selectedStudent.nisn)].filter(Boolean).join(' / ')) },
                  { label: '3. Tempat dan Tanggal Lahir', value: display([value(selectedStudent.tempat_lahir), dateId(selectedStudent.tanggal_lahir)].filter(Boolean).join(', ')) },
                  { label: '4. Jenis Kelamin', value: display(selectedStudent.jenis_kelamin === 'L' ? 'Laki-laki' : selectedStudent.jenis_kelamin === 'P' ? 'Perempuan' : '') },
                  { label: '5. Agama', value: display(selectedStudent.agama) },
                  { label: '6. Status dalam Keluarga', value: display(selectedStudent.status_dalam_keluarga) },
                  { label: '7. Anak ke', value: display(selectedStudent.anak_ke) },
                  { label: '8. Alamat Peserta Didik', value: display(selectedStudent.alamat) },
                  { label: '9. Nomor Telepon Rumah', value: display(selectedStudent.no_hp) },
                  { label: '10. Sekolah/Madrasah Asal', value: display(selectedStudent.asal_sekolah) },
                  { label: '11. Diterima di Sekolah ini', section: true },
                  { label: 'Di Kelas', value: display(selectedStudent.kelas?.nama), indent: true },
                  { label: 'Pada Tanggal', value: display(dateId(selectedStudent.tanggal_diterima)), indent: true },
                  { label: '12. Nama Orang Tua', section: true },
                  { label: 'a. Ayah', value: display(selectedStudent.nama_ayah), indent: true },
                  { label: 'b. Ibu', value: display(selectedStudent.nama_ibu), indent: true },
                  { label: '13. Alamat Orang Tua', value: display(selectedStudent.alamat_orang_tua) },
                  { label: '14. Nomor Telepon Rumah/HP', value: display(selectedStudent.no_hp_wali) },
                  { label: '15. Pekerjaan Orang Tua', section: true },
                  { label: 'a. Ayah', value: display(selectedStudent.pekerjaan_ayah), indent: true },
                  { label: 'b. Ibu', value: normalizeMotherOccupation(selectedStudent.pekerjaan_ibu), indent: true },
                  { label: '16. Nama Wali Peserta Didik', value: display(selectedStudent.nama_wali) },
                  { label: '17. Alamat Wali Peserta Didik', value: display(selectedStudent.alamat_wali) },
                  { label: '18. Pekerjaan Wali Peserta Didik', value: display(selectedStudent.pekerjaan_wali) },
                ].map((item: { label: string; value?: string; section?: boolean; indent?: boolean }, index) => item.section
                  ? <div className="student-biodata-row section" key={index}><strong>{item.label}</strong></div>
                  : <div className={'student-biodata-row' + (item.indent ? ' indent' : '')} key={index}><strong>{item.label}</strong><span>:</span><span>{item.value}</span></div>)}
              </div>
            </>}
            {!detailLoading && detailTab === 'preview' && <div className="student-detail-preview">
              <div className="student-detail-preview-actions"><div><strong>Pratinjau Sampul Rapor</strong><span>Halaman 1 dan 4 · Letter portrait</span></div><button className="cover-primary" onClick={() => { setDetailOpen(false); setPrintBatch([selectedStudent]); }}><Printer size={15}/> Cetak siswa ini</button></div>
              <div className="cover-preview-dialog-pages"><CoverPages student={selectedStudent} school={school}/></div>
            </div>}
          </div>
        </section>
      </div>}

      {expandedPreview && selectedStudent && <div className="cover-preview-overlay" role="dialog" aria-modal="true" aria-label="Halaman pratinjau sampul rapor">
        <div className="cover-preview-dialog">
          <header className="cover-preview-dialog-head"><div><strong>Pratinjau Sampul Rapor</strong><span>{value(selectedStudent.nama)} · {value(selectedStudent.kelas?.nama)} · Pratinjau halaman 1 dan 4</span></div><button className="preview-close" onClick={() => setExpandedPreview(false)} aria-label="Tutup pratinjau"><X size={20}/></button></header>
          <div className="cover-preview-dialog-pages"><CoverPages student={selectedStudent} school={school}/></div>
          <footer className="cover-preview-dialog-foot"><span>Periksa seluruh halaman sebelum mencetak.</span><button className="cover-primary" onClick={() => { setExpandedPreview(false); setPrintBatch([selectedStudent]); }}><Printer size={15}/> Cetak siswa ini</button></footer>
        </div>
      </div>}

      {printBatch && <div className="print-root" aria-hidden="true">{printBatch.map(student => <div className="print-student" key={student.id}><CoverPages student={student} school={school}/></div>)}</div>}
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileDown, LoaderCircle, Maximize2, Printer, Search, Users, X } from 'lucide-react';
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

function value(input: string | number | null | undefined) {
  return input === null || input === undefined ? '' : String(input).trim();
}
function dateId(input: string | null) {
  if (!input) return '';
  const date = new Date(input + 'T00:00:00');
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
function websiteLabel(input: string | null | undefined) {
  return value(input).replace(/^https?:\/\//i, '').replace(/\/$/, '');
}
function schoolAddress(school: SchoolRow | null) {
  const address = value(school?.alamat);
  const district = value(school?.kecamatan);
  const hasDistrict = district && address.toLocaleLowerCase('id-ID').includes(district.toLocaleLowerCase('id-ID'));
  return [address, !hasDistrict && district ? 'Kec. ' + district : '', value(school?.kabupaten), value(school?.provinsi)]
    .filter(Boolean).join(', ');
}
function SchoolEmblem({ watermark = false }: { watermark?: boolean }) {
  return (
    <svg className={watermark ? 'school-emblem watermark-emblem' : 'school-emblem'} viewBox="0 0 300 300" role="img" aria-label="Lambang SMP Islam Al-Wasi’">
      <defs>
        <linearGradient id="emblemGreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8bc34a"/><stop offset="1" stopColor="#087c43"/></linearGradient>
        <linearGradient id="emblemGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f8dc61"/><stop offset="1" stopColor="#b78319"/></linearGradient>
      </defs>
      <path d="M147 14 C130 2 133 27 151 35 C168 27 166 2 147 14Z" fill="#d5a51d"/>
      <path d="M149 28 L149 48" stroke="#b78319" strokeWidth="3"/>
      <path d="M146 48 C112 37 73 52 55 84 C38 113 49 151 70 177" fill="none" stroke="#c69b22" strokeWidth="8" strokeLinecap="round"/>
      <path d="M154 48 C190 36 229 52 247 84 C264 113 253 151 232 177" fill="none" stroke="#16834a" strokeWidth="8" strokeLinecap="round"/>
      {Array.from({length:8},(_,i)=><path key={'w'+i} d={`M${57+i*2} ${82+i*12} q-18 -18 -22 -3 q18 5 24 14`} fill="#e4bd36" stroke="#a17a12" strokeWidth="1.5"/>)}
      {Array.from({length:8},(_,i)=><path key={'l'+i} d={`M${243-i*2} ${82+i*12} q18 -18 22 -3 q-18 5 -24 14`} fill="#2c9b55" stroke="#126c39" strokeWidth="1.5"/>)}
      <circle cx="150" cy="128" r="73" fill="#f7faf5" stroke="#16834a" strokeWidth="6"/>
      <path d="M91 107 q15 -15 27 -5 l8 10 -12 12 -19 -3Z M143 78 l12 -8 11 14 -8 17 -12 -4Z M167 117 l15 -8 12 12 -6 18 -16 3Z M123 148 l12 -8 15 11 -5 18 -16 4Z M180 157 l11 -7 12 10 -5 14 -15 1Z" fill="#4b9860"/>
      <path d="M119 179 L181 179 L193 221 L107 221Z" fill="url(#emblemGold)" stroke="#8c6817" strokeWidth="3"/>
      <path d="M150 177 L150 221" stroke="#805b12" strokeWidth="3"/>
      <path d="M75 225 Q150 250 225 225 L214 251 Q150 273 86 251Z" fill="url(#emblemGreen)" stroke="#075b32" strokeWidth="3"/>
      <path d="M85 238 Q150 257 215 238" fill="none" stroke="#f6d65a" strokeWidth="3"/>
      <path d="M70 261 Q150 285 230 261 L218 281 Q150 298 82 281Z" fill="#087c43" stroke="#075b32" strokeWidth="2"/>
      <path d="M105 220 Q150 205 195 220 L150 248Z" fill="#fff" stroke="#785a22" strokeWidth="3"/>
      <path d="M150 220 L150 249" stroke="#785a22" strokeWidth="2"/>
      <text x="150" y="274" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">AL-WASI’</text>
    </svg>
  );
}

function CoverPages({ student, school }: { student: StudentRow; school: SchoolRow | null }) {
  const schoolName = value(school?.nama_sekolah) || 'SMP Islam Al-Wasi’';
  const npsn = value(school?.npsn) || '40300223';
  const address = schoolAddress(school);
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
        <SchoolEmblem />
        <div className="student-cover-field">
          <label>Nama Peserta Didik</label>
          <strong>{value(student.nama)}</strong>
        </div>
        <div className="student-cover-field nis-field">
          <label>NIS/NISN</label>
          <strong>{[value(student.nis), value(student.nisn)].filter(Boolean).join(' / ')}</strong>
        </div>
        <div className="ministry-title">
          <strong>KEMENTERIAN PENDIDIKAN DAN KEBUDAYAAN</strong>
          <strong>REPUBLIK INDONESIA</strong>
        </div>
      </section>

      <section className="cover-sheet cover-page-two">
        <SchoolEmblem watermark />
        <h2>RAPOR PESERTA DIDIK</h2>
        <h3>SEKOLAH MENENGAH PERTAMA</h3>
        <h3>(SMP)</h3>
        <div className="school-data-list">
          <div><b>Nama Sekolah</b><span>:</span><span>{schoolName}</span></div>
          <div><b>NSS</b><span>:</span><span>{NSS}</span></div>
          <div><b>NPSN</b><span>:</span><span>{npsn}</span></div>
          <div><b>Alamat Sekolah</b><span>:</span><span>{value(school?.alamat)}</span></div>
          <div><b></b><span></span><span>{phone ? 'HP. ' + phone : ''}</span></div>
          <div><b>Kecamatan</b><span>:</span><span>{value(school?.kecamatan)}</span></div>
          <div><b>Kabupaten/Kota</b><span>:</span><span>{value(school?.kabupaten).replace(/^Kabupaten\s+/i, '')}</span></div>
          <div><b>Provinsi</b><span>:</span><span>{value(school?.provinsi)}</span></div>
          <div><b>Website</b><span>:</span><span>{websiteLabel(school?.website)}</span></div>
          <div><b>E-mail</b><span>:</span><span>{email}</span></div>
        </div>
      </section>

      <section className="cover-sheet cover-page-three">
        <SchoolEmblem watermark />
        <h2>PETUNJUK PENGGUNAAN</h2>
        <ol>
          <li>Laporan Capaian Hasil Belajar ini digunakan selama peserta didik mengikuti pembelajaran di Sekolah Menengah Pertama.</li>
          <li>Apabila peserta didik pindah sekolah, Laporan Capaian Hasil Belajar dibawa oleh peserta didik yang bersangkutan sebagai bukti pencapaian kompetensi.</li>
          <li>Apabila Laporan Capaian Hasil Belajar Peserta Didik hilang, dapat diganti dengan Laporan Capaian Hasil Belajar pengganti dan diisi dengan nilai dan deskripsi yang dikutip dari Buku Induk Sekolah asal peserta didik dan disahkan oleh Kepala Sekolah yang bersangkutan.</li>
          <li>Laporan Capaian Hasil Belajar peserta didik ini harus dilengkapi dengan pas foto terbaru ukuran 3 x 4 cm dan pengisiannya dilakukan oleh wali kelas.</li>
        </ol>
        <div className="grade-notes">
          <strong>Keterangan Predikat:</strong>
          <p><span>A : Sangat Baik</span><span>= 92 – 100</span></p>
          <p><span>B : Baik</span><span>= 83 – 91</span></p>
          <p><span>C : Cukup</span><span>= 74 – 82</span></p>
          <p><span>D : Kurang</span><span>= di bawah 74</span></p>
        </div>
      </section>

      <section className="cover-sheet cover-page-four">
        <SchoolEmblem watermark />
        <h2>KETERANGAN TENTANG DIRI PESERTA DIDIK</h2>
        <div className="biodata-list">
          <div><b>1. Nama Peserta Didik (lengkap)</b><span>:</span><span>{value(student.nama)}</span></div>
          <div><b>2. Nomor Induk Siswa/NISN</b><span>:</span><span>{[value(student.nis), value(student.nisn)].filter(Boolean).join(' / ')}</span></div>
          <div><b>3. Tempat dan Tanggal Lahir</b><span>:</span><span>{birth}</span></div>
          <div><b>4. Jenis Kelamin</b><span>:</span><span>{gender}</span></div>
          <div><b>5. Agama</b><span>:</span><span>{value(student.agama)}</span></div>
          <div><b>6. Status dalam Keluarga</b><span>:</span><span>{value(student.status_dalam_keluarga)}</span></div>
          <div><b>7. Anak ke</b><span>:</span><span>{value(student.anak_ke)}</span></div>
          <div><b>8. Alamat Peserta Didik</b><span>:</span><span>{value(student.alamat)}</span></div>
          <div><b>9. Nomor Telepon Rumah</b><span>:</span><span>{studentPhone}</span></div>
          <div><b>10. Sekolah/Madrasah Asal</b><span>:</span><span>{value(student.asal_sekolah)}</span></div>
          <div className="biodata-subhead"><b>11. Diterima di Sekolah ini</b></div>
          <div className="biodata-indent"><b>Di Kelas</b><span>:</span><span>{value(student.kelas?.nama)}</span></div>
          <div className="biodata-indent"><b>Pada Tanggal</b><span>:</span><span>{acceptedDate}</span></div>
          <div className="biodata-subhead"><b>12. Nama Orang Tua</b></div>
          <div className="biodata-indent"><b>a. Ayah</b><span>:</span><span>{value(student.nama_ayah)}</span></div>
          <div className="biodata-indent"><b>b. Ibu</b><span>:</span><span>{value(student.nama_ibu)}</span></div>
          <div><b>13. Alamat Orang Tua</b><span>:</span><span>{value(student.alamat_orang_tua)}</span></div>
          <div><b>14. Nomor Telepon Rumah/HP</b><span>:</span><span>{parentPhone}</span></div>
          <div className="biodata-subhead"><b>15. Pekerjaan Orang Tua</b></div>
          <div className="biodata-indent"><b>a. Ayah</b><span>:</span><span>{value(student.pekerjaan_ayah)}</span></div>
          <div className="biodata-indent"><b>b. Ibu</b><span>:</span><span>{value(student.pekerjaan_ibu)}</span></div>
          <div><b>16. Nama Wali Peserta Didik</b><span>:</span><span>{value(student.nama_wali)}</span></div>
          <div><b>17. Alamat Wali Peserta Didik</b><span>:</span><span>{value(student.alamat_wali)}</span></div>
          <div><b>18. Pekerjaan Wali Peserta Didik</b><span>:</span><span>{value(student.pekerjaan_wali)}</span></div>
        </div>
        <div className="signature-block">
          <p>{signPlace}{acceptedDate ? ', ' + acceptedDate : ''}</p>
          <p>Kepala Sekolah,</p>
          <div className="signature-space"></div>
          <strong>{headmaster}</strong>
          <span>NIP. {value(school?.nip_kepala_sekolah)}</span>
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
        const rows = (studentResult.data || []) as unknown as StudentRow[];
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
    const afterPrint = () => setPrintBatch(null);
    window.addEventListener('afterprint', afterPrint);
    const timer = window.setTimeout(() => window.print(), 400);
    return () => { window.clearTimeout(timer); window.removeEventListener('afterprint', afterPrint); };
  }, [printBatch]);

  const classStudents = classFilter === 'all' ? [] : students.filter(student => String(student.kelas_id ?? '') === classFilter);

  return (
    <>
      <div className="cover-app">
        <div className="cover-toolbar">
          <div><p className="eyebrow">DOKUMEN PESERTA DIDIK</p><h2>Sampul Rapor</h2><p className="cover-subtitle">Pratinjau dan cetak empat halaman sampul rapor berdasarkan data siswa SIMPATIK.</p></div>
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
                {filteredStudents.map(student => <button key={student.id} className={'student-option ' + (selectedStudent?.id === student.id ? 'active' : '')} onClick={() => setSelectedId(String(student.id))}>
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
              <div className="preview-heading"><div><strong>Pratinjau Sampul</strong><span>{value(selectedStudent.nama)} · {value(selectedStudent.kelas?.nama)}</span></div><button className="preview-expand" onClick={() => setExpandedPreview(true)}><Maximize2 size={14}/> Buka halaman pratinjau</button></div>
              <div className="preview-pages"><CoverPages student={selectedStudent} school={school}/></div>
            </> : <div className="cover-empty large">{loading ? 'Memuat data…' : 'Pilih siswa untuk melihat sampul rapor.'}</div>}
          </section>
        </div>
      </div>

      {expandedPreview && selectedStudent && <div className="cover-preview-overlay" role="dialog" aria-modal="true" aria-label="Halaman pratinjau sampul rapor">
        <div className="cover-preview-dialog">
          <header className="cover-preview-dialog-head"><div><strong>Pratinjau Sampul Rapor</strong><span>{value(selectedStudent.nama)} · {value(selectedStudent.kelas?.nama)} · 4 halaman</span></div><button className="preview-close" onClick={() => setExpandedPreview(false)} aria-label="Tutup pratinjau"><X size={20}/></button></header>
          <div className="cover-preview-dialog-pages"><CoverPages student={selectedStudent} school={school}/></div>
          <footer className="cover-preview-dialog-foot"><span>Periksa seluruh halaman sebelum mencetak.</span><button className="cover-primary" onClick={() => { setExpandedPreview(false); setPrintBatch([selectedStudent]); }}><Printer size={15}/> Cetak siswa ini</button></footer>
        </div>
      </div>}

      {printBatch && <div className="print-root" aria-hidden="true">{printBatch.map(student => <div className="print-student" key={student.id}><CoverPages student={student} school={school}/></div>)}</div>}
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, BookOpenCheck, BookText, ClipboardList, FileImage, FileText, GraduationCap, House, LogOut, Menu, Printer, Settings, ShieldCheck, Trophy, Users, X, RefreshCw, AlertCircle, CheckCircle2, CircleUserRound, LoaderCircle } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import ReportCover from './components/ReportCover';

type ClassRow = {id:number;nama:string;tingkat:number};
type StudentRow = {id:number;kelas_id:number|null;status:string};
type AssessmentRow = {id:number;kelas_id:number|null;mapel_id:number|null};
type ScoreRow = {id:number;penilaian_id:number;siswa_id:number;skor:number|null};
type ProgressRow = {classId:number;className:string;students:number;assessments:number;complete:number;expected:number};

const menus = [
  {label:'Home',icon:House},
  {label:'Input Nilai',icon:ClipboardList},
  {label:'Capaian Kompetensi',icon:BookOpenCheck},
  {label:'Catatan Wali Kelas',icon:BookText},
  {label:'Ekstrakurikuler',icon:Users},
  {label:'Prestasi',icon:Trophy},
  {label:'Sampul Rapor',icon:FileImage},
  {label:'Pengaturan Rapor',icon:Settings},
  {label:'Cetak Rapor',icon:Printer},
];
const roles = ['admin','super_admin','kepala_sekolah','operator','guru','wali_kelas','guru_bk'];
const domain = '@smpialwasi-maros.sch.id';

export default function App() {
  const [user,setUser] = useState<User|null>(null);
  const [name,setName] = useState('');
  const [role,setRole] = useState('');
  const [authLoading,setAuthLoading] = useState(true);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [active,setActive] = useState('Home');
  const [drawer,setDrawer] = useState(false);
  const [classes,setClasses] = useState<ProgressRow[]>([]);
  const [year,setYear] = useState('Memuat…');
  const [studentCount,setStudentCount] = useState(0);
  const [subjectCount,setSubjectCount] = useState(0);
  const [loading,setLoading] = useState(false);
  const [dataError,setDataError] = useState('');

  const verify = useCallback(async (u:User|null) => {
    if (!u) { setUser(null); setName(''); setRole(''); return; }
    const mail = (u.email || '').toLowerCase();
    const verified = Boolean(u.email_confirmed_at || u.confirmed_at);
    if (!verified || !mail.endsWith(domain) || u.app_metadata?.provider !== 'email') {
      await supabase.auth.signOut();
      setUser(null);
      setError('Akses hanya untuk akun staf sekolah yang terverifikasi.');
      return;
    }
    const {data,error:profileError} = await supabase.from('profil').select('nama,peran').eq('id',u.id).maybeSingle();
    if (profileError || !data || !roles.includes(String(data.peran || '').toLowerCase())) {
      await supabase.auth.signOut();
      setUser(null);
      setError('Profil staf belum terdaftar atau peran akun tidak diizinkan.');
      return;
    }
    setUser(u);
    setName(String(data.nama || u.user_metadata?.full_name || mail));
    setRole(String(data.peran || 'staf'));
    setError('');
  },[]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({data}) => {
      if (!alive) return;
      await verify(data.session?.user || null);
      if (alive) setAuthLoading(false);
    });
    const {data:listener} = supabase.auth.onAuthStateChange((_event,session) => {
      window.setTimeout(() => { if (alive) void verify(session?.user || null); },0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  },[verify]);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true); setDataError('');
    try {
      const [classResult,studentResult,subjectResult,yearResult,assessmentResult] = await Promise.all([
        supabase.from('kelas').select('id,nama,tingkat').order('tingkat'),
        supabase.from('siswa').select('id,kelas_id,status').eq('status','disetujui'),
        supabase.from('mapel').select('id'),
        supabase.from('tahun_ajaran').select('nama').eq('aktif',true).maybeSingle(),
        supabase.from('penilaian').select('id,kelas_id,mapel_id'),
      ]);
      const failed = [classResult.error,studentResult.error,subjectResult.error,yearResult.error,assessmentResult.error].find(Boolean);
      if (failed) throw failed;
      const classRows = (classResult.data || []) as ClassRow[];
      const students = (studentResult.data || []) as StudentRow[];
      const assessments = (assessmentResult.data || []) as AssessmentRow[];
      const ids = assessments.map(row => row.id);
      let scoreRows:ScoreRow[] = [];
      if (ids.length) {
        const result = await supabase.from('penilaian_siswa').select('id,penilaian_id,siswa_id,skor').in('penilaian_id',ids);
        if (result.error) throw result.error;
        scoreRows = (result.data || []) as ScoreRow[];
      }
      setStudentCount(students.length);
      setSubjectCount(subjectResult.data?.length || 0);
      setYear(yearResult.data?.nama || 'Tahun ajaran belum diatur');
      setClasses(classRows.map(row => {
        const pupils = students.filter(student => student.kelas_id === row.id);
        const tasks = assessments.filter(item => item.kelas_id === row.id);
        const taskIds = new Set(tasks.map(item => item.id));
        const complete = scoreRows.filter(score => taskIds.has(score.penilaian_id) && score.skor !== null).length;
        const expected = pupils.length * tasks.length;
        return {classId:row.id,className:row.nama,students:pupils.length,assessments:tasks.length,complete,expected};
      }));
    } catch (e) {
      setDataError(e instanceof Error ? e.message : 'Data dashboard gagal dimuat.');
    } finally { setLoading(false); }
  },[user]);

  useEffect(() => { void loadDashboard(); },[loadDashboard]);
  const totals = useMemo(() => {
    const expected = classes.reduce((n,row) => n + row.expected,0);
    const complete = classes.reduce((n,row) => n + row.complete,0);
    return {expected,complete,percent:expected ? Math.round(complete / expected * 100) : 0};
  },[classes]);

  async function login(event:React.FormEvent) {
    event.preventDefault(); setError('');
    const normalized = email.trim().toLowerCase();
    if (!normalized.endsWith(domain)) { setError('Gunakan email resmi sekolah (@smpialwasi-maros.sch.id).'); return; }
    setBusy(true);
    const {error:loginError} = await supabase.auth.signInWithPassword({email:normalized,password});
    if (loginError) setError(loginError.message === 'Invalid login credentials' ? 'Email atau password tidak sesuai.' : loginError.message);
    setBusy(false);
  }
  async function logout() { await supabase.auth.signOut(); setUser(null); }

  if (authLoading) return <div className="center"><LoaderCircle className="spin"/>Memeriksa sesi staf…</div>;
  if (!user) return <main className="login-screen"><section className="login-card">
    <div className="brand-mark"><GraduationCap size={34}/></div>
    <p className="eyebrow">SMP ISLAM AL-WASI’</p><h1>SIMPATIK <span>for Report</span></h1>
    <p className="muted">Portal pengelolaan dan pencetakan rapor sekolah</p>
    <form onSubmit={login} className="login-form">
      <label>Email sekolah<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@smpialwasi-maros.sch.id" required autoComplete="username"/></label>
      <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan password" required autoComplete="current-password"/></label>
      {error && <p className="error"><AlertCircle size={16}/>{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Memproses…' : 'Masuk ke SIMPATIK for Report'}</button>
    </form>
    <p className="login-foot"><ShieldCheck size={15}/> Login staf sekolah · Akses dilindungi Supabase RLS</p>
  </section></main>;

  return <div className="app-shell">
    {drawer && <button className="scrim" aria-label="Tutup menu" onClick={()=>setDrawer(false)}/>}
    <aside className={'sidebar ' + (drawer ? 'open' : '')}>
      <div className="sidebar-brand"><div className="brand-mark mini"><GraduationCap size={24}/></div><div><strong>SIMPATIK</strong><span>for Report</span></div><button className="icon-btn close" onClick={()=>setDrawer(false)}><X/></button></div>
      <p className="side-caption">MENU UTAMA</p>
      <nav>{menus.map(item => { const Icon = item.icon; return <button key={item.label} className={'nav-item ' + (active === item.label ? 'selected' : '')} onClick={()=>{setActive(item.label);setDrawer(false);}}><Icon size={18}/><span>{item.label}</span></button>; })}</nav>
      <div className="sidebar-foot"><ShieldCheck size={15}/> Terhubung ke Supabase</div>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <button className="icon-btn mobile-menu" onClick={()=>setDrawer(true)} aria-label="Buka menu"><Menu/></button>
        <div className="breadcrumb">SIMPATIK <span>/</span> {active}</div>
        <div className="user-area"><div className="avatar"><CircleUserRound size={20}/></div><div className="user-meta"><strong>{name}</strong><span>{role.replaceAll('_',' ')}</span></div><button className="icon-btn" title="Muat ulang" onClick={()=>void loadDashboard()}><RefreshCw size={17}/></button><button className="icon-btn" title="Keluar" onClick={logout}><LogOut size={17}/></button></div>
      </header>
      <section className="content">
        {active === 'Home' ? <>
          <div className="welcome"><div><p className="eyebrow">DASHBOARD RAPOR</p><h2>Selamat datang di SIMPATIK for Report</h2><p className="muted">Pantau kesiapan pengisian rapor tahun ajaran {year}.</p></div><div className="year-pill">{year}</div></div>
          <div className="summary-grid">
            <article className="summary-card"><div className="summary-icon"><Users/></div><span>Total Siswa</span><strong>{studentCount}</strong><small>Siswa berstatus disetujui</small></article>
            <article className="summary-card"><div className="summary-icon"><BookOpenCheck/></div><span>Mata Pelajaran</span><strong>{subjectCount}</strong><small>Data master Supabase</small></article>
            <article className="summary-card"><div className="summary-icon"><ClipboardList/></div><span>Nilai Terisi</span><strong>{totals.expected ? totals.percent + '%' : '—'}</strong><small>{totals.expected ? totals.complete + ' dari ' + totals.expected + ' isian' : 'Belum ada penilaian'}</small></article>
          </div>
          <section className="progress-panel">
            <div className="panel-heading"><div><h3>Progres Pengisian Nilai</h3><p className="muted">Dihitung dari penilaian dan nilai siswa yang tersimpan di Supabase.</p></div><button className="refresh-link" onClick={()=>void loadDashboard()} disabled={loading}><RefreshCw size={15}/> Perbarui</button></div>
            {dataError && <div className="error"><AlertCircle size={16}/>{dataError}</div>}
            {loading ? <div className="empty"><LoaderCircle className="spin"/>Memuat progres kelas…</div> : <div className="progress-list">{classes.map(row => {
              const percent = row.expected ? Math.round(row.complete / row.expected * 100) : 0;
              return <article className="class-row" key={row.classId}><div className="class-head"><div><strong>{row.className}</strong><span>{row.students} siswa · {row.assessments} penilaian dibuat</span></div><b>{row.expected ? percent + '%' : 'Belum ada data'}</b></div><div className="track"><div className="fill" style={{width:percent + '%'}}/></div><small>{row.expected ? row.complete + ' dari ' + row.expected + ' nilai terisi' : 'Belum ada penilaian untuk kelas ini'}</small></article>;
            })}{!classes.length && <div className="empty">Data kelas belum tersedia.</div>}</div>}
            {!loading && !dataError && totals.expected === 0 && <div className="notice"><AlertCircle size={17}/> Progres mulai dihitung setelah penilaian dibuat dan nilai siswa disimpan.</div>}
          </section>
          <p className="bottom-note"><CheckCircle2 size={16}/> Dashboard membaca data langsung dari project Supabase SIMPATIK. Belum ada data produksi yang diubah.</p>
        </> : active === 'Sampul Rapor' ? <ReportCover /> : <section className="coming-panel"><div className="coming-icon"><FileText size={27}/></div><p className="eyebrow">MODUL RAPOR</p><h2>{active}</h2><p className="muted">Menu sudah disiapkan. Fitur operasional akan dibangun setelah struktur data dan format rapor untuk modul ini diverifikasi.</p><button className="secondary" onClick={()=>setActive('Home')}>Kembali ke Home</button></section>}
      </section>
    </main>
  </div>;
}

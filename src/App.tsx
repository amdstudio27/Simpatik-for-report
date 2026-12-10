import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle, ArrowLeft, Bell, CircleUserRound, Megaphone, ClipboardList, FileImage, FileText, GraduationCap, LayoutDashboard,
  LoaderCircle, LogOut, Menu, NotebookPen, Printer, Settings, ShieldCheck, Target, Trophy, Users, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { enablePushNotifications } from './lib/pushNotifications';
import { useRefs } from './lib/refs';
import ReportCover from './components/ReportCover';
import Dashboard from './pages/Dashboard';
import InputNilai from './pages/InputNilai';
import CapaianKompetensi from './pages/CapaianKompetensi';
import CatatanWali from './pages/CatatanWali';
import AnnouncementsPage from './pages/AnnouncementsPage';

type MenuId = 'Dashboard' | 'Input Nilai' | 'Capaian Kompetensi' | 'Catatan Wali Kelas' | 'Ekstrakurikuler' | 'Prestasi' | 'Sampul Rapor' | 'Pengaturan Rapor' | 'Cetak Rapor' | 'Pengumuman' | 'Akun';
const menus: { id: MenuId; icon: LucideIcon; sub: string }[] = [
  { id: 'Dashboard', icon: LayoutDashboard, sub: 'Ringkasan rapor' },
  { id: 'Pengumuman', icon: Megaphone, sub: 'Informasi sekolah' },
  { id: 'Input Nilai', icon: ClipboardList, sub: 'Akademik' },
  { id: 'Capaian Kompetensi', icon: Target, sub: 'Akademik' },
  { id: 'Catatan Wali Kelas', icon: NotebookPen, sub: 'Keputusan & motivasi' },
  { id: 'Ekstrakurikuler', icon: Users, sub: 'Kegiatan siswa' },
  { id: 'Prestasi', icon: Trophy, sub: 'Penghargaan' },
  { id: 'Sampul Rapor', icon: FileImage, sub: 'Dokumen' },
  { id: 'Pengaturan Rapor', icon: Settings, sub: 'Rapor' },
  { id: 'Cetak Rapor', icon: Printer, sub: 'Rapor' },
];
const bottom: { id: MenuId; label: string; icon: LucideIcon }[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'Input Nilai', label: 'Input Nilai', icon: ClipboardList },
  { id: 'Capaian Kompetensi', label: 'Capaian Kompetensi', icon: Target },
  { id: 'Akun', label: 'Akun', icon: CircleUserRound },
];
const roles = ['admin', 'super_admin', 'kepala_sekolah', 'operator', 'guru', 'wali_kelas', 'guru_bk'];
const domain = '@smpialwasi-maros.sch.id';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const activateNotifications = async () => {
    if (notificationBusy) return;
    setNotificationBusy(true);
    try {
      await enablePushNotifications();
      window.alert('Notifikasi pengumuman aktif pada perangkat ini.');
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Notifikasi belum dapat diaktifkan.');
    } finally {
      setNotificationBusy(false);
    }
  };
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<MenuId>('Dashboard');
  const [drawer, setDrawer] = useState(false);
  const refs = useRefs(Boolean(user));

  const verify = useCallback(async (u: User | null) => {
    if (!u) { setUser(null); setName(''); setRole(''); return; }
    const mail = (u.email || '').toLowerCase();
    const verified = Boolean(u.email_confirmed_at || u.confirmed_at);
    if (!verified || !mail.endsWith(domain) || u.app_metadata?.provider !== 'email') {
      await supabase.auth.signOut();
      setUser(null);
      setError('Akses hanya untuk akun staf sekolah yang terverifikasi.');
      return;
    }
    const { data, error: profileError } = await supabase.from('profil').select('nama,peran').eq('id', u.id).maybeSingle();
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
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      await verify(data.session?.user || null);
      if (alive) setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => { if (alive) void verify(session?.user || null); }, 0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [verify]);

  async function login(event: React.FormEvent) {
    event.preventDefault(); setError('');
    const normalized = email.trim().toLowerCase();
    if (!normalized.endsWith(domain)) { setError('Gunakan email resmi sekolah (@smpialwasi-maros.sch.id).'); return; }
    setBusy(true);
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: normalized, password });
    if (loginError) setError(loginError.message === 'Invalid login credentials' ? 'Email atau password tidak sesuai.' : loginError.message);
    setBusy(false);
  }
  async function logout() { await supabase.auth.signOut(); setUser(null); setDrawer(false); setActive('Dashboard'); }
  const go = (id: string) => { setActive(id as MenuId); setDrawer(false); window.scrollTo({ top: 0 }); };

  if (authLoading) return <div className="center"><LoaderCircle className="spin" />Memeriksa sesi staf…</div>;
  if (!user) return (
    <main className="login-screen"><section className="login-card">
      <div className="brand-mark"><GraduationCap size={34} /></div>
      <p className="eyebrow">SMP ISLAM AL-WASI’</p><h1>SIMPATIK <span>for Report</span></h1>
      <p className="muted">Portal pengelolaan dan pencetakan rapor sekolah</p>
      <form onSubmit={login} className="login-form">
        <label>Email sekolah<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@smpialwasi-maros.sch.id" required autoComplete="username" /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Masukkan password" required autoComplete="current-password" /></label>
        {error && <p className="msg err"><AlertCircle size={16} />{error}</p>}
        <button className="btn-primary block" disabled={busy}>{busy ? 'Memproses…' : 'Masuk ke SIMPATIK for Report'}</button>
      </form>
      <p className="login-foot"><ShieldCheck size={15} /> Login staf sekolah · Akses dilindungi Supabase RLS</p>
    </section></main>
  );

  const current = menus.find(m => m.id === active);
  const title = active === 'Akun' ? 'Akun' : active;
  const subtitle = active === 'Akun' ? 'Profil staf' : current?.sub ?? '';

  let body;
  if (active === 'Dashboard') body = <Dashboard refs={refs} onGo={go} />;
  else if (active === 'Input Nilai') body = <InputNilai refs={refs} />;
  else if (active === 'Capaian Kompetensi') body = <CapaianKompetensi refs={refs} />;
  else if (active === 'Catatan Wali Kelas') body = <CatatanWali refs={refs} />;
  else if (active === 'Sampul Rapor') body = <ReportCover />;
  else if (active === 'Pengumuman') body = <AnnouncementsPage />;
  else if (active === 'Akun') body = (
    <div className="stack"><section className="card account">
      <span className="avatar-lg"><CircleUserRound size={44} /></span>
      <h2>{name}</h2><p className="muted">{user.email}</p>
      <span className="badge">{role.replaceAll('_', ' ')}</span>
      <button className="btn-outline block" onClick={() => void logout()}><LogOut size={20} /> Keluar dari akun</button>
    </section></div>
  );
  else body = (
    <section className="card coming"><span className="avatar-lg"><FileText size={32} /></span>
      <h2>{active}</h2>
      <p className="muted">Menu sudah disiapkan. Fitur ini akan dibangun setelah format rapor untuk modul ini diverifikasi.</p>
      <button className="btn-outline" onClick={() => go('Dashboard')}>Kembali ke Dashboard</button>
    </section>
  );

  return (
    <div className="shell">
      {drawer && <button className="scrim" aria-label="Tutup menu" onClick={() => setDrawer(false)} />}
      <aside className={'drawer' + (drawer ? ' open' : '')}>
        <div className="drawer-head">
          <span className="brand-mark mini"><GraduationCap size={24} /></span>
          <div><strong>SIMPATIK</strong><span>for Report</span></div>
          <button className="round-btn" onClick={() => setDrawer(false)} aria-label="Tutup"><X size={20} /></button>
        </div>
        <nav>{menus.map(m => { const Icon = m.icon; return (
          <button key={m.id} className={'nav-item' + (active === m.id ? ' selected' : '')} onClick={() => go(m.id)}><Icon size={20} /><span>{m.id}</span></button>
        ); })}</nav>
        <button className="nav-item logout" onClick={() => void logout()}><LogOut size={20} /><span>Keluar</span></button>
      </aside>

      <header className="topwrap"><div className="topcard">
        <button className="round-btn soft" onClick={() => setDrawer(true)} aria-label="Buka menu"><Menu size={24} /></button>
        {active !== 'Dashboard' && <button className="round-btn soft" onClick={() => go('Dashboard')} aria-label="Kembali"><ArrowLeft size={24} /></button>}
        <div className="titles"><h1>{title}</h1><span>{subtitle}</span></div>
        <button className="round-btn bell" onClick={() => void activateNotifications()} disabled={notificationBusy} aria-label="Aktifkan notifikasi" title="Aktifkan notifikasi"><Bell size={24} /></button>
      </div></header>

      <main className={'page' + (active === 'Sampul Rapor' ? ' wide' : '')}>{body}</main>

      <nav className="bottomnav" aria-label="Menu utama">
        {bottom.map(b => { const Icon = b.icon; return (
          <button key={b.id} className={active === b.id ? 'on' : ''} onClick={() => go(b.id)}><Icon size={28} /><span>{b.label}</span></button>
        ); })}
      </nav>
    </div>
  );
}

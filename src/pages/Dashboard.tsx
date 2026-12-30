import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Megaphone, RefreshCw, Users } from 'lucide-react';
import { publicSupabase, supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';
import './dashboard.css';

type Pupil = { id: number; nama: string; kelas_id: number | null };
type Score = { siswa_id: number | string; mapel: string; nilai: string | number | null };
type Capaian = { kelas_id: number; mapel_id: number; teks: string | null };

const LOGO = 'https://raw.githubusercontent.com/amdstudio27/Simpatik-SMP-Islam-Al-Wasi-/main/public/logo-alwasi.png';
const isNumber = (v: Score['nilai']) => /^\s*\d+(\.\d+)?\s*$/.test(String(v ?? ''));
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

async function loadScores(semester: string, tahun: string) {
  const all: Score[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('simpatik_nilai_rapor').select('siswa_id,mapel,nilai').eq('semester', semester).order('siswa_id').order('mapel').range(from, from + 999);
    if (tahun) q = q.eq('tahun_ajaran', tahun);
    const { data, error } = await q;
    if (error) throw error;
    all.push(...((data || []) as Score[]));
    if (!data || data.length < 1000) return all;
  }
}

export default function Dashboard({ refs, onGo }: { refs: Refs; onGo: (menu: string) => void }) {
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [capaian, setCapaian] = useState<Capaian[]>([]);
  const [me, setMe] = useState({ nama: '', peran: '' });
  const [news, setNews] = useState('');
  const [kelasId, setKelasId] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const semester = /2|genap/i.test(String(refs.semester)) ? '2' : '1';
  const tahun = String(refs.tahun || '').match(/\d{4}\/\d{4}/)?.[0] || '';

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [st, nilai] = await Promise.all([
        supabase.from('siswa').select('id,nama,kelas_id').eq('status', 'disetujui').limit(1000),
        loadScores(semester, tahun),
      ]);
      if (st.error) throw st.error;
      setPupils((st.data || []) as Pupil[]);
      setScores(nilai);
      if (refs.tahunId) {
        const cap = await supabase.from('capaian_kompetensi').select('kelas_id,mapel_id,teks').eq('tahun_ajaran_id', refs.tahunId).eq('semester', refs.semester).limit(1000);
        if (cap.error) throw cap.error;
        setCapaian((cap.data || []) as Capaian[]);
      }
    } catch (e) { setError(errText(e, 'Data dashboard gagal dimuat.')); }
    finally { setLoading(false); }
  }, [semester, tahun, refs.tahunId, refs.semester]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const profile = await supabase.from('profil').select('nama,peran').eq('id', data.user.id).maybeSingle();
      if (profile.data) setMe({ nama: String(profile.data.nama || ''), peran: String(profile.data.peran || '').replaceAll('_', ' ') });
    })();
    void (async () => {
      const { data } = await publicSupabase.from('pengumuman').select('judul').eq('status', 'terbit')
        .lte('diterbitkan_pada', new Date().toISOString()).order('diterbitkan_pada', { ascending: false }).limit(1);
      setNews(String(data?.[0]?.judul || ''));
    })();
  }, []);

  const mapelCount = new Set(scores.filter(s => isNumber(s.nilai)).map(s => s.mapel)).size;
  const byPupil = new Map<string, number[]>();
  scores.filter(s => isNumber(s.nilai)).forEach(s => {
    const key = String(s.siswa_id);
    byPupil.set(key, [...(byPupil.get(key) || []), Number(s.nilai)]);
  });
  const summary = (list: Pupil[]) => {
    const total = list.length * mapelCount;
    const filled = list.reduce((n, p) => n + (byPupil.get(String(p.id))?.length || 0), 0);
    return { filled, missing: Math.max(0, total - filled), percent: pct(filled, total) };
  };
  const classes = refs.kelas.map(k => ({ id: k.id, nama: 'Kelas ' + k.tingkat, list: pupils.filter(p => p.kelas_id === k.id) }));
  const selected = classes.find(c => c.id === kelasId) || classes[0];
  const ranking = (selected?.list || [])
    .map(p => { const v = byPupil.get(String(p.id)) || []; return { ...p, rata: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }; })
    .filter(p => p.rata > 0)
    .sort((a, b) => b.rata - a.rata || a.nama.localeCompare(b.nama));
  const all = summary(pupils);

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-brand">
          <img src={LOGO} alt="Logo SMP Islam Al-Wasi’" />
          <div><h2>E-RAPOR</h2><p>SMP Islam Al-Wasi’</p><small>Tahun Ajaran {refs.tahun || '-'} • Semester {semester === '1' ? 'Ganjil' : 'Genap'}</small></div>
        </div>
        <div className="home-welcome"><span>SELAMAT DATANG</span><strong>{me.nama || '…'}</strong><small>{me.peran}</small></div>
      </section>
      {(refs.error || error) && <p className="msg err">{refs.error || error}</p>}
      <section className="home-card">
        <div className="home-row"><b className="home-title"><Megaphone size={18} />Pengumuman</b><button onClick={() => onGo('Pengumuman')}>Lihat<ChevronRight size={16} /></button></div>
        <p className="home-mut">{news || 'Belum ada pengumuman.'}</p>
      </section>
      <section className="home-card home-count">
        <i><Users size={24} /></i><div><strong>{pupils.length}</strong><p className="home-mut">Siswa terdaftar di database</p></div>
      </section>
      <section className="home-card">
        <div className="home-row"><b>Progres Pengisian Nilai</b><button onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} />Muat ulang</button></div>
        <p className="home-big"><strong>{all.percent}%</strong> nilai terisi</p>
        <div className="home-track"><div style={{ width: all.percent + '%' }} /></div>
        <p className="home-mut"><Users size={14} /> {pupils.length} siswa • {all.filled} terisi • {all.missing} belum</p>
      </section>
      <h3>Perkembangan Rapor Setiap Kelas</h3>
      {classes.map(c => { const s = summary(c.list); return (
        <button key={c.id} className="home-card home-class" onClick={() => onGo('Input Nilai')}>
          <span className="home-row"><b>{c.nama}</b><em>{s.percent}%<ChevronRight size={16} /></em></span>
          <span className="home-track"><span style={{ width: s.percent + '%' }} /></span>
          <span className="home-mut">{s.filled} terisi • {s.missing} belum</span>
        </button>
      ); })}
      <h3>Progres Capaian Kompetensi</h3>
      {classes.map(c => {
        const terisi = new Set(capaian.filter(x => x.kelas_id === c.id && x.teks?.trim()).map(x => x.mapel_id));
        const n = refs.mapel.filter(m => terisi.has(m.id)).length;
        const persen = pct(n, refs.mapel.length);
        return (
          <button key={c.id} className="home-card home-class" onClick={() => onGo('Capaian Kompetensi')}>
            <span className="home-row"><b>{c.nama}</b><em>{persen}%<ChevronRight size={16} /></em></span>
            <span className="home-track"><span style={{ width: persen + '%' }} /></span>
            <span className="home-mut">{n}/{refs.mapel.length} mapel</span>
          </button>
        );
      })}
      <div className="home-row"><h3>Peringkat Siswa per Kelas</h3><span className="home-mut">{selected?.list.length || 0} siswa</span></div>
      <section className="home-card home-rank">
        <select value={selected?.id || 0} onChange={e => setKelasId(Number(e.target.value))} aria-label="Pilih kelas">
          {classes.map(c => <option key={c.id} value={c.id}>{c.nama}</option>)}
        </select>
        <ol>{ranking.map((p, i) => <li key={p.id}><i className={'r' + (i + 1)}>{i + 1}</i><span>{p.nama}</span><b>{Number(p.rata.toFixed(2))}</b></li>)}</ol>
      </section>
    </div>
  );
}

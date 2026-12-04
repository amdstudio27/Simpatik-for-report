import { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, ClipboardList, LoaderCircle, NotebookPen, RefreshCw, Target, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';

type Row = { id: number; nama: string; siswa: number; nilai: number; capaian: number; catatan: number };

export default function Dashboard({ refs, onGo }: { refs: Refs; onGo: (menu: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!refs.tahunId) return;
    setLoading(true); setError('');
    try {
      const base = { tahun_ajaran_id: refs.tahunId, semester: refs.semester };
      const [st, pn, cp, cw] = await Promise.all([
        supabase.from('siswa').select('id,kelas_id').eq('status', 'disetujui'),
        supabase.from('penilaian').select('id,kelas_id').eq('jenis_penilaian', 'Nilai Rapor').match(base),
        supabase.from('capaian_kompetensi').select('kelas_id,teks').match(base),
        supabase.from('catatan_wali_kelas').select('siswa_id').match(base),
      ]);
      const failed = st.error || pn.error || cp.error || cw.error;
      if (failed) throw failed;
      const students = (st.data || []) as { id: number; kelas_id: number | null }[];
      const heads = (pn.data || []) as { id: number; kelas_id: number | null }[];
      const capaian = (cp.data || []) as { kelas_id: number; teks: string }[];
      const catatan = new Set(((cw.data || []) as { siswa_id: number }[]).map(r => r.siswa_id));
      const result: Row[] = [];
      for (const k of refs.kelas) {
        const ids = heads.filter(h => h.kelas_id === k.id).map(h => h.id);
        let nilai = 0;
        if (ids.length) {
          const c = await supabase.from('penilaian_siswa').select('id', { count: 'exact', head: true }).in('penilaian_id', ids).not('skor', 'is', null);
          if (c.error) throw c.error;
          nilai = c.count ?? 0;
        }
        const pupils = students.filter(s => s.kelas_id === k.id);
        result.push({
          id: k.id, nama: 'Kelas ' + k.tingkat, siswa: pupils.length, nilai,
          capaian: capaian.filter(c => c.kelas_id === k.id && c.teks.trim() !== '').length,
          catatan: pupils.filter(s => catatan.has(s.id)).length,
        });
      }
      setRows(result);
    } catch (e) { setError(errText(e, 'Data dashboard gagal dimuat.')); }
    finally { setLoading(false); }
  }, [refs.tahunId, refs.semester, refs.kelas]);

  useEffect(() => { void load(); }, [load]);

  const totalStudents = rows.reduce((n, r) => n + r.siswa, 0);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const mapelCount = refs.mapel.length;

  return (
    <div className="stack">
      <section className="hero">
        <p>Selamat datang</p>
        <h2>SIMPATIK for Report</h2>
        <span>Rapor Semester {refs.semester} · {refs.tahun || 'Tahun ajaran belum diatur'}</span>
      </section>
      {refs.error && <p className="msg err">{refs.error}</p>}
      <div className="shortcuts">
        <button onClick={() => onGo('Input Nilai')}><ClipboardList size={22} />Input Nilai</button>
        <button onClick={() => onGo('Capaian Kompetensi')}><Target size={22} />Capaian</button>
        <button onClick={() => onGo('Catatan Wali Kelas')}><NotebookPen size={22} />Catatan</button>
      </div>
      <div className="stats">
        <article><Users size={20} /><strong>{totalStudents}</strong><span>Siswa aktif</span></article>
        <article><BookOpenCheck size={20} /><strong>{mapelCount}</strong><span>Mata pelajaran</span></article>
      </div>
      <section className="card">
        <div className="list-head"><strong>Progres pengisian rapor</strong>
          <button className="link-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={18} /></button></div>
        {error && <p className="msg err">{error}</p>}
        {loading && !rows.length ? <div className="empty"><LoaderCircle className="spin" /> Memuat…</div> : rows.map(r => (
          <div className="prog" key={r.id}>
            <div className="prog-title"><b>{r.nama}</b><small>{r.siswa} siswa</small></div>
            {([['Nilai', r.nilai, r.siswa * mapelCount], ['Capaian', r.capaian, mapelCount], ['Catatan wali', r.catatan, r.siswa]] as const).map(([label, a, b]) => (
              <div key={label} className="bar-row"><span>{label}</span>
                <div className="track"><div className="fill" style={{ width: pct(a, b) + '%' }} /></div><em>{pct(a, b)}%</em></div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}

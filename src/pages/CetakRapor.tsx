import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';

type Pupil = { id: number; kelas_id: number | null };
type Score = { siswa_id: number | string; mapel: string; nilai: string | number | null };

const LEVELS = [
  { tingkat: 7, nama: 'Kelas VII', sebutan: 'Tujuh' },
  { tingkat: 8, nama: 'Kelas VIII', sebutan: 'Delapan' },
  { tingkat: 9, nama: 'Kelas IX', sebutan: 'Sembilan' },
];
const isNumber = (v: Score['nilai']) => /^\s*\d+(\.\d+)?\s*$/.test(String(v ?? ''));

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

export default function CetakRapor({ refs }: { refs: Refs }) {
  const [data, setData] = useState<{ pupils: Pupil[]; scores: Score[] } | null>(null);
  const [error, setError] = useState('');
  const semester = refs.semester === 'Genap' ? '2' : '1';
  const tahun = refs.tahun.match(/\d{4}\/\d{4}/)?.[0] || '';

  useEffect(() => {
    if (!refs.ready) return;
    let alive = true;
    (async () => {
      try {
        const [st, scores] = await Promise.all([
          supabase.from('siswa').select('id,kelas_id').eq('status', 'disetujui').limit(1000),
          loadScores(semester, tahun),
        ]);
        if (st.error) throw st.error;
        if (alive) setData({ pupils: (st.data || []) as Pupil[], scores });
      } catch (e) {
        if (alive) setError(errText(e, 'Progres rapor gagal dimuat.'));
      }
    })();
    return () => { alive = false; };
  }, [refs.ready, semester, tahun]);

  const scores = (data?.scores || []).filter(s => isNumber(s.nilai));
  const mapelCount = new Set(scores.map(s => s.mapel)).size;
  const filledBy = new Map<string, number>();
  scores.forEach(s => filledBy.set(String(s.siswa_id), (filledBy.get(String(s.siswa_id)) || 0) + 1));

  return (
    <div className="stack">
      {(refs.error || error) && <p className="msg err">{refs.error || error}</p>}
      <section className="card" style={{ padding: '4px 16px' }}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {LEVELS.map((level, index) => {
            const ids = new Set(refs.kelas.filter(k => Number(k.tingkat) === level.tingkat).map(k => k.id));
            const list = (data?.pupils || []).filter(p => p.kelas_id !== null && ids.has(p.kelas_id));
            const total = list.length * mapelCount;
            const filled = list.reduce((n, p) => n + (filledBy.get(String(p.id)) || 0), 0);
            const percent = total ? Math.min(100, Math.round((filled / total) * 100)) : 0;
            return (
              <li key={level.tingkat} style={{ padding: '14px 0', borderTop: index ? '1px solid rgba(128,128,128,0.2)' : 'none' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <b>{level.nama} ({level.sebutan})</b>
                    <div className="muted" style={{ fontSize: 12 }}>{data ? list.length + ' siswa' : 'Memuat'}</div>
                  </div>
                  <strong style={{ fontSize: 22 }}>{data ? percent + '%' : '…'}</strong>
                </div>
                <div style={{ height: 6, borderRadius: 3, marginTop: 8, background: 'rgba(128,128,128,0.25)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: percent + '%', background: '#16a34a' }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

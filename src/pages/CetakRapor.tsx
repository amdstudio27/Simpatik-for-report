import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';
import RaporCetak, { type RaporSiswa } from '../components/RaporCetak';

type Pupil = { id: number; nama: string | null; kelas_id: number | null };
type Score = { siswa_id: number | string; mapel: string; nilai: string | number | null };
type Note = { siswa_id: number; catatan: string | null; nomor: number[] | null; sakit: number; izin: number; alpa: number };
type Capaian = { kelas_id: number; mapel_id: number; teks: string | null };

const LEVELS = [
  { tingkat: 7, nama: 'Kelas VII', sebutan: 'Tujuh' },
  { tingkat: 8, nama: 'Kelas VIII', sebutan: 'Delapan' },
  { tingkat: 9, nama: 'Kelas IX', sebutan: 'Sembilan' },
];
// Sama dengan daftar siswa tidak aktif pada Sampul Rapor.
const INACTIVE_IDS = new Set([71, 121, 125]);
const isNumber = (v: Score['nilai']) => /^\s*\d+(\.\d+)?\s*$/.test(String(v ?? ''));
const card = { padding: '10px 14px' } as const;
const small = { fontSize: 11 } as const;
const track = { height: 6, borderRadius: 3, marginTop: 8, background: 'rgba(128,128,128,0.25)', overflow: 'hidden' } as const;
const rowButton = { display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: 'none', border: 0, padding: 0, textAlign: 'left', color: 'inherit', font: 'inherit', fontSize: 14, lineHeight: 1.35, cursor: 'pointer' } as const;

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
  const [data, setData] = useState<{ pupils: Pupil[]; scores: Score[]; notes: Note[]; capaian: Capaian[] } | null>(null);
  const [error, setError] = useState('');
  const [tingkat, setTingkat] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [printList, setPrintList] = useState<RaporSiswa[] | null>(null);
  const semester = refs.semester === 'Genap' ? '2' : '1';
  const tahun = refs.tahun.match(/\d{4}\/\d{4}/)?.[0] || '';

  useEffect(() => {
    if (!refs.ready || !refs.tahunId) return;
    const tahunId = refs.tahunId;
    let alive = true;
    (async () => {
      try {
        const [st, scores, notes, cap] = await Promise.all([
          supabase.from('siswa').select('id,nama,kelas_id').eq('status', 'disetujui').order('nama').limit(1000),
          loadScores(semester, tahun),
          supabase.from('catatan_wali_kelas').select('siswa_id,catatan,nomor,sakit,izin,alpa').eq('tahun_ajaran_id', tahunId).eq('semester', refs.semester).limit(1000),
          supabase.from('capaian_kompetensi').select('kelas_id,mapel_id,teks').eq('tahun_ajaran_id', tahunId).eq('semester', refs.semester).limit(1000),
        ]);
        const failure = st.error || notes.error || cap.error;
        if (failure) throw failure;
        if (alive) setData({ pupils: ((st.data || []) as Pupil[]).filter(p => !INACTIVE_IDS.has(p.id)), scores, notes: (notes.data || []) as Note[], capaian: (cap.data || []) as Capaian[] });
      } catch (e) {
        if (alive) setError(errText(e, 'Progres rapor gagal dimuat.'));
      }
    })();
    return () => { alive = false; };
  }, [refs.ready, refs.tahunId, refs.semester, semester, tahun]);

  const scores = (data?.scores || []).filter(s => isNumber(s.nilai));
  const mapel = [...new Set(scores.map(s => s.mapel))];

  const summary = (level: number) => {
    const ids = new Set(refs.kelas.filter(k => Number(k.tingkat) === level).map(k => k.id));
    const students = (data?.pupils || []).filter(p => p.kelas_id !== null && ids.has(p.kelas_id)).map(p => {
      const own = scores.filter(s => String(s.siswa_id) === String(p.id));
      const note = data?.notes.find(n => n.siswa_id === p.id);
      const missing = mapel.length - new Set(own.map(s => s.mapel)).size;
      const filled = new Set((data?.capaian || []).filter(c => c.kelas_id === p.kelas_id && c.teks?.trim()).map(c => c.mapel_id));
      const noCapaian = refs.mapel.filter(m => !filled.has(m.id)).length;
      const reasons: string[] = [];
      if (!mapel.length) reasons.push('nilai belum diisi');
      else if (missing > 0) reasons.push(missing + ' nilai mapel belum diisi');
      if (noCapaian) reasons.push(noCapaian + ' capaian mapel belum diisi');
      // Kehadiran dianggap terisi setelah disimpan, termasuk jika angkanya 0.
      if (!note) reasons.push('kehadiran belum diisi');
      if (!note?.nomor?.length) reasons.push('catatan wali kelas belum diisi');
      return { ...p, own, note, reasons };
    });
    const done = students.filter(s => !s.reasons.length).length;
    return { students, done, percent: students.length ? Math.round((done / students.length) * 100) : 0 };
  };

  const level = LEVELS.find(l => l.tingkat === tingkat);
  const detail = level ? summary(level.tingkat) : null;
  const message = (refs.error || error) && <p className="msg err">{refs.error || error}</p>;

  if (!data) return <div className="stack">{message || <p className="muted">Memuat progres rapor…</p>}</div>;

  if (!level || !detail) return (
    <div className="stack" style={{ gap: 8 }}>
      {message}
      {LEVELS.map(l => {
        const s = summary(l.tingkat);
        return (
          <section key={l.tingkat} className="card" style={card}>
            <button type="button" style={rowButton} onClick={() => { setTingkat(l.tingkat); setOpenId(null); window.scrollTo({ top: 0 }); }}>
              <span><b>{l.nama} ({l.sebutan})</b><br /><span className="muted" style={small}>{s.done} dari {s.students.length} siswa selesai</span></span>
              <strong style={{ fontSize: 18 }}>{s.percent}% ›</strong>
            </button>
            <div style={track}><div style={{ height: '100%', width: s.percent + '%', background: '#1d4ed8' }} /></div>
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="stack" style={{ gap: 8 }}>
      {message}
      <section className="card" style={card}>
        <button type="button" style={rowButton} aria-label="Kembali ke semua kelas" onClick={() => setTingkat(null)}>
          <b>‹ Progres pengisian rapor {level.nama}</b>
          <strong style={{ fontSize: 22, color: '#1d4ed8' }}>{detail.percent}%</strong>
        </button>
        <div style={track}><div style={{ height: '100%', width: detail.percent + '%', background: '#1d4ed8' }} /></div>
        <p style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '8px 0 0', fontSize: 12 }}>
          <span style={{ color: '#16a34a' }}>{detail.done} selesai</span>
          <span style={{ color: '#d97706' }}>{detail.students.length - detail.done} belum selesai</span>
          <span className="muted">{detail.students.length} siswa</span>
        </p>
      </section>
      <button type="button" className="btn-primary block" disabled={!detail.students.length || Boolean(printList)} onClick={() => setPrintList(detail.students)}>Cetak semua rapor kelas {level.tingkat}</button>
      {printList && <RaporCetak students={printList} tingkat={level.tingkat} refs={refs} onDone={() => setPrintList(null)} />}
      <b style={{ fontSize: 14 }}>Pratinjau per siswa</b>
      {detail.students.map((s, i) => (
        <section key={s.id} className="card" style={card}>
          <button type="button" style={rowButton} aria-expanded={openId === s.id} onClick={() => setOpenId(openId === s.id ? null : s.id)}>
            <span className="muted" style={{ ...small, minWidth: 18 }}>{i + 1}</span>
            <span style={{ flex: 1 }}>
              <b>{s.nama || 'Nama belum diisi'}</b>
              <span className="muted" style={{ ...small, display: 'block' }}>{s.reasons.length ? 'Belum selesai · ' + s.reasons.join(', ') : 'Selesai'}</span>
            </span>
            <span style={{ color: s.reasons.length ? '#d97706' : '#16a34a' }}>{s.reasons.length ? '!' : '✓'}</span>
            <span className="muted">{openId === s.id ? '⌄' : '›'}</span>
          </button>
          {openId === s.id && (
            <div style={{ marginTop: 8, fontSize: 13 }}>
              {s.own.map(n => (
                <div key={n.mapel} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>{n.mapel}</span><b>{n.nilai}</b></div>
              ))}
              <p className="muted">Sakit {s.note?.sakit ?? '-'} · Izin {s.note?.izin ?? '-'} · Tanpa keterangan {s.note?.alpa ?? '-'}</p>
              <p>{s.note?.catatan || 'Belum ada catatan wali kelas.'}</p>
              <button type="button" className="btn-outline block" disabled={Boolean(printList)} onClick={() => setPrintList([s])}>Cetak rapor siswa ini</button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

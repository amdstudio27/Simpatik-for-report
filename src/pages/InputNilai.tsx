import { useEffect, useState } from 'react';
import { ClipboardList, LoaderCircle, RefreshCw, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { errText, type Refs } from '../lib/refs';
import { Field, Msg, noNotice, type Notice } from '../components/ui';
import './inputNilai.css';

type Student = { id: number; nama: string; is_tahfiz: boolean | null };
type Row = { siswa_id: number; nilai: string | null; semester: string; tahun_ajaran: string };
type Scores = Record<number, string>;

// Nama mapel harus sama persis dengan isi tabel simpatik_nilai_rapor.
const MAPEL = [
  'Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila dan Kewarganegaraan', 'Bahasa Indonesia', 'Matematika',
  'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Bahasa Inggris', 'Seni Budaya', 'Pendidikan Jasmani, Olahraga dan Kesehatan',
  'Prakarya', 'TIK', 'Bahasa Daerah', 'Baca Tulis Al-Qur\'an', 'Bahasa Arab', 'Dirasah Islamiyah', 'Tahsin',
  'Bacaan Sholat, Doa dan Zikir', 'Tahfiz',
];

// Rentang KKM: tingkat kelas -> semester.
const KKM: Record<number, Record<'1' | '2', { aktif: string; tahfiz: string }>> = {
  7: { '1': { aktif: '80-90', tahfiz: '80-85' }, '2': { aktif: '85-90', tahfiz: '85-87' } },
  8: { '1': { aktif: '83-90', tahfiz: '85-88' }, '2': { aktif: '84-90', tahfiz: '85-88' } },
  9: { '1': { aktif: '85-92', tahfiz: '85-90' }, '2': { aktif: '85-92', tahfiz: '85-90' } },
};
const TINGKAT: Record<number, string> = { 7: 'VII (Tujuh)', 8: 'VIII (Delapan)', 9: 'IX (Sembilan)' };

function previousYear(tahun: string) {
  const [a, b] = tahun.split('/').map(Number);
  return a && b ? (a - 1) + '/' + (b - 1) : '';
}

export default function InputNilai({ refs }: { refs: Refs }) {
  const [kelasId, setKelasId] = useState('');
  const [mapel, setMapel] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [scores, setScores] = useState<Scores>({});
  const [saved, setSaved] = useState<Scores>({});
  const [previous, setPrevious] = useState<Scores>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(noNotice);
  const [tick, setTick] = useState(0);

  // Semester mengikuti pengaturan sekolah.
  const semester: '1' | '2' = refs.semester === 'Genap' ? '2' : '1';
  const prevSemester = semester === '1' ? '2' : '1';
  const prevYear = semester === '1' ? previousYear(refs.tahun) : refs.tahun;
  const kelas = refs.kelas.find(k => String(k.id) === kelasId);
  const kkm = kelas ? KKM[kelas.tingkat]?.[semester] : undefined;
  const chosen = Boolean(kelasId && mapel && refs.tahun);

  useEffect(() => {
    if (!kelasId || !mapel || !refs.tahun) return;
    let alive = true;
    (async () => {
      setLoading(true); setNotice(noNotice); setStudents([]); setScores({}); setSaved({}); setPrevious({});
      const stu = await supabase.from('siswa').select('id,nama,is_tahfiz')
        .eq('status', 'disetujui').eq('kelas_id', Number(kelasId)).order('nama');
      const list = (stu.data || []) as Student[];
      const rows = list.length
        ? await supabase.from('simpatik_nilai_rapor').select('siswa_id,nilai,semester,tahun_ajaran')
          .eq('mapel', mapel).in('siswa_id', list.map(s => s.id)).in('tahun_ajaran', [refs.tahun, prevYear])
        : null;
      if (!alive) return;
      const failure = stu.error || rows?.error;
      if (failure) { setNotice({ kind: 'err', text: errText(failure) }); setLoading(false); return; }
      const now: Scores = {};
      const before: Scores = {};
      ((rows?.data || []) as Row[]).forEach(r => {
        if (r.tahun_ajaran === refs.tahun && r.semester === semester) now[r.siswa_id] = r.nilai ?? '';
        if (r.tahun_ajaran === prevYear && r.semester === prevSemester) before[r.siswa_id] = r.nilai ?? '';
      });
      setStudents(list); setScores(now); setSaved(now); setPrevious(before); setLoading(false);
    })();
    return () => { alive = false; };
  }, [kelasId, mapel, refs.tahun, semester, prevSemester, prevYear, tick]);

  async function save() {
    const entries: { siswa_id: number; mapel: string; semester: string; tahun_ajaran: string; nilai: string; updated_at: string }[] = [];
    for (const s of students) {
      const raw = (scores[s.id] ?? '').trim().replace(',', '.');
      if (raw === (saved[s.id] ?? '')) continue;
      const n = Number(raw);
      if (raw !== '' && (!Number.isFinite(n) || n < 0 || n > 100)) { setNotice({ kind: 'err', text: 'Nilai ' + s.nama + ' harus antara 0 dan 100.' }); return; }
      entries.push({ siswa_id: s.id, mapel, semester, tahun_ajaran: refs.tahun, nilai: raw, updated_at: new Date().toISOString() });
    }
    if (!entries.length) { setNotice({ kind: 'ok', text: 'Tidak ada nilai yang berubah.' }); return; }
    setSaving(true); setNotice(noNotice);
    const { error } = await supabase.from('simpatik_nilai_rapor').upsert(entries, { onConflict: 'siswa_id,mapel,semester,tahun_ajaran' });
    if (error) setNotice({ kind: 'err', text: errText(error, 'Nilai gagal disimpan.') });
    else {
      setSaved(p => { const next = { ...p }; entries.forEach(e => { next[e.siswa_id] = e.nilai; }); return next; });
      setNotice({ kind: 'ok', text: entries.length + ' nilai ' + mapel + ' berhasil disimpan.' });
    }
    setSaving(false);
  }

  const groups = [
    { title: 'Siswa Aktif', range: kkm?.aktif, list: students.filter(s => !s.is_tahfiz) },
    { title: 'Siswa Tahfiz', range: kkm?.tahfiz, list: students.filter(s => s.is_tahfiz) },
  ];

  return (
    <div className="stack nilai">
      <div className="toolrow">
        <span className="tool-ico"><ClipboardList size={22} /></span>
        <p>Input nilai per mata pelajaran</p>
        <button className="link-btn" onClick={() => setTick(n => n + 1)}><RefreshCw size={19} /> Muat ulang</button>
      </div>
      {refs.error && <p className="msg err">{refs.error}</p>}
      <section className="card">
        <Field label="Kelas">
          <select value={kelasId} onChange={e => setKelasId(e.target.value)} disabled={saving}>
            <option value="">— Pilih Kelas —</option>
            {refs.kelas.map(k => <option key={k.id} value={k.id}>{k.tingkat}</option>)}
          </select>
        </Field>
        <Field label="Mata Pelajaran">
          <select value={mapel} onChange={e => setMapel(e.target.value)} disabled={saving}>
            <option value="">— Pilih Mapel —</option>
            {MAPEL.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
      </section>
      {chosen && kelas && kkm && (
        <p className="nilai-kkm">
          KKM kelas {TINGKAT[kelas.tingkat]} pada semester {refs.semester.toLowerCase()} adalah:<br />
          Siswa Aktif : <b>{kkm.aktif}</b><br />
          Siswa Tahfiz : <b>{kkm.tahfiz}</b>
        </p>
      )}
      {chosen && loading && <section className="card"><div className="empty"><LoaderCircle className="spin" /> Memuat siswa…</div></section>}
      {chosen && !loading && groups.map(g => g.list.length > 0 && (
        <section className="card" key={g.title}>
          <h2 className="nilai-judul">{g.title}</h2>
          <div className="nilai-head"><span>SISWA</span><span>SEM. LALU</span><span>NILAI</span></div>
          <ul className="nilai-list">
            {g.list.map(s => (
              <li className="nilai-row" key={s.id}>
                <div><b>{s.nama}</b></div>
                <span className="nilai-lalu">{previous[s.id] || '-'}</span>
                <input inputMode="decimal" aria-label={'Nilai ' + s.nama} placeholder={g.range} value={scores[s.id] ?? ''}
                  onChange={e => setScores(p => ({ ...p, [s.id]: e.target.value }))} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {chosen && !loading && !students.length && <section className="card"><div className="empty">Belum ada siswa di kelas ini.</div></section>}
      <Msg notice={notice} />
      {chosen && (
        <button className="btn-primary block" onClick={() => void save()} disabled={saving || loading || !students.length}>
          {saving ? <LoaderCircle className="spin" size={20} /> : <Save size={20} />} Simpan Nilai
        </button>
      )}
    </div>
  );
}

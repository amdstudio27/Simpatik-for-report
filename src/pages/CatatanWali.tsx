import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, LoaderCircle, Save, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { currentUserId, errText, kelasLabel, type Refs } from '../lib/refs';
import { Field, Msg, noNotice, type Notice } from '../components/ui';

const NOTES = [
  'Selalu berusaha untuk mematuhi tata tertib sekolah dan patuh terhadap Guru.',
  'Selalu berusaha untuk mandiri dan tepat waktu dalam mengerjakan tugas.',
  'Mempunyai kemampuan dan motivasi yang tinggi untuk menggunakan waktu secara efisien.',
  'Diharapkan merubah penampilannya menjadi lebih rapi. Seperti tentang potong rambut dan cara berpakaian.',
  'Masih perlu memperbanyak teman bergaul dan teman diskusi, kurangi aktifitas menyendiri.',
  'Diharapkan dapat meningkatkan komitmennya untuk lebih serius saat mengerjakan tugas dan tidak mudah menyerah.',
];

function buildCatatan(nama: string, nomor: number[]) {
  if (!nomor.length) return '';
  const parts = [...nomor].sort((a, b) => a - b).map(n => {
    const t = NOTES[n - 1].replace(/\.$/, '');
    return t.charAt(0).toLowerCase() + t.slice(1);
  });
  return 'Ananda ' + nama + ' ' + parts.join(' dan ') + '.';
}

type Student = { id: number; nama: string };
type Count = 'sakit' | 'izin' | 'alpa';
type Draft = { sakit: string; izin: string; alpa: string; nomor: number[] };
const blank: Draft = { sakit: '0', izin: '0', alpa: '0', nomor: [] };

export default function CatatanWali({ refs }: { refs: Refs }) {
  const [kelasId, setKelasId] = useState('');
  const [query, setQuery] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(noNotice);

  useEffect(() => { if (!kelasId && refs.kelas[0]) setKelasId(String(refs.kelas[0].id)); }, [refs.kelas, kelasId]);

  useEffect(() => {
    if (!kelasId || !refs.tahunId) return;
    let alive = true;
    (async () => {
      setLoading(true); setNotice(noNotice);
      const stu = await supabase.from('siswa').select('id,nama').eq('status', 'disetujui').eq('kelas_id', Number(kelasId)).order('nama');
      if (stu.error) { if (alive) { setNotice({ kind: 'err', text: errText(stu.error) }); setLoading(false); } return; }
      const list = (stu.data || []) as Student[];
      const rows = list.length ? await supabase.from('catatan_wali_kelas').select('siswa_id,sakit,izin,alpa,nomor')
        .eq('tahun_ajaran_id', refs.tahunId).eq('semester', refs.semester).in('siswa_id', list.map(s => s.id)) : null;
      const d: Record<number, Draft> = {}; const done = new Set<number>();
      ((rows?.data || []) as { siswa_id: number; sakit: number; izin: number; alpa: number; nomor: number[] }[]).forEach(r => {
        done.add(r.siswa_id);
        d[r.siswa_id] = { sakit: String(r.sakit), izin: String(r.izin), alpa: String(r.alpa), nomor: r.nomor || [] };
      });
      if (!alive) return;
      setStudents(list); setDrafts(d); setSaved(done); setLoading(false);
    })();
    return () => { alive = false; };
  }, [kelasId, refs.tahunId, refs.semester]);

  const kelas = refs.kelas.find(k => String(k.id) === kelasId);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? students.filter(s => s.nama.toLowerCase().includes(q)) : students;
  }, [students, query]);

  const get = (id: number): Draft => drafts[id] ?? blank;
  const update = (id: number, fn: (d: Draft) => Draft) => setDrafts(prev => ({ ...prev, [id]: fn(prev[id] ?? blank) }));
  const setCount = (id: number, key: Count, value: string) => update(id, d => ({ ...d, [key]: value }));
  const toggleNo = (id: number, n: number) => update(id, d => ({
    ...d, nomor: d.nomor.includes(n) ? d.nomor.filter(x => x !== n) : [...d.nomor, n],
  }));
  const toggleOpen = (id: number) => setOpen(prev => { const s = new Set(prev); if (s.has(id)) s.delete(id); else s.add(id); return s; });

  async function save(s: Student) {
    if (!refs.tahunId) return;
    const d = get(s.id);
    const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
    setSavingId(s.id); setNotice(noNotice);
    try {
      const res = await supabase.from('catatan_wali_kelas').upsert({
        siswa_id: s.id, tahun_ajaran_id: refs.tahunId, semester: refs.semester,
        sakit: num(d.sakit), izin: num(d.izin), alpa: num(d.alpa), nomor: [...d.nomor].sort((a, b) => a - b),
        catatan: buildCatatan(s.nama, d.nomor), updated_by: await currentUserId(), updated_at: new Date().toISOString(),
      }, { onConflict: 'siswa_id,tahun_ajaran_id,semester' });
      if (res.error) throw res.error;
      setSaved(prev => new Set(prev).add(s.id));
      setNotice({ kind: 'ok', text: 'Catatan ' + s.nama + ' tersimpan.' });
    } catch (e) {
      setNotice({ kind: 'err', text: errText(e, 'Catatan gagal disimpan.') });
    } finally { setSavingId(null); }
  }

  const counts: [Count, string][] = [['sakit', 'Sakit'], ['izin', 'Izin'], ['alpa', 'Tanpa Ket.']];

  return (
    <div className="stack">
      {refs.error && <p className="msg err">{refs.error}</p>}
      <section className="card">
        <Field label="Kelas">
          <select value={kelasId} onChange={e => setKelasId(e.target.value)}>
            {refs.kelas.map(k => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
          </select>
        </Field>
        <Field label="Cari siswa">
          <span className="search"><Search size={20} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Nama siswa..." /></span>
        </Field>
      </section>
      <p className="count-line">{students.length} siswa • {kelas ? kelasLabel(kelas) : ''}</p>
      <Msg notice={notice} />
      {loading ? <div className="empty"><LoaderCircle className="spin" /> Memuat siswa…</div> : shown.map(s => {
        const d = get(s.id); const expanded = open.has(s.id); const text = buildCatatan(s.nama, d.nomor);
        return (
          <article className="card" key={s.id}>
            <div className="student-head">
              <div><h3>{s.nama}</h3><small>{kelas ? kelasLabel(kelas) : ''}</small></div>
              {saved.has(s.id) && <span className="badge">TERISI</span>}
            </div>
            <div className="trio">
              {counts.map(([k, label]) => (
                <label key={k}><span>{label}</span>
                  <input type="number" min={0} inputMode="numeric" value={d[k]} onChange={e => setCount(s.id, k, e.target.value)} /></label>
              ))}
            </div>
            <p className="sub">Klik nomor catatan (1–6)</p>
            <div className="chips">
              {NOTES.map((_, i) => <button key={i} type="button" className={'chip' + (d.nomor.includes(i + 1) ? ' on' : '')} onClick={() => toggleNo(s.id, i + 1)}>{i + 1}</button>)}
            </div>
            <p className="sub">Nomor dipilih: <b className="accent">{[...d.nomor].sort((a, b) => a - b).join(', ') || '-'}</b></p>
            <button type="button" className="link-btn left" onClick={() => toggleOpen(s.id)}>
              {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />} {expanded ? 'Sembunyikan daftar nomor' : 'Lihat daftar nomor'}
            </button>
            {expanded && <ol className="notes">{NOTES.map((n, i) => <li key={i}><i>{i + 1}</i><span>{n}</span></li>)}</ol>}
            {text && <p className="info-box big">{text}</p>}
            <button className="btn-primary" onClick={() => void save(s)} disabled={savingId === s.id}>
              {savingId === s.id ? <LoaderCircle className="spin" size={20} /> : <Save size={20} />} Simpan
            </button>
          </article>
        );
      })}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { ClipboardList, LoaderCircle, RefreshCw, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { errText, kelasLabel, type Refs } from '../lib/refs';
import { Field, Msg, noNotice, type Notice } from '../components/ui';

type Student = { id: number; nama: string; nis: string | null; nisn: string | null };

export default function InputNilai({ refs }: { refs: Refs }) {
  const [kelasId, setKelasId] = useState('');
  const [mapelId, setMapelId] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [scores, setScores] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(noNotice);
  const [tick, setTick] = useState(0);

  useEffect(() => { if (!kelasId && refs.kelas[0]) setKelasId(String(refs.kelas[0].id)); }, [refs.kelas, kelasId]);
  useEffect(() => { if (!mapelId && refs.mapel[0]) setMapelId(String(refs.mapel[0].id)); }, [refs.mapel, mapelId]);

  useEffect(() => {
    if (!kelasId || !mapelId || !refs.tahunId) return;
    let alive = true;
    (async () => {
      setLoading(true); setNotice(noNotice);
      const stu = await supabase.from('siswa').select('id,nama,nis,nisn')
        .eq('status', 'disetujui').eq('kelas_id', Number(kelasId)).order('nama');
      if (stu.error) { if (alive) { setNotice({ kind: 'err', text: errText(stu.error) }); setLoading(false); } return; }
      const head = await supabase.from('penilaian').select('id').match({
        kelas_id: Number(kelasId), mapel_id: Number(mapelId), tahun_ajaran_id: refs.tahunId,
        semester: refs.semester, jenis_penilaian: 'Nilai Rapor',
      }).maybeSingle();
      const next: Record<number, string> = {};
      if (head.data?.id) {
        const rows = await supabase.from('penilaian_siswa').select('siswa_id,skor').eq('penilaian_id', head.data.id);
        ((rows.data || []) as { siswa_id: number; skor: number | null }[])
          .forEach(r => { if (r.skor !== null) next[r.siswa_id] = String(r.skor); });
      }
      if (!alive) return;
      setStudents((stu.data || []) as Student[]); setScores(next); setLoading(false);
    })();
    return () => { alive = false; };
  }, [kelasId, mapelId, refs.tahunId, refs.semester, tick]);

  const mapelName = refs.mapel.find(m => String(m.id) === mapelId)?.nama ?? '';
  const filled = useMemo(() => students.filter(s => (scores[s.id] ?? '').trim() !== '').length, [students, scores]);

  async function save() {
    if (!refs.tahunId) return;
    const entries: { siswa_id: number; skor: number }[] = [];
    const cleared: number[] = [];
    for (const s of students) {
      const raw = (scores[s.id] ?? '').trim().replace(',', '.');
      if (raw === '') { cleared.push(s.id); continue; }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 100) { setNotice({ kind: 'err', text: 'Nilai ' + s.nama + ' harus antara 0 dan 100.' }); return; }
      entries.push({ siswa_id: s.id, skor: n });
    }
    setSaving(true); setNotice(noNotice);
    try {
      const key = {
        kelas_id: Number(kelasId), mapel_id: Number(mapelId), tahun_ajaran_id: refs.tahunId,
        semester: refs.semester, jenis_penilaian: 'Nilai Rapor',
      };
      let id: number | null = (await supabase.from('penilaian').select('id').match(key).maybeSingle()).data?.id ?? null;
      if (!id) {
        const created = await supabase.from('penilaian')
          .insert({ ...key, tanggal: new Date().toISOString().slice(0, 10) }).select('id').single();
        id = created.data?.id ?? (await supabase.from('penilaian').select('id').match(key).maybeSingle()).data?.id ?? null;
        if (!id) throw created.error ?? new Error('Data penilaian gagal dibuat.');
      }
      if (entries.length) {
        const up = await supabase.from('penilaian_siswa')
          .upsert(entries.map(e => ({ penilaian_id: id, ...e })), { onConflict: 'penilaian_id,siswa_id' });
        if (up.error) throw up.error;
      }
      if (cleared.length) {
        const del = await supabase.from('penilaian_siswa').delete().eq('penilaian_id', id).in('siswa_id', cleared);
        if (del.error) throw del.error;
      }
      setNotice({ kind: 'ok', text: entries.length + ' nilai ' + mapelName + ' berhasil disimpan.' });
    } catch (e) {
      setNotice({ kind: 'err', text: errText(e, 'Nilai gagal disimpan.') });
    } finally { setSaving(false); }
  }

  return (
    <div className="stack">
      <div className="toolrow">
        <span className="tool-ico"><ClipboardList size={22} /></span>
        <p>Input nilai per mata pelajaran</p>
        <button className="link-btn" onClick={() => setTick(n => n + 1)}><RefreshCw size={19} /> Muat ulang</button>
      </div>
      {refs.error && <p className="msg err">{refs.error}</p>}
      <section className="card">
        <Field label="Kelas">
          <select value={kelasId} onChange={e => setKelasId(e.target.value)}>
            {refs.kelas.map(k => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
          </select>
        </Field>
        <Field label="Mata Pelajaran">
          <select value={mapelId} onChange={e => setMapelId(e.target.value)}>
            {refs.mapel.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
          </select>
        </Field>
      </section>
      <section className="card">
        <div className="list-head"><strong>{students.length} Siswa</strong><span>Nilai: {mapelName}</span></div>
        {loading ? <div className="empty"><LoaderCircle className="spin" /> Memuat siswa…</div> : (
          <ul className="score-list">
            {students.map(s => (
              <li key={s.id}>
                <div><b>{s.nama}</b><small>NIS: {s.nis || '-'} • NISN: {s.nisn || '-'}</small></div>
                <input className="score-input" inputMode="decimal" placeholder="0-100" value={scores[s.id] ?? ''}
                  onChange={e => setScores(p => ({ ...p, [s.id]: e.target.value }))} />
              </li>
            ))}
            {!students.length && <li className="empty">Belum ada siswa di kelas ini.</li>}
          </ul>
        )}
        {!loading && students.length > 0 && <p className="hint">{filled} dari {students.length} siswa sudah terisi.</p>}
      </section>
      <Msg notice={notice} />
      <button className="btn-primary block" onClick={() => void save()} disabled={saving || loading || !students.length}>
        {saving ? <LoaderCircle className="spin" size={20} /> : <Save size={20} />} Simpan Nilai
      </button>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { LoaderCircle, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { currentUserId, errText, kelasLabel, type Refs } from '../lib/refs';
import { Field, Msg, noNotice, type Notice } from '../components/ui';

export default function CapaianKompetensi({ refs }: { refs: Refs }) {
  const [mapelId, setMapelId] = useState('');
  const [kelasId, setKelasId] = useState('');
  const [teks, setTeks] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(noNotice);

  useEffect(() => { if (!mapelId && refs.mapel[0]) setMapelId(String(refs.mapel[0].id)); }, [refs.mapel, mapelId]);
  useEffect(() => { if (!kelasId && refs.kelas[0]) setKelasId(String(refs.kelas[0].id)); }, [refs.kelas, kelasId]);

  useEffect(() => {
    if (!mapelId || !kelasId || !refs.tahunId) return;
    let alive = true;
    (async () => {
      setLoading(true); setNotice(noNotice);
      const r = await supabase.from('capaian_kompetensi').select('teks').match({
        mapel_id: Number(mapelId), kelas_id: Number(kelasId), tahun_ajaran_id: refs.tahunId, semester: refs.semester,
      }).maybeSingle();
      if (!alive) return;
      if (r.error) setNotice({ kind: 'err', text: errText(r.error) });
      setTeks(r.data?.teks ?? ''); setLoading(false);
    })();
    return () => { alive = false; };
  }, [mapelId, kelasId, refs.tahunId, refs.semester]);

  const index = refs.mapel.findIndex(m => String(m.id) === mapelId);
  const kelas = refs.kelas.find(k => String(k.id) === kelasId);
  const mapelName = index >= 0 ? refs.mapel[index].nama : '';

  async function save() {
    if (!refs.tahunId) return;
    setSaving(true); setNotice(noNotice);
    try {
      const res = await supabase.from('capaian_kompetensi').upsert({
        mapel_id: Number(mapelId), kelas_id: Number(kelasId), tahun_ajaran_id: refs.tahunId, semester: refs.semester,
        teks: teks.trim(), updated_by: await currentUserId(), updated_at: new Date().toISOString(),
      }, { onConflict: 'mapel_id,kelas_id,tahun_ajaran_id,semester' });
      if (res.error) throw res.error;
      setNotice({ kind: 'ok', text: 'Capaian ' + mapelName + ' berhasil disimpan.' });
    } catch (e) {
      setNotice({ kind: 'err', text: errText(e, 'Capaian gagal disimpan.') });
    } finally { setSaving(false); }
  }

  return (
    <div className="stack">
      {refs.error && <p className="msg err">{refs.error}</p>}
      <section className="card">
        <Field label="Mata Pelajaran">
          <select value={mapelId} onChange={e => setMapelId(e.target.value)}>
            {refs.mapel.map((m, i) => <option key={m.id} value={m.id}>{i + 1}. {m.nama}</option>)}
          </select>
        </Field>
        <Field label="Kelas">
          <select value={kelasId} onChange={e => setKelasId(e.target.value)}>
            {refs.kelas.map(k => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
          </select>
        </Field>
        <p className="info-box">Mapel ke-{index + 1} · {kelas ? kelasLabel(kelas) : ''} · Semester {refs.semester} {refs.tahun}<br />{mapelName}</p>
        <Field label="Capaian Kompetensi">
          {loading ? <div className="empty"><LoaderCircle className="spin" /> Memuat…</div> :
            <textarea rows={10} value={teks} onChange={e => setTeks(e.target.value)} placeholder="Tulis capaian kompetensi yang akan dicetak di rapor…" />}
        </Field>
      </section>
      <Msg notice={notice} />
      <button className="btn-primary block" onClick={() => void save()} disabled={saving || loading}>
        {saving ? <LoaderCircle className="spin" size={20} /> : <Save size={20} />} Simpan Capaian
      </button>
    </div>
  );
}

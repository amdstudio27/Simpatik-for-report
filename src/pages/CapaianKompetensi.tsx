import { useEffect, useState } from 'react';
import { LoaderCircle, Save } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { currentUserId, errText, kelasLabel, type Refs } from '../lib/refs';
import { BATAS_CAPAIAN, PREDIKAT, kalimatCapaian } from '../lib/capaian';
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

  const lewat = teks.length > BATAS_CAPAIAN;

  async function save() {
    if (!refs.tahunId || lewat) return;
    setSaving(true); setNotice(noNotice);
    try {
      const res = await supabase.from('capaian_kompetensi').upsert({
        mapel_id: Number(mapelId), kelas_id: Number(kelasId), tahun_ajaran_id: refs.tahunId, semester: refs.semester,
        teks: teks.trim(), updated_by: await currentUserId(), updated_at: new Date().toISOString(),
      }, { onConflict: 'mapel_id,kelas_id,tahun_ajaran_id,semester' });
      if (res.error) throw res.error;
      setNotice({ kind: 'ok', text: 'Capaian berhasil disimpan.' });
    } catch (e) {
      setNotice({ kind: 'err', text: errText(e, 'Capaian gagal disimpan.') });
    } finally { setSaving(false); }
  }

  return (
    <div className="stack">
      {refs.error && <p className="msg err">{refs.error}</p>}
      <section className="card">
        <Field label="Mata Pelajaran">
          <select value={mapelId} onChange={e => setMapelId(e.target.value)} disabled={saving}>
            {refs.mapel.map(m => <option key={m.id} value={m.id}>{m.nama}</option>)}
          </select>
        </Field>
        <Field label="Kelas">
          <select value={kelasId} onChange={e => setKelasId(e.target.value)} disabled={saving}>
            {refs.kelas.map(k => <option key={k.id} value={k.id}>{kelasLabel(k)}</option>)}
          </select>
        </Field>
        <Field label="Capaian Kompetensi">
          {loading ? <div className="empty"><LoaderCircle className="spin" /> Memuat…</div> :
            <textarea rows={10} maxLength={BATAS_CAPAIAN} value={teks} onChange={e => setTeks(e.target.value)} />}
        </Field>
        <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, fontSize: 12 }}>
          <span>Nyaman dibaca rapor: {BATAS_CAPAIAN} karakter (belum termasuk kalimat otomatis)</span>
          <span style={{ color: lewat ? '#b91c1c' : undefined }}>{teks.length}/{BATAS_CAPAIAN}</span>
        </div>
      </section>
      <section className="card">
        <h3 style={{ margin: 0 }}>Pratinjau di Rapor</h3>
        <p className="muted" style={{ fontSize: 12 }}>Kalimat di bawah ini otomatis tercetak pada rapor sesuai nilai siswa.</p>
        {PREDIKAT.map(p => (
          <div key={p.nama} style={{ background: p.bg, border: '1px solid ' + p.garis, borderRadius: 14, padding: '14px 12px', marginTop: 8, color: p.warna }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><b>{p.nama}</b><span style={{ opacity: 0.75 }}>{p.rentang}</span></div>
            <div style={{ fontSize: 13, lineHeight: 1.6, marginTop: 6 }}>{kalimatCapaian(teks, p.nama.toLowerCase()) || '—'}</div>
          </div>
        ))}
      </section>
      <Msg notice={notice} />
      <button className="btn-primary block" onClick={() => void save()} disabled={saving || loading || lewat}>
        {saving ? <LoaderCircle className="spin" size={20} /> : <Save size={20} />} Simpan Capaian
      </button>
    </div>
  );
}

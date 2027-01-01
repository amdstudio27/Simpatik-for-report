import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buatRapor, muatSemester, namaFile, type DataSemester } from '../lib/raporPdf';

type Draf = { n: Record<string, string>; c: Record<string, any> };
const KOSONG: Draf = { n: {}, c: {} };
const LEVEL = [7, 8, 9];

export default function RiwayatSemester() {
  const [riwayat, setRiwayat] = useState<any[]>([]);
  const [pilih, setPilih] = useState<any>(null);
  const [mode, setMode] = useState<'' | 'cetak' | 'sandi' | 'koreksi'>('');
  const [sandi, setSandi] = useState('');
  const [data, setData] = useState<DataSemester | null>(null);
  const [cadangan, setCadangan] = useState<{ doc: any; nama: string }[]>([]);
  const [terunduh, setTerunduh] = useState(false);
  const [draf, setDraf] = useState<Draf>(KOSONG);
  const [kunci, setKunci] = useState('');
  const [siswaId, setSiswaId] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [pesan, setPesan] = useState('');

  useEffect(() => {
    supabase.from('riwayat_semester').select('*, tahun_ajaran(nama)').not('selesai', 'is', null).order('selesai', { ascending: false })
      .then(({ data: rows, error }) => { if (error) setPesan(error.message); else setRiwayat(rows || []); });
  }, []);

  const jalankan = async (label: string, aksi: () => Promise<void>) => {
    setSibuk(label); setPesan('');
    try { await aksi(); } catch (e: any) { setPesan(e?.message || 'Gagal. Coba lagi.'); }
    setSibuk('');
  };
  const tahun = () => pilih.tahun_ajaran.nama as string;
  const muat = () => muatSemester(pilih.tahun_ajaran_id, tahun(), pilih.semester);

  const cetak = (kelas: number) => jalankan('Membuat PDF…', async () => {
    const d = await muat();
    buatRapor(d, kelas).save(namaFile(d, kelas));
  });

  const buka = () => jalankan('Menyiapkan cadangan PDF…', async () => {
    const { data: hasil, error } = await supabase.rpc('buka_koreksi', { p_tahun: pilih.tahun_ajaran_id, p_semester: pilih.semester, p_sandi: sandi });
    if (error) throw error;
    if (!(hasil as any)?.ok) throw new Error((hasil as any)?.pesan);
    setSandi('');
    try {
      const d = await muat();
      // Pastikan data tiap tingkat tersedia dan ketiga dokumen berhasil dibuat sebelum form dibuka.
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      const cadanganBaru = LEVEL.map(k => {
        if (!d.murid.some(s => s.kelas === k)) throw new Error(`Data siswa kelas ${k} tidak tersedia; koreksi dibatalkan.`);
        const doc = buatRapor(d, k);
        if (doc.getNumberOfPages() < 1) throw new Error(`PDF cadangan kelas ${k} gagal dibuat.`);
        return { doc, nama: namaFile(d, k, `Cadangan_${stamp}_Rapor`) };
      });
      const { data: akun, error: akunError } = await supabase.auth.getUser();
      if (akunError || !akun.user) throw new Error('Sesi akun tidak tersedia. Silakan masuk kembali.');
      const key = `koreksi:${akun.user.id}:${pilih.id}`;
      let lama = KOSONG;
      try {
        const tersimpan = JSON.parse(localStorage.getItem(key) || 'null') as Partial<Draf> | null;
        if (tersimpan && typeof tersimpan === 'object') {
          lama = {
            n: tersimpan.n && typeof tersimpan.n === 'object' ? tersimpan.n : {},
            c: tersimpan.c && typeof tersimpan.c === 'object' ? tersimpan.c : {},
          };
        }
      } catch { /* draf lokal tidak valid; mulai dengan draf kosong */ }
      setKunci(key); setDraf(lama); setCadangan(cadanganBaru); setData(d); setTerunduh(false); setSiswaId(''); setMode('koreksi');
    } catch (gagal) {
      const { error: tutupError } = await supabase.rpc('tutup_koreksi');
      if (tutupError) throw new Error(`Persiapan koreksi gagal dan sesi belum dapat ditutup: ${tutupError.message}`);
      throw gagal;
    }
  });

  const ubah = (baru: Draf) => {
    setDraf(baru);
    try { localStorage.setItem(kunci, JSON.stringify(baru)); } catch { setPesan('Draf tidak dapat disimpan di perangkat.'); }
  };

  const jumlah = Object.keys(draf.n).length + Object.keys(draf.c).length;

  const simpan = () => jalankan('Menyimpan…', async () => {
    if (!terunduh) { cadangan.forEach(c => c.doc.save(c.nama)); setTerunduh(true); }
    const { error } = await supabase.rpc('simpan_koreksi', {
      p_nilai: Object.entries(draf.n).map(([id, nilai]) => ({ id, nilai: nilai.trim().toUpperCase() })),
      p_catatan: Object.entries(draf.c).map(([id, c]) => ({ ...c, id })),
    });
    if (error) throw new Error(`${error.message} Draf tetap tersimpan. Bila akses habis, tekan Selesai lalu masukkan sandi lagi.`);
    try { localStorage.removeItem(kunci); } catch { /* abaikan */ }
    setDraf(KOSONG); setData(await muat()); setPesan(`Tersimpan: ${jumlah} perubahan.`);
  });

  const selesai = () => jalankan('Menutup…', async () => {
    const { error } = await supabase.rpc('tutup_koreksi');
    if (error) throw error;
    setData(null); setCadangan([]); setMode('');
  });

  const siswa = data?.murid.find(s => String(s.id) === siswaId);
  const wali = siswa && data?.catatan.find(c => c.siswa_id === siswa.id);
  const isiWali = wali && (draf.c[wali.id] || { sakit: wali.sakit, izin: wali.izin, alpa: wali.alpa, catatan: wali.catatan });
  const ubahWali = (kolom: string, nilai: any) => ubah({ ...draf, c: { ...draf.c, [wali.id]: { ...isiWali, [kolom]: nilai } } });
  const lebar = { display: 'block', width: '100%', marginTop: 8, font: 'inherit' } as const;

  return (
    <section className="card">
      <b>Master Data · Riwayat Semester</b>
      {pesan && <p role="alert" className="muted">{pesan}</p>}
      {sibuk && <p className="muted">{sibuk}</p>}
      {mode !== 'koreksi' && riwayat.map(r => (
        <button key={r.id} type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => { setPilih(r); setMode(''); setPesan(''); }}>
          {r.semester} {r.tahun_ajaran?.nama} {pilih?.id === r.id ? '✓' : ''}
        </button>
      ))}
      {pilih && mode !== 'koreksi' && (
        <div>
          <button type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => setMode('cetak')}>1. Cetak</button>
          <button type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => setMode('sandi')}>2. Koreksi</button>
          {mode === 'cetak' && LEVEL.map(k => <button key={k} type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => cetak(k)}>Unduh Kelas {k}</button>)}
          {mode === 'sandi' && (
            <div>
              <input type="password" autoComplete="off" placeholder="Kata sandi koreksi" value={sandi} onChange={e => setSandi(e.target.value)} style={lebar} />
              <button type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!sandi || !!sibuk} onClick={buka}>Buka koreksi</button>
            </div>
          )}
        </div>
      )}
      {mode === 'koreksi' && data && (
        <div>
          <p><b>Mode koreksi: {data.semester} {data.tahun}</b></p>
          <select value={siswaId} onChange={e => setSiswaId(e.target.value)} style={lebar}>
            <option value="">Pilih siswa</option>
            {data.murid.map(s => <option key={s.id} value={s.id}>Kelas {s.kelas} · {s.nama}</option>)}
          </select>
          {siswa && data.nilai.filter(n => n.siswa_id === siswa.id).map(n => (
            <label key={n.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <span>{n.mapel}</span>
              <input value={draf.n[n.id] ?? n.nilai} maxLength={3} style={{ width: 64, font: 'inherit' }} onChange={e => {
                const id = String(n.id);
                const next: Record<string, string> = { ...draf.n, [id]: e.target.value };
                if (e.target.value === String(n.nilai)) delete next[id];
                ubah({ ...draf, n: next });
              }} />
            </label>
          ))}
          {isiWali && (
            <div>
              {['sakit', 'izin', 'alpa'].map(k => <label key={k} style={lebar}>{k}<input type="number" min={0} value={isiWali[k]} style={lebar} onChange={e => ubahWali(k, Number(e.target.value))} /></label>)}
              <label style={lebar}>Catatan wali kelas<textarea rows={4} value={isiWali.catatan || ''} style={lebar} onChange={e => ubahWali('catatan', e.target.value)} /></label>
            </div>
          )}
          <button type="button" className="btn-outline block" style={{ marginTop: 12 }} disabled={!jumlah || !!sibuk} onClick={simpan}>Simpan ({jumlah} perubahan)</button>
          <button type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={() => cadangan.forEach(c => c.doc.save(c.nama))}>Unduh cadangan lagi</button>
          <button type="button" className="btn-outline block" style={{ marginTop: 8 }} disabled={!!sibuk} onClick={selesai}>Selesai</button>
        </div>
      )}
    </section>
  );
}

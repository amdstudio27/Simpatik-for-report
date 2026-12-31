import { useState } from 'react';
import { aturSimulasi, resetSimulasi, simulasiAktif } from '../lib/simulasi';
import RiwayatSemester from './RiwayatSemester';

const PILIHAN = [
  { simulasi: false, judul: 'Data Simpatik SMP Islam Al-Wasi’', ket: 'Data asli. Perubahan tersimpan di database.' },
  { simulasi: true, judul: 'Data Simulasi', ket: 'Nama siswa asli, isian hanya tersimpan di perangkat ini.' },
];

export default function PengaturanRapor() {
  const [buka, setBuka] = useState(false);
  return (
    <div className="stack">
      <section className="card">
        <button type="button" className="btn-outline block" aria-expanded={buka} onClick={() => setBuka(!buka)}>
          Database: {simulasiAktif ? 'Data Simulasi' : 'Data Simpatik'} {buka ? '⌄' : '›'}
        </button>
        {buka && PILIHAN.map((p, i) => (
          <button key={p.judul} type="button" className="card" style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 8, font: 'inherit', color: 'inherit', borderColor: p.simulasi === simulasiAktif ? '#1d4ed8' : undefined }}
            onClick={() => { if (p.simulasi !== simulasiAktif) aturSimulasi(p.simulasi); }}>
            <b>{i + 1}. {p.judul} {p.simulasi === simulasiAktif ? '✓' : ''}</b>
            <span className="muted" style={{ display: 'block', fontSize: 12 }}>{p.ket}</span>
          </button>
        ))}
      </section>
      {simulasiAktif && (
        <button type="button" className="btn-outline block" onClick={() => { if (window.confirm('Hapus semua data simulasi di perangkat ini?')) resetSimulasi(); }}>
          Reset data simulasi
        </button>
      )}
      {!simulasiAktif && <RiwayatSemester />}
    </div>
  );
}

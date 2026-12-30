// Mode simulasi: nama siswa, kelas, dan mapel tetap dibaca dari Supabase,
// sedangkan isian rapor hanya disimpan di perangkat ini.
import type { SupabaseClient } from '@supabase/supabase-js';

const MODE = 'erapor.simulasi';
const DATA = 'erapor.simulasi.data.';
const TABEL = ['simpatik_nilai_rapor', 'capaian_kompetensi', 'catatan_wali_kelas'];
type Row = Record<string, unknown>;

function baca(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
export const simulasiAktif = baca(MODE) === '1';
export function aturSimulasi(aktif: boolean) {
  try { localStorage.setItem(MODE, aktif ? '1' : '0'); } catch { window.alert('Penyimpanan browser tidak tersedia.'); return; }
  window.location.reload();
}
export function resetSimulasi() {
  TABEL.forEach(t => localStorage.removeItem(DATA + t));
  window.location.reload();
}

function tabelLokal(nama: string) {
  const ambil = (): Row[] => JSON.parse(baca(DATA + nama) || '[]');
  const filters: ((r: Row) => boolean)[] = [];
  const urut: string[] = [];
  let rentang: [number, number] | null = null;
  let satu = false;
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => { filters.push(r => String(r[k]) === String(v)); return q; },
    in: (k: string, v: unknown[]) => { const set = new Set(v.map(String)); filters.push(r => set.has(String(r[k]))); return q; },
    match: (m: Row) => { Object.entries(m).forEach(([k, v]) => q.eq(k, v)); return q; },
    order: (k: string) => { urut.push(k); return q; },
    range: (a: number, b: number) => { rentang = [a, b + 1]; return q; },
    limit: (n: number) => { rentang = [0, n]; return q; },
    maybeSingle: () => { satu = true; return q; },
    upsert: async (input: Row | Row[], opsi: { onConflict: string }) => {
      try {
        const keys = opsi.onConflict.split(',');
        const id = (r: Row) => keys.map(k => String(r[k])).join('|');
        const map = new Map(ambil().map(r => [id(r), r]));
        (Array.isArray(input) ? input : [input]).forEach(r => map.set(id(r), r));
        localStorage.setItem(DATA + nama, JSON.stringify([...map.values()]));
        return { data: null, error: null };
      } catch { return { data: null, error: { message: 'Data simulasi gagal disimpan di perangkat ini.' } }; }
    },
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
      let rows = ambil().filter(r => filters.every(f => f(r)));
      rows.sort((a, b) => {
        for (const k of urut) { const c = String(a[k]).localeCompare(String(b[k]), 'id', { numeric: true }); if (c) return c; }
        return 0;
      });
      if (rentang) rows = rows.slice(rentang[0], rentang[1]);
      return Promise.resolve({ data: satu ? rows[0] ?? null : rows, error: null }).then(resolve, reject);
    },
  };
  return q;
}

const ditolak = async () => ({ data: null, error: { message: 'Mode simulasi: database Supabase tidak diubah.' } });

// Satu pintu pengaman untuk semua akses tabel saat simulasi.
export function pasangSimulasi(client: SupabaseClient) {
  if (!simulasiAktif) return;
  const asli = client.from.bind(client);
  Object.assign(client, {
    from: (tabel: string) => TABEL.includes(tabel)
      ? tabelLokal(tabel)
      : Object.assign(asli(tabel), { insert: ditolak, update: ditolak, upsert: ditolak, delete: ditolak }),
    rpc: ditolak,
  });
  const style = document.createElement('style');
  style.textContent = '.sim-pita{position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:9999;background:#d97706;color:#fff;font:700 11px sans-serif;padding:3px 12px;border-radius:0 0 8px 8px;pointer-events:none}'
    + '@media print{.rr-page::after,.print-root .cover-sheet::after{content:"SIMULASI";position:absolute;top:5mm;right:8mm;font:700 16pt sans-serif;color:#d97706}}';
  const pita = document.createElement('div');
  pita.className = 'sim-pita';
  pita.textContent = 'MODE SIMULASI';
  document.head.appendChild(style);
  document.body.appendChild(pita);
}

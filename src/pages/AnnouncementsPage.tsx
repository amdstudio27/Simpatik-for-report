import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Megaphone, RefreshCw } from 'lucide-react';
import { publicSupabase } from '../lib/supabase';

type Announcement = {
  id: string;
  judul: string;
  isi: string;
  kategori: string;
  sasaran: string[];
  status: string;
  diterbitkan_pada: string | null;
  kedaluwarsa_pada: string | null;
};
const categoryLabels: Record<string, string> = {
  umum: 'Umum', akademik: 'Akademik', kegiatan: 'Kegiatan', ujian: 'Ujian', penting: 'Penting',
};

export default function AnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await publicSupabase
      .from('pengumuman')
      .select('id,judul,isi,kategori,sasaran,status,diterbitkan_pada,kedaluwarsa_pada')
      // RLS limits this isolated public client to 'semua' and 'report'.
      .eq('status', 'terbit')
      .not('diterbitkan_pada', 'is', null)
      .lte('diterbitkan_pada', new Date().toISOString())
      .order('diterbitkan_pada', { ascending: false });
    if (queryError) setError('Pengumuman belum dapat dimuat. ' + queryError.message);
    else setItems((data || []) as Announcement[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const formatDate = (value: string | null) => value
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date(value))
    : 'Tanggal tidak tersedia';

  return (
    <section className="stack">
      <div className="toolrow">
        <div className="tool-ico"><Megaphone size={22} /></div>
        <p>Pengumuman resmi dari SIMPATIK Utama untuk layanan SIMPATIK for Report.</p>
        <button className="announcement-refresh" type="button" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} /> Muat ulang
        </button>
      </div>
      {error && <p className="msg err" role="alert">{error}</p>}
      {loading ? <div className="announcement-empty">Memuat pengumuman…</div>
        : items.length === 0 ? <div className="announcement-empty"><Megaphone size={30} /><h2>Belum ada pengumuman</h2><p>Pengumuman dengan sasaran Semua SIMPATIK atau SIMPATIK for Report akan muncul di sini.</p></div>
        : <div className="announcement-list">{items.map(item => (
          <article className="announcement-card" key={item.id}>
            <div className="announcement-meta">
              <span className="announcement-category">{categoryLabels[item.kategori] || 'Umum'}</span>
              <span><CalendarDays size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />{formatDate(item.diterbitkan_pada)}</span>
            </div>
            <h2>{item.judul}</h2>
            <p>{item.isi}</p>
          </article>
        ))}</div>}
    </section>
  );
}

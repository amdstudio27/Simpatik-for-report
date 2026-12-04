import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type Kelas = { id: number; nama: string; tingkat: number };
export type Mapel = { id: number; nama: string };
export type Semester = 'Ganjil' | 'Genap';
export type Refs = {
  kelas: Kelas[]; mapel: Mapel[]; tahunId: number | null; tahun: string;
  semester: Semester; ready: boolean; error: string;
};

export const kelasLabel = (k: Kelas) => 'Kelas ' + k.tingkat;

export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export function errText(e: unknown, fallback = 'Terjadi kesalahan. Coba lagi.') {
  const message = (e as { message?: string } | null)?.message;
  return message || fallback;
}

export function useRefs(enabled: boolean): Refs {
  const [state, setState] = useState<Refs>({
    kelas: [], mapel: [], tahunId: null, tahun: '', semester: 'Ganjil', ready: false, error: '',
  });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (async () => {
      const [k, m, t, s] = await Promise.all([
        supabase.from('kelas').select('id,nama,tingkat').order('tingkat'),
        supabase.from('mapel').select('id,nama').order('id'),
        supabase.from('tahun_ajaran').select('id,nama').eq('aktif', true).maybeSingle(),
        supabase.from('pengaturan_sekolah').select('semester_aktif').limit(1).maybeSingle(),
      ]);
      if (!alive) return;
      const failure = k.error || m.error || t.error || s.error;
      setState({
        kelas: (k.data || []) as Kelas[],
        mapel: (m.data || []) as Mapel[],
        tahunId: t.data?.id ?? null,
        tahun: t.data?.nama ?? '',
        semester: s.data?.semester_aktif === 'Genap' ? 'Genap' : 'Ganjil',
        ready: true,
        error: failure ? errText(failure) : t.data ? '' : 'Tahun ajaran aktif belum diatur.',
      });
    })();
    return () => { alive = false; };
  }, [enabled]);
  return state;
}

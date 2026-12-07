import { createClient } from '@supabase/supabase-js';
export const supabase = createClient(
  'https://kionzmyjgcjxbzuxacfp.supabase.co',
  'sb_publishable_PwXclKB1-hZ6i03NEjBRmQ_JhCPSEbt',
  { auth: { storageKey:'simpatik-report-auth-v1', persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:'pkce' } }
);

// Public read-only client keeps announcement visibility independent of the staff session.
export const publicSupabase = createClient(
  'https://kionzmyjgcjxbzuxacfp.supabase.co',
  'sb_publishable_PwXclKB1-hZ6i03NEjBRmQ_JhCPSEbt',
  { auth: { storageKey: 'simpatik-report-public-v1', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
);

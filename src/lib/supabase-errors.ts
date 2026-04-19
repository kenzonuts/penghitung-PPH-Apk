import type { PostgrestError } from '@supabase/supabase-js';

/** Ambil error pertama dari beberapa hasil query Supabase. */
export function pickFirstError(
  ...results: { error: PostgrestError | null }[]
): PostgrestError | null {
  for (const r of results) {
    if (r.error) return r.error;
  }
  return null;
}

export function messageFromPostgrest(err: PostgrestError | null | undefined): string {
  return err?.message?.trim() || 'Terjadi kesalahan saat memuat data';
}

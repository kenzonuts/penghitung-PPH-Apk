import { useEffect, type ReactNode } from 'react';
import { useAuthStore } from '../stores/auth-store';

/** Sama seperti web `auth-provider`: single-user mode, akses penuh admin. */
export function BootstrapAuth({ children }: { children: ReactNode }) {
  const setUser = useAuthStore((s) => s.setUser);
  const setProfile = useAuthStore((s) => s.setProfile);
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    const now = new Date().toISOString();
    setUser({ id: 'single-user', email: 'owner@local' });
    setProfile({
      id: 'single-user',
      full_name: 'Owner',
      role: 'admin',
      is_active: true,
      created_at: now,
      updated_at: now,
    });
    setLoading(false);
  }, [setUser, setProfile, setLoading]);

  return <>{children}</>;
}

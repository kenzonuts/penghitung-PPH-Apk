import { create } from 'zustand';

export type UserRole = 'admin' | 'cashier' | 'owner';

export type ProfileRow = {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

interface AuthState {
  user: { id: string; email: string } | null;
  profile: ProfileRow | null;
  isLoading: boolean;
  setUser: (user: { id: string; email: string } | null) => void;
  setProfile: (profile: ProfileRow | null) => void;
  setLoading: (loading: boolean) => void;
  hasRole: (roles: string[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  isLoading: true,
  setUser: (user) => set({ user }),
  setProfile: (profile) => set({ profile }),
  setLoading: (isLoading) => set({ isLoading }),
  hasRole: (roles) => {
    const { profile } = get();
    if (!profile) return false;
    return roles.includes(profile.role);
  },
}));

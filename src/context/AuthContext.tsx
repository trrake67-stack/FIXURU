import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setAuthToken, type UserProfile } from '../lib/api.ts';

interface AuthContextValue {
  user: UserProfile | null;
  ready: boolean;
  signIn: (token: string, profile: UserProfile) => void;
  signOut: () => Promise<void>;
  homeFor: (role?: UserProfile['role']) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) setUser(res.profile);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = (token: string, profile: UserProfile) => {
    setAuthToken(token);
    setUser(profile);
  };

  const signOut = async () => {
    setAuthToken(null);
    setUser(null);
    try {
      await api.signOut();
    } catch {
      // ignore network sign-out errors
    }
  };

  const homeFor = (role?: UserProfile['role']) => {
    if (role === 'admin') return '/admin';
    if (role === 'worker') return '/worker';
    return '/reports';
  };

  return (
    <AuthContext.Provider value={{ user, ready, signIn, signOut, homeFor }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

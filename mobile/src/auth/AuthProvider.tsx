import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, deviceInfo, session, wakeServer, type Tokens } from '@/lib/api';
import { clearSavedCache } from '@/lib/queryCache';
import { storage } from '@/lib/storage';

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthValue = {
  status: Status;
  /** True until the user replaces a temporary password (accounts created by HR). */
  mustChangePassword: boolean;
  lastCompany: string;
  lastEmail: string;
  signIn: (input: { server: string; companyCode: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  passwordChanged: (tokens: Tokens) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);
const LAST_COMPANY = 'cnx.lastCompany';
const LAST_EMAIL = 'cnx.lastEmail';
const MUST_CHANGE = 'cnx.mustChange';

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [mustChangePassword, setMustChange] = useState(false);
  const [lastCompany, setLastCompany] = useState('');
  const [lastEmail, setLastEmail] = useState('');

  const endLocally = useCallback(async () => {
    await Promise.all([session.clear(), storage.remove(MUST_CHANGE), clearSavedCache()]);
    qc.clear();
    setMustChange(false);
    setStatus('signedOut');
  }, [qc]);

  useEffect(() => {
    session.onEnded(() => void endLocally());
    (async () => {
      // Everything the launch needs, read in parallel; then wake the server while the splash is still playing.
      const [{ hasSession }, company, email, must] = await Promise.all([
        session.load(), storage.get(LAST_COMPANY), storage.get(LAST_EMAIL), storage.get(MUST_CHANGE),
      ]);
      wakeServer();
      setLastCompany(company ?? '');
      setLastEmail(email ?? '');
      setMustChange(must === '1');
      setStatus(hasSession ? 'signedIn' : 'signedOut');
    })();
  }, [endLocally]);

  const signIn = useCallback<AuthValue['signIn']>(async ({ server, companyCode, email, password }) => {
    await session.setServer(server);
    const tokens = await api<Tokens>('/api/v1/auth/token', {
      method: 'POST', auth: false,
      body: { companyCode: companyCode.trim().toLowerCase(), email: email.trim(), password, ...deviceInfo() },
    });
    await session.save(tokens);
    await storage.set(LAST_COMPANY, companyCode.trim().toLowerCase());
    await storage.set(LAST_EMAIL, email.trim());
    setLastCompany(companyCode.trim().toLowerCase());
    setLastEmail(email.trim());
    const must = !!tokens.mustChangePassword;
    if (must) await storage.set(MUST_CHANGE, '1'); else await storage.remove(MUST_CHANGE);
    setMustChange(must);
    qc.clear();
    setStatus('signedIn');
  }, [qc]);

  const signOut = useCallback(async () => {
    const refresh = session.refreshToken;
    if (refresh) {
      // Tell the server so this device's refresh token stops working; sign out locally even when offline.
      await api('/api/v1/auth/logout', { method: 'POST', auth: false, body: { refreshToken: refresh } }).catch(() => undefined);
    }
    await endLocally();
  }, [endLocally]);

  const passwordChanged = useCallback(async (tokens: Tokens) => {
    await session.save(tokens);
    await storage.remove(MUST_CHANGE);
    setMustChange(false);
    await qc.invalidateQueries();
  }, [qc]);

  const value = useMemo(
    () => ({ status, mustChangePassword, lastCompany, lastEmail, signIn, signOut, passwordChanged }),
    [status, mustChangePassword, lastCompany, lastEmail, signIn, signOut, passwordChanged],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

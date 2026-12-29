import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, loginEmail, rpc } from './supabase.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = 로딩중
  const [profile, setProfile] = useState(null);

  const loadProfile = useCallback(async () => {
    try { setProfile(await rpc('me')); } catch { setProfile(null); }
  }, []);

  useEffect(() => {
    (async () => {
      // 통합 메뉴(LMS)에서 넘어온 자동 로그인 정보 (같은 사이트의 sessionStorage, 5분 내 1회만 사용)
      let sso = null;
      try {
        const raw = sessionStorage.getItem('wg_naesin_sso');
        if (raw) {
          sessionStorage.removeItem('wg_naesin_sso');
          const o = JSON.parse(raw);
          if (o && o.u && o.p && Date.now() - (o.t || 0) < 5 * 60 * 1000) sso = o;
        }
      } catch {}
      const { data } = await supabase.auth.getSession();
      if (!data.session && sso) {
        const { data: d2, error } = await supabase.auth.signInWithPassword({ email: loginEmail(sso.u), password: sso.p });
        if (!error && d2?.session) { window.location.hash = '#/'; setSession(d2.session); return; }
      }
      if (!data.session && window.location.hash && window.location.hash !== '#/') window.location.hash = '#/';   // 로그인 전엔 항상 첫 화면
      setSession(data.session ?? null);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadProfile(); else setProfile(null);
  }, [session, loadProfile]);

  const login = async (loginId, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(loginId), password });
    if (error) throw new Error(/invalid/i.test(error.message) ? '아이디 또는 비밀번호가 맞지 않습니다.' : error.message);
    window.location.hash = '#/';   // 로그인하면 홈부터
  };
  const logout = async () => { await supabase.auth.signOut(); window.location.hash = '#/'; };

  return (
    <AuthCtx.Provider value={{ session, profile, login, logout, reloadProfile: loadProfile }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);

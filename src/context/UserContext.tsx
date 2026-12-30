"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";

interface UsuarioPerfil {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  foto_url: string | null;
}

interface UserContextValue {
  usuario: UsuarioPerfil | null;
  loading: boolean;
  refresh: () => void;
}

const UserContext = createContext<UserContextValue>({
  usuario: null,
  loading: true,
  refresh: () => {},
});

const CACHE_TTL = 5 * 60 * 1000; // 5 min

function cacheKey(id: string) { return `user_profile_${id}`; }

function readCache(id: string): UsuarioPerfil | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(id));
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    return Date.now() - ts < CACHE_TTL ? data : null;
  } catch {
    return null;
  }
}

function writeCache(id: string, data: UsuarioPerfil) {
  try {
    sessionStorage.setItem(cacheKey(id), JSON.stringify({ data, ts: Date.now() }));
  } catch {
    // sessionStorage indisponível (modo privado extremo) — ignora
  }
}

function clearCache(id: string) {
  try { sessionStorage.removeItem(cacheKey(id)); } catch { /* noop */ }
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null);
  const [loading, setLoading] = useState(true);
  const fetchedForId = useRef<string | null>(null);

  const fetchUsuario = useCallback(async (userId: string, force = false) => {
    // 1. Tenta cache em sessionStorage (evita roundtrip ao banco em navegações)
    if (!force) {
      const cached = readCache(userId);
      if (cached) {
        setUsuario(cached);
        fetchedForId.current = userId;
        setLoading(false);
        return;
      }
    }

    // 2. Busca no servidor
    try {
      const r = await fetch("/api/usuarios/me");
      if (!r.ok) return;
      const d = await r.json();
      if (d.sucesso && d.usuario) {
        setUsuario(d.usuario);
        fetchedForId.current = userId;
        writeCache(userId, d.usuario);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) { setLoading(false); return; }
    if (fetchedForId.current === userId) return;
    fetchUsuario(userId);
  }, [session?.user?.id, fetchUsuario]);

  const refresh = useCallback(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    fetchedForId.current = null;
    clearCache(userId);
    fetchUsuario(userId, true);
  }, [session?.user?.id, fetchUsuario]);

  return (
    <UserContext.Provider value={{ usuario, loading, refresh }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}

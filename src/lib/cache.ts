/**
 * Utilitário de cache via sessionStorage com TTL.
 * Dados ficam vivos enquanto a aba estiver aberta.
 * Navegação entre páginas reutiliza o cache sem novas requests.
 */

const DEFAULT_TTL = 2 * 60 * 1000; // 2 minutos

export function cacheGet<T>(key: string, ttl = DEFAULT_TTL): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw) as { data: T; ts: number };
    if (Date.now() - ts > ttl) {
      sessionStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function cacheSet<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
  } catch {
    // sessionStorage cheio ou indisponível — ignora silenciosamente
  }
}

export function cacheInvalidate(...keys: string[]): void {
  if (typeof window === "undefined") return;
  keys.forEach((k) => sessionStorage.removeItem(k));
}

/** Invalida todas as chaves que começam com um prefixo */
export function cacheInvalidatePrefix(prefix: string): void {
  if (typeof window === "undefined") return;
  Object.keys(sessionStorage)
    .filter((k) => k.startsWith(prefix))
    .forEach((k) => sessionStorage.removeItem(k));
}

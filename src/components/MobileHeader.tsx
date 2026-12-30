"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { PERFIL_LABEL } from "@/lib/auth-utils";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const ADMIN_ITEMS = [
  { href: "/admin/usuarios", label: "Usuários", icon: "group" },
  { href: "/admin/missas", label: "Celebrações", icon: "church" },
  { href: "/admin/escalas", label: "Escalas", icon: "event_note" },
  { href: "/admin/funcoes", label: "Funções", icon: "tune" },
  { href: "/ranking", label: "Ranking", icon: "leaderboard" },
];

export default function MobileHeader() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const nome = session?.user?.name ?? "";
  const perfil = session?.user?.perfil as string | undefined;
  const perfilLabel = perfil ? (PERFIL_LABEL[perfil] ?? perfil) : "";
  const isAdminSection = pathname.startsWith("/admin");
  const iniciais = nome
    .split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

  // Fecha o menu ao tocar fora dele
  useEffect(() => {
    if (!menuAberto) return;
    function handleClickFora(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAberto(false);
      }
    }
    document.addEventListener("mousedown", handleClickFora);
    return () => document.removeEventListener("mousedown", handleClickFora);
  }, [menuAberto]);

  return (
    <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-100 shadow-sm">
      <div className="flex h-14 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
              church
            </span>
          </div>
          <span className="font-bold text-slate-900 text-sm">Santo Antônio</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="relative p-2 text-slate-400 transition-colors">
            <span className="material-symbols-outlined text-[22px]">notifications</span>
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-white"
              style={{ backgroundColor: WINE }}
            />
          </button>

          {/* Avatar — toque abre o menu com opção de sair */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuAberto((v) => !v)}
              className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: WINE }}
            >
              {iniciais}
            </button>

            {menuAberto && (
              <div className="absolute right-0 top-10 z-40 w-56 rounded-xl border border-slate-100 bg-white shadow-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-sm font-bold text-slate-900 truncate">{nome || "Usuário"}</p>
                  <p className="text-xs text-slate-400 truncate">{perfilLabel}</p>
                </div>
                <button
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  Sair da conta
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {isAdminSection && (
        <nav className="border-t border-slate-100 px-3 py-2 relative">
          <p className="px-1 pb-2 text-[10px] font-bold tracking-widest uppercase" style={{ color: GOLD }}>
            Administração
          </p>
          <div className="relative">
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {ADMIN_ITEMS.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition-colors"
                    style={
                      isActive
                        ? { backgroundColor: WINE, color: "#FFFFFF" }
                        : { backgroundColor: "#F8FAFC", color: "#64748B", border: "1px solid #E2E8F0" }
                    }
                  >
                    <span
                      className="material-symbols-outlined text-[16px]"
                      style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
                    >
                      {item.icon}
                    </span>
                    {item.label}
                  </Link>
                );
              })}
            </div>
            {/* Indica que há mais opções ao rolar — a barra de rolagem fica oculta (no-scrollbar) */}
            <div
              className="pointer-events-none absolute right-0 top-0 bottom-1 w-8"
              style={{ background: "linear-gradient(to left, white, transparent)" }}
            />
          </div>
        </nav>
      )}
    </header>
  );
}

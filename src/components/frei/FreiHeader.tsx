"use client";

import { useEffect, useRef, useState } from "react";
import { useSession, signOut } from "next-auth/react";

const WINE = "#8B2635";

export default function FreiHeader() {
  const { data: session } = useSession();
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const nome = session?.user?.name ?? "";
  const iniciais = nome
    .split(" ")
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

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
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-6">
      <h1 className="text-sm font-bold text-gray-900">Escala de Acólitos — Frei</h1>

      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setMenuAberto((v) => !v)}
          className="flex items-center gap-2.5 pl-2 pr-1 py-1 rounded-full hover:bg-slate-50 transition-colors"
        >
          <span className="hidden sm:block text-sm font-medium text-gray-700">{nome || "Frei"}</span>
          <div
            className="h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
            style={{ backgroundColor: WINE }}
          >
            {iniciais}
          </div>
        </button>

        {menuAberto && (
          <div className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-slate-100 bg-white shadow-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="text-sm font-bold text-slate-900 truncate">{nome || "Frei"}</p>
              <p className="text-xs text-slate-400">Celebrante</p>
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
    </header>
  );
}

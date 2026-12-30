"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { isAdminLike, isAcolitoLike, PERFIL_LABEL } from "@/lib/auth-utils";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const NAV_ITEMS = [
  { href: "/painel",          label: "Painel",          icon: "dashboard" },
  { href: "/celebracoes",     label: "Celebrações",     icon: "calendar_month" },
  { href: "/vagas",           label: "Vagas",           icon: "person_add" },
  { href: "/disponibilidade", label: "Disponibilidade", icon: "schedule" },
  { href: "/perfil",          label: "Perfil",          icon: "account_circle" },
];

const ADMIN_NAV_ITEMS = [
  { href: "/admin/usuarios",      label: "Usuários",      icon: "group" },
  { href: "/admin/missas",        label: "Celebrações",   icon: "church" },
  { href: "/admin/escalas",       label: "Escalas",       icon: "event_note" },
  { href: "/admin/funcoes",       label: "Funções",       icon: "tune" },
  { href: "/ranking",             label: "Ranking",       icon: "leaderboard" },
];


function NavLink({ href, label, icon, pathname }: {
  href: string; label: string; icon: string; pathname: string;
}) {
  const isActive = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      prefetch={false}
      className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-150"
      style={
        isActive
          ? { backgroundColor: `${WINE}12`, color: WINE, borderLeft: `3px solid ${WINE}`, paddingLeft: "13px" }
          : { color: "#6B7280", borderLeft: "3px solid transparent", paddingLeft: "13px" }
      }
    >
      <span
        className="material-symbols-outlined text-[22px] flex-shrink-0"
        style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
      >
        {icon}
      </span>
      <span className={`text-sm ${isActive ? "font-bold" : "font-medium"}`}>{label}</span>
    </Link>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isLoading = status === "loading";
  const nome = session?.user?.name ?? (isLoading ? "..." : "Acólito");
  const perfil = session?.user?.perfil as string | undefined;
  const isAdmin = isAdminLike(perfil);
  const canViewAcolitoArea = isAcolitoLike(perfil);
  const perfilLabel = perfil ? (PERFIL_LABEL[perfil] ?? perfil) : "";
  const iniciais = isLoading
    ? "..."
    : nome.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase() || "?";

  return (
    <aside className="hidden lg:flex fixed left-0 top-0 h-screen w-[270px] bg-white border-r border-slate-100 flex-col z-50">
      {/* Logo */}
      <div className="flex flex-col items-center pt-9 pb-7 px-6 border-b border-slate-100">
        <div className="w-24 h-24 flex items-center justify-center mb-4 overflow-hidden">
          <Image
            src="/icons/logo.png"
            alt="Logo Grupo Angele Dei"
            width={96}
            height={96}
            className="object-contain"
            priority
          />
        </div>
        <p
          className="text-lg font-bold leading-tight"
          style={{ color: WINE, fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Sistema Angele Dei
        </p>
      </div>

      {/* Navegação */}
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {canViewAcolitoArea && NAV_ITEMS.map((item) => (
          <NavLink key={item.href} {...item} pathname={pathname} />
        ))}

        {!canViewAcolitoArea && (
          <NavLink href="/perfil" label="Perfil" icon="account_circle" pathname={pathname} />
        )}

        {/* Seção Administração — só para coordenador/admin */}
        {isAdmin && (
          <>
            <div className="pt-4 pb-1 px-4">
              <p
                className="text-[10px] font-bold tracking-widest uppercase"
                style={{ color: GOLD }}
              >
                Administração
              </p>
            </div>
            {ADMIN_NAV_ITEMS.map((item) => (
              <NavLink key={item.href} {...item} pathname={pathname} />
            ))}
          </>
        )}
      </nav>

      {/* Usuário */}
      <div className="p-4 border-t border-slate-100">
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors text-left"
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
            style={{ backgroundColor: WINE }}
          >
            {iniciais}
          </div>
          <div className="overflow-hidden flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">{nome}</p>
            <p className="text-xs text-slate-400 truncate">{perfilLabel || "Sair da conta"}</p>
          </div>
          <span className="material-symbols-outlined text-slate-300 text-[18px]">logout</span>
        </button>
      </div>
    </aside>
  );
}

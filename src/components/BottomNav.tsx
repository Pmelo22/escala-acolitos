"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { isAdminLike, isAcolitoLike } from "@/lib/auth-utils";

const WINE = "#8B2635";

const BASE_ITEMS = [
  { href: "/painel",          label: "Painel",          icon: "dashboard" },
  { href: "/celebracoes",     label: "Celebrações",     icon: "church" },
  { href: "/vagas",           label: "Vagas",           icon: "person_add" },
  { href: "/disponibilidade", label: "Disponibilidade", icon: "schedule" },
  { href: "/perfil",          label: "Perfil",          icon: "account_circle" },
];

const ADMIN_ITEM = { href: "/admin/usuarios", label: "Admin", icon: "admin_panel_settings" };
const COORDENADOR_ITEMS = [
  { href: "/admin/usuarios", label: "Admin", icon: "admin_panel_settings" },
  { href: "/perfil", label: "Perfil", icon: "account_circle" },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const perfil = session?.user?.perfil as string | undefined;
  const isAdmin = isAdminLike(perfil);
  const canViewAcolitoArea = isAcolitoLike(perfil);

  const items = !canViewAcolitoArea && isAdmin
    ? COORDENADOR_ITEMS
    : isAdmin
      ? [...BASE_ITEMS, ADMIN_ITEM]
      : BASE_ITEMS;

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-100 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="flex items-stretch justify-around h-16 max-w-md mx-auto">
        {items.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href.replace("/usuarios", ""));
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              className="flex flex-col items-center justify-center gap-0.5 flex-1 transition-colors duration-150"
              style={{ color: isActive ? WINE : "#9CA3AF" }}
            >
              <span
                className="material-symbols-outlined text-[24px]"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
              >
                {item.icon}
              </span>
              <span className={`text-[10px] ${isActive ? "font-bold" : "font-medium"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

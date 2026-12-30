export const PERFIL_ROUTES: Record<string, string[]> = {
  ACOLITO:     ["/painel", "/dashboard", "/disponibilidade", "/vagas", "/perfil", "/celebracoes", "/missas"],
  COORDENADOR: ["/admin", "/painel", "/dashboard", "/disponibilidade", "/vagas", "/perfil", "/celebracoes", "/missas", "/ranking"],
  COORDENADOR_VISITANTE: ["/admin", "/painel", "/dashboard", "/disponibilidade", "/vagas", "/perfil", "/celebracoes", "/missas", "/ranking"],
  FREI:        ["/frei"],
  ADMIN:       ["/admin", "/frei", "/painel", "/dashboard", "/disponibilidade", "/vagas", "/perfil", "/celebracoes", "/missas", "/ranking"],
};

/** Acesso às rotas administrativas (admin/escalas, admin/missas…) */
export function isAdminLike(perfil?: string | null): boolean {
  return perfil === "ADMIN" || perfil === "COORDENADOR" || perfil === "COORDENADOR_VISITANTE";
}

/** Pode ser escalado em missas e gerenciar própria disponibilidade */
export function isAcolitoLike(perfil?: string | null): boolean {
  return (
    perfil === "ACOLITO" ||
    perfil === "ADMIN" ||
    perfil === "COORDENADOR" ||
    perfil === "COORDENADOR_VISITANTE"
  );
}

/** Somente o ADMIN pode atribuir/alterar perfis coordenadores e admin */
export function canManageRoles(perfil?: string | null): boolean {
  return perfil === "ADMIN";
}

export const PERFIL_LABEL: Record<string, string> = {
  ACOLITO:               "Acólito",
  COORDENADOR:           "Acólito Coordenador",
  COORDENADOR_VISITANTE: "Coordenador",
  FREI:                  "Frei",
  ADMIN:                 "Acólito Admin",
};

export function getRedirectByPerfil(perfil: string): string {
  switch (perfil) {
    case "COORDENADOR":
    case "COORDENADOR_VISITANTE":
    case "ADMIN":
      return "/admin/escalas";
    case "FREI":
      return "/frei/agenda";
    case "ACOLITO":
    default:
      return "/painel";
  }
}

export function canAccessPath(pathname: string, perfil?: string | null): boolean {
  if (!perfil) return false;
  if (pathname === "/") return true;

  const allowedRoutes = PERFIL_ROUTES[perfil] ?? [];
  return allowedRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

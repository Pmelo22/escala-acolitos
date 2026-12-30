import { canAccessPath, getRedirectByPerfil } from "@/lib/auth-utils";

describe("getRedirectByPerfil", () => {
  it("redirects ACOLITO to /painel", () => {
    expect(getRedirectByPerfil("ACOLITO")).toBe("/painel");
  });

  it("redirects COORDENADOR to /admin/escalas", () => {
    expect(getRedirectByPerfil("COORDENADOR")).toBe("/admin/escalas");
  });

  it("redirects COORDENADOR_VISITANTE to /admin/escalas", () => {
    expect(getRedirectByPerfil("COORDENADOR_VISITANTE")).toBe("/admin/escalas");
  });

  it("redirects FREI to /frei/agenda", () => {
    expect(getRedirectByPerfil("FREI")).toBe("/frei/agenda");
  });

  it("redirects ADMIN to /admin/escalas", () => {
    expect(getRedirectByPerfil("ADMIN")).toBe("/admin/escalas");
  });

  it("defaults to /painel for unknown perfil", () => {
    expect(getRedirectByPerfil("UNKNOWN")).toBe("/painel");
  });
});

describe("canAccessPath", () => {
  it("blocks FREI from acolito pages", () => {
    expect(canAccessPath("/painel", "FREI")).toBe(false);
    expect(canAccessPath("/disponibilidade", "FREI")).toBe(false);
  });

  it("allows FREI only on frei pages", () => {
    expect(canAccessPath("/frei/agenda", "FREI")).toBe(true);
  });

  it("blocks ACOLITO from admin pages", () => {
    expect(canAccessPath("/admin/escalas", "ACOLITO")).toBe(false);
  });

  it("allows ADMIN on acolito, admin and frei areas", () => {
    expect(canAccessPath("/painel", "ADMIN")).toBe(true);
    expect(canAccessPath("/admin/escalas", "ADMIN")).toBe(true);
    expect(canAccessPath("/frei/agenda", "ADMIN")).toBe(true);
  });

  it("treats COORDENADOR_VISITANTE as admin with read access to acolito areas", () => {
    expect(canAccessPath("/painel", "COORDENADOR_VISITANTE")).toBe(true);
    expect(canAccessPath("/ranking", "COORDENADOR_VISITANTE")).toBe(true);
    expect(canAccessPath("/admin/escalas", "COORDENADOR_VISITANTE")).toBe(true);
    expect(canAccessPath("/perfil", "COORDENADOR_VISITANTE")).toBe(true);
  });
});

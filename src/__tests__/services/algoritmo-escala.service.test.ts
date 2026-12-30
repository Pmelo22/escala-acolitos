import {
  filtraElegiveis,
  ordenaPorCarga,
  selecionaComPreferencia,
} from "@/services/algoritmo-escala.service";

// Types matching what Prisma returns
type UsuarioMinimo = {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  restricoes: Array<{ tipo_restricao: string; valor: string }>;
  disponibilidades: Array<{ tipo: string; valor: string }>;
  preferencias: Array<{ igreja_id: string; nivel_preferencia: number }>;
  _count?: { escalas: number };
};

const makeUsuario = (overrides: Partial<UsuarioMinimo> = {}): UsuarioMinimo => ({
  id: "u1",
  nome: "",
  email: "",
  telefone: null,
  restricoes: [],
  disponibilidades: [],
  preferencias: [],
  _count: { escalas: 0 },
  ...overrides,
});

describe("filtraElegiveis", () => {
  const missa = { data_hora: new Date("2026-04-05T08:00:00") }; // Sunday = 0

  it("includes user with no restrictions or availabilities", () => {
    const result = filtraElegiveis([makeUsuario()], missa.data_hora);
    expect(result).toHaveLength(1);
  });

  it("excludes user with DIA_SEMANA restriction matching the mass day", () => {
    const usuario = makeUsuario({
      restricoes: [{ tipo_restricao: "DIA_SEMANA", valor: "0" }], // Sunday
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("excludes user with DATA_ESPECIFICA restriction matching the mass date", () => {
    const usuario = makeUsuario({
      restricoes: [{ tipo_restricao: "DATA_ESPECIFICA", valor: "2026-04-05" }],
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("excludes user with availabilities that do NOT include the mass day", () => {
    const usuario = makeUsuario({
      disponibilidades: [{ tipo: "DIA_SEMANA", valor: "6" }], // Saturday only
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("includes user with availability that DOES include the mass day", () => {
    const usuario = makeUsuario({
      disponibilidades: [{ tipo: "DIA_SEMANA", valor: "0" }], // Sunday
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(1);
  });
});

describe("ordenaPorCarga", () => {
  it("sorts users by ascending escala count", () => {
    const users = [
      makeUsuario({ id: "a", _count: { escalas: 5 } }),
      makeUsuario({ id: "b", _count: { escalas: 2 } }),
      makeUsuario({ id: "c", _count: { escalas: 8 } }),
    ];
    const sorted = ordenaPorCarga(users);
    expect(sorted.map((u) => u.id)).toEqual(["b", "a", "c"]);
  });
});

describe("selecionaComPreferencia", () => {
  it("promotes users with matching church preference to top", () => {
    const users = [
      makeUsuario({ id: "a", _count: { escalas: 2 }, preferencias: [] }),
      makeUsuario({ id: "b", _count: { escalas: 3 }, preferencias: [{ igreja_id: "ig1", nivel_preferencia: 3 }] }),
    ];
    const selected = selecionaComPreferencia(users, "ig1", 1);
    expect(selected[0].id).toBe("b");
  });

  it("returns up to n users", () => {
    const users = Array.from({ length: 5 }, (_, i) => makeUsuario({ id: `u${i}` }));
    expect(selecionaComPreferencia(users, "ig1", 2)).toHaveLength(2);
  });
});

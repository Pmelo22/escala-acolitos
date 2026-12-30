import { gerarToken, validarToken } from "@/lib/convites";

describe("invite tokens", () => {
  it("gerarToken returns a non-empty string", () => {
    const token = gerarToken();
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(20);
  });

  it("gerarToken returns unique values", () => {
    const tokens = new Set(Array.from({ length: 10 }, gerarToken));
    expect(tokens.size).toBe(10);
  });

  it("validarToken rejects expired convite", () => {
    const expired = {
      id: "1",
      usuario_id: "u1",
      token: "abc",
      expira_em: new Date(Date.now() - 1000),
      usado: false,
      criado_em: new Date(),
    };
    expect(validarToken(expired)).toBe("EXPIRADO");
  });

  it("validarToken rejects already used convite", () => {
    const used = {
      id: "1",
      usuario_id: "u1",
      token: "abc",
      expira_em: new Date(Date.now() + 100000),
      usado: true,
      criado_em: new Date(),
    };
    expect(validarToken(used)).toBe("JA_USADO");
  });

  it("validarToken accepts valid convite", () => {
    const valid = {
      id: "1",
      usuario_id: "u1",
      token: "abc",
      expira_em: new Date(Date.now() + 100000),
      usado: false,
      criado_em: new Date(),
    };
    expect(validarToken(valid)).toBe("VALIDO");
  });

  it("validarToken accepts an ISO date string from the database driver", () => {
    const valid = {
      id: "1",
      usuario_id: "u1",
      token: "abc",
      expira_em: new Date(Date.now() + 100000).toISOString(),
      usado: false,
      criado_em: new Date(),
    };
    expect(validarToken(valid)).toBe("VALIDO");
  });
});

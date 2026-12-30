import { formatarMensagemEscala, formatarMensagemSubstituicao } from "@/lib/notificacoes";

describe("formatarMensagemEscala", () => {
  it("includes the acolyte name and church name", () => {
    const msg = formatarMensagemEscala("João", "Matriz", new Date("2026-04-05T08:00:00"));
    expect(msg).toContain("João");
    expect(msg).toContain("Matriz");
  });

  it("includes formatted date and time in pt-BR", () => {
    const msg = formatarMensagemEscala("João", "Matriz", new Date("2026-04-05T08:00:00"));
    expect(msg).toMatch(/05\/04\/2026|domingo/i);
  });
});

describe("formatarMensagemSubstituicao", () => {
  it("includes church name and requester name", () => {
    const msg = formatarMensagemSubstituicao("Matriz", new Date("2026-04-05T08:00:00"), "Maria");
    expect(msg).toContain("Matriz");
    expect(msg).toContain("Maria");
  });
});

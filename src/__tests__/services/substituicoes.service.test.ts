import { precisaAprovacaoCoordenador } from "@/services/substituicoes.service";

// A regra de 24h foi retirada em 17/05/2026: assumir vaga do pool nunca precisa de aprovação.
describe("precisaAprovacaoCoordenador", () => {
  it.each([
    ["mais de 24h antes", 25 * 60 * 60 * 1000],
    ["menos de 24h antes", 23 * 60 * 60 * 1000],
    ["missa já passou", -1000],
  ])("retorna false (%s)", (_, deslocamento) => {
    expect(precisaAprovacaoCoordenador(new Date(Date.now() + deslocamento))).toBe(false);
  });
});

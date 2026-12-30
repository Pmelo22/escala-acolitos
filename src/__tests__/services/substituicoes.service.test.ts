import { precisaAprovacaoCoordenador } from "@/services/substituicoes.service";

describe("precisaAprovacaoCoordenador", () => {
  it("returns false when missa is more than 24h away", () => {
    const missaEm = new Date(Date.now() + 25 * 60 * 60 * 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(false);
  });

  it("returns true when missa is less than 24h away", () => {
    const missaEm = new Date(Date.now() + 23 * 60 * 60 * 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(true);
  });

  it("returns true when missa is in the past", () => {
    const missaEm = new Date(Date.now() - 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(true);
  });
});

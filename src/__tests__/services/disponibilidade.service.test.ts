import { getClient } from "@/lib/supabase";
import {
  criarDisponibilidade,
  deletarDisponibilidade,
  getDisponibilidade,
} from "@/services/disponibilidade.service";

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("disponibilidade.service", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("fetches restricoes, disponibilidades and preferencias for the user", async () => {
    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([{ id: "r1", tipo_restricao: "DIA_SEMANA", valor: "0", motivo: null }])
      .mockResolvedValueOnce([{ id: "d1", tipo: "DATA_ESPECIFICA", valor: "2026-04-20" }])
      .mockResolvedValueOnce([{ igreja_id: "ig1", nivel_preferencia: 3 }]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await getDisponibilidade("user-1");

    expect(result).toEqual({
      restricoes: [{ id: "r1", tipo_restricao: "DIA_SEMANA", valor: "0", motivo: null }],
      disponibilidades: [{ id: "d1", tipo: "DATA_ESPECIFICA", valor: "2026-04-20" }],
      preferencias: [{ igreja_id: "ig1", nivel_preferencia: 3 }],
    });
  });

  it("creates a disponibilidade row", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { id: "disp-1", usuario_id: "user-1", tipo: "DIA_SEMANA", valor: "1" },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await criarDisponibilidade("user-1", "DIA_SEMANA", "1");

    expect(result).toEqual({
      id: "disp-1",
      usuario_id: "user-1",
      tipo: "DIA_SEMANA",
      valor: "1",
    });
  });

  it("deletes a disponibilidade for the given user", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([]);
    mockedGetClient.mockReturnValue(mockSql as never);

    await expect(deletarDisponibilidade("disp-1", "user-1")).resolves.toBeUndefined();
    expect(mockSql).toHaveBeenCalledTimes(1);
  });
});

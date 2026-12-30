import { getClient } from "@/lib/supabase";
import { getMinhasEscalas } from "@/services/escalas.service";

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("getMinhasEscalas", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("returns the nested payload expected by dashboard and escalas pages", async () => {
    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([
        {
          id: "e1",
          status: "CONFIRMADO",
          missa_id: "m1",
          usuario_id: "user-1",
          data_hora: "2026-04-20 19:00:00+00",
          tipo: "REGULAR",
          descricao: null,
          vagas_minimas: 2,
          igreja_id: "ig1",
          igreja_nome: "Paróquia Santo Antônio",
          localizacao: "Centro",
        },
      ])
      .mockResolvedValueOnce([
        { id: "inst1", conteudo: "Entrar na procissão", frei_id: "f1", frei_nome: "Frei Wilton" },
      ])
      .mockResolvedValueOnce([
        { id: "func1", nome: "Cruz" },
      ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await getMinhasEscalas("user-1");

    expect(result).toEqual([
      {
        id: "e1",
        status: "CONFIRMADO",
        missa: {
          id: "m1",
          data_hora: "2026-04-20T19:00:00",
          tipo: "REGULAR",
          descricao: null,
          vagas_minimas: 2,
          igreja: {
            id: "ig1",
            nome: "Paróquia Santo Antônio",
            localizacao: "Centro",
          },
          instrucoes: [
            {
              id: "inst1",
              conteudo: "Entrar na procissão",
              frei: { id: "f1", nome: "Frei Wilton" },
            },
          ],
        },
        funcoes: [{ funcao: { id: "func1", nome: "Cruz" } }],
      },
    ]);
  });

  it("returns an empty array when the user has no escalas", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await getMinhasEscalas("user-1");

    expect(result).toEqual([]);
  });
});

import { getClient } from "@/lib/supabase";
import { getMissasFrei, salvarInstrucao } from "@/services/frei.service";

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("frei.service", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("returns missas in the nested shape expected by the frei agenda", async () => {
    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([
        {
          id: "m1",
          igreja_id: "ig1",
          data_hora: "2026-04-20 19:00:00+00",
          frei_id: "f1",
          tipo: "ESPECIAL",
          descricao: "Missa solene",
          _igreja_id: "ig1",
          igreja_nome: "Paróquia Santo Antônio",
          localizacao: "Centro",
        },
      ])
      .mockResolvedValueOnce([
        { id: "i1", missa_id: "m1", frei_id: "f1", conteudo: "Levar incenso" },
      ])
      .mockResolvedValueOnce([
        { id: "e1", missa_id: "m1", usuario_id: "u1", status: "CONFIRMADO", usuario_id_pk: "u1", usuario_nome: "Lucas" },
      ])
      .mockResolvedValueOnce([
        { id: "func1", nome: "Turíbulo" },
      ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const missas = await getMissasFrei("f1");

    expect(missas).toEqual([
      {
        id: "m1",
        data_hora: "2026-04-20T19:00:00",
        tipo: "ESPECIAL",
        descricao: "Missa solene",
        igreja: {
          id: "ig1",
          nome: "Paróquia Santo Antônio",
          localizacao: "Centro",
        },
        instrucoes: [{ id: "i1", conteudo: "Levar incenso" }],
        escalas: [
          {
            id: "e1",
            status: "CONFIRMADO",
            usuario: { id: "u1", nome: "Lucas" },
            funcoes: [{ funcao: { id: "func1", nome: "Turíbulo" } }],
          },
        ],
      },
    ]);
  });

  it("updates instruction when one already exists", async () => {
    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([{ id: "instrucao-existente" }])
      .mockResolvedValueOnce([
        { id: "instrucao-existente", missa_id: "m1", frei_id: "f1", conteudo: "Texto novo" },
      ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await salvarInstrucao("m1", "f1", "Texto novo");

    expect(result).toEqual({
      id: "instrucao-existente",
      missa_id: "m1",
      frei_id: "f1",
      conteudo: "Texto novo",
    });
  });
});

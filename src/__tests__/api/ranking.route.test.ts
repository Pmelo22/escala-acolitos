import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { GET } from "@/app/api/ranking/route";

jest.mock("@/lib/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("/api/ranking", () => {
  beforeEach(() => {
    mockedAuth.mockReset();
    mockedGetClient.mockReset();
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 4, 4, 12, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("uses the selected closed calendar year when periodo=ano and ano is in the past", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);

    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([{ id: "u-1", nome: "Patrick" }])
      .mockResolvedValueOnce([
        {
          id: "e-1",
          usuario_id: "u-1",
          status: "PRESENTE",
          funcoes: ["Cerimoniário 1°"],
          teve_substituicao: false,
        },
      ])
      .mockResolvedValueOnce([{ total_missas: 10 }])
      .mockResolvedValueOnce([]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await GET(new Request("http://localhost/api/ranking?periodo=ano&ano=2025") as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ano).toBe(2025);
    expect(data.inicio).toBe("2025-01-01T00:00:00");
    expect(data.fim).toBe("2026-01-01T00:00:00");
    expect(data.ranking).toEqual([
      {
        id: "u-1",
        nome: "Patrick",
        missas_servidas: 1,
        faltas: 0,
        substituicoes: 0,
        substituicoes_feitas: 0,
        pontos: 100,
      },
    ]);
  });

  it("uses the current year start and the current moment for the active year", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);

    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([{ id: "u-1", nome: "Patrick" }])
      .mockResolvedValueOnce([
        {
          id: "e-1",
          usuario_id: "u-1",
          status: "PRESENTE",
          funcoes: ["Lavabo"],
          teve_substituicao: false,
        },
        {
          id: "e-2",
          usuario_id: "u-1",
          status: "FALTOU",
          funcoes: [],
          teve_substituicao: true,
        },
      ])
      .mockResolvedValueOnce([{ total_missas: 5 }])
      .mockResolvedValueOnce([]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await GET(new Request("http://localhost/api/ranking?periodo=ano&ano=2026") as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.ano).toBe(2026);
    expect(data.inicio).toBe("2026-01-01T00:00:00");
    expect(data.fim).toBe("2026-05-04T12:00:00");
    expect(data.ranking).toEqual([
      {
        id: "u-1",
        nome: "Patrick",
        missas_servidas: 1,
        faltas: 1,
        substituicoes: 1,
        substituicoes_feitas: 0,
        pontos: 42,
      },
    ]);
  });
});

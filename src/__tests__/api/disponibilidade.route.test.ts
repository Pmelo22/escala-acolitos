import { auth } from "@/lib/auth";
import {
  criarRestricao,
  getDisponibilidade,
} from "@/services/disponibilidade.service";
import { GET, POST } from "@/app/api/disponibilidade/route";

jest.mock("@/lib/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/services/disponibilidade.service", () => ({
  getDisponibilidade: jest.fn(),
  criarRestricao: jest.fn(),
  deletarRestricao: jest.fn(),
  criarDisponibilidade: jest.fn(),
  deletarDisponibilidade: jest.fn(),
  salvarPreferencia: jest.fn(),
  deletarPreferencia: jest.fn(),
}));

const mockedAuth = auth as jest.MockedFunction<typeof auth>;
const mockedGetDisponibilidade = getDisponibilidade as jest.MockedFunction<typeof getDisponibilidade>;
const mockedCriarRestricao = criarRestricao as jest.MockedFunction<typeof criarRestricao>;

describe("/api/disponibilidade", () => {
  beforeEach(() => {
    mockedAuth.mockReset();
    mockedGetDisponibilidade.mockReset();
    mockedCriarRestricao.mockReset();
  });

  it("blocks frei users from accessing availability data", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "frei-1", perfil: "FREI" },
    } as any);

    const response = await GET();

    expect(response.status).toBe(403);
  });

  it("returns disponibilidade for acolito-like profiles", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);
    mockedGetDisponibilidade.mockResolvedValue({
      restricoes: [],
      disponibilidades: [],
      preferencias: [],
    });

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      sucesso: true,
      restricoes: [],
      disponibilidades: [],
      preferencias: [],
    });
  });

  it("blocks frei users from creating disponibilidade entries", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "frei-1", perfil: "FREI" },
    } as any);

    const response = await POST(new Request("http://localhost/api/disponibilidade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "restricao",
        tipo: "DIA_SEMANA",
        valor: "1",
      }),
    }) as any);

    expect(response.status).toBe(403);
  });

  it("creates a restriction for acolito-like profiles", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);
    mockedCriarRestricao.mockResolvedValue({
      id: "rest-1",
      usuario_id: "acolito-1",
      tipo_restricao: "DIA_SEMANA",
      valor: "1",
      motivo: "Estudo",
      turno: null,
    } as any);

    const response = await POST(new Request("http://localhost/api/disponibilidade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "restricao",
        tipo: "DIA_SEMANA",
        valor: "1",
        motivo: "Estudo",
      }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data).toEqual({
      sucesso: true,
      restricao: {
        id: "rest-1",
        usuario_id: "acolito-1",
        tipo_restricao: "DIA_SEMANA",
        valor: "1",
        motivo: "Estudo",
        turno: null,
      },
    });
  });
});

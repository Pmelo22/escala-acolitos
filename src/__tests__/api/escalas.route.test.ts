import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { PUT } from "@/app/api/escalas/route";
import {
  atualizarStatusEscala,
  corrigirEscalaHistorica,
} from "@/services/escalas.service";

jest.mock("@/lib/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

jest.mock("@/services/escalas.service", () => ({
  getMinhasEscalas: jest.fn(),
  todasAsEscalas: jest.fn(),
  criarEscala: jest.fn(),
  atualizarStatusEscala: jest.fn(),
  corrigirEscalaHistorica: jest.fn(),
  deletarEscala: jest.fn(),
  getEscalasMes: jest.fn(),
  definirFuncoesEscala: jest.fn(),
}));

const mockedAuth = auth as jest.MockedFunction<typeof auth>;
const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;
const mockedAtualizarStatusEscala = atualizarStatusEscala as jest.MockedFunction<typeof atualizarStatusEscala>;
const mockedCorrigirEscalaHistorica = corrigirEscalaHistorica as jest.MockedFunction<typeof corrigirEscalaHistorica>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("/api/escalas PUT", () => {
  beforeEach(() => {
    mockedAuth.mockReset();
    mockedGetClient.mockReset();
    mockedAtualizarStatusEscala.mockReset();
    mockedCorrigirEscalaHistorica.mockReset();
  });

  it("blocks non-admin users from correcting historical assignments", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);

    const response = await PUT(new Request("http://localhost/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId: "esc-1", usuarioId: "acolito-2" }),
    }) as any);

    expect(response.status).toBe(403);
    expect(mockedCorrigirEscalaHistorica).not.toHaveBeenCalled();
  });

  it("prevents historical corrections before the missa happens", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "coord-1", perfil: "COORDENADOR" },
    } as any);

    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { data_hora: "2099-05-09 19:00:00" },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await PUT(new Request("http://localhost/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId: "esc-1", usuarioId: "acolito-2" }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.erro).toMatch(/corrigir o histórico/i);
    expect(mockedCorrigirEscalaHistorica).not.toHaveBeenCalled();
  });

  it("allows admin-like users to correct a past escala and records it as PRESENTE", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "coord-1", perfil: "COORDENADOR" },
    } as any);

    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { data_hora: "2026-05-03 19:00:00" },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);
    mockedCorrigirEscalaHistorica.mockResolvedValue({
      id: "esc-1",
      usuario_id: "acolito-2",
      usuario_nome: "João",
      status: "PRESENTE",
    } as any);

    const response = await PUT(new Request("http://localhost/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId: "esc-1", usuarioId: "acolito-2" }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockedCorrigirEscalaHistorica).toHaveBeenCalledWith("esc-1", "acolito-2", "PRESENTE");
    expect(data).toEqual({
      sucesso: true,
      escala: {
        id: "esc-1",
        usuario_id: "acolito-2",
        usuario_nome: "João",
        status: "PRESENTE",
      },
    });
  });

  it("allows acolitos to inform absence after the missa, even when a substitution was pending", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);

    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([
        { usuario_id: "acolito-1", status: "PEDINDO_SUBSTITUICAO", data_hora: "2026-05-03 19:00:00" },
      ])
      .mockResolvedValueOnce([]);
    mockedGetClient.mockReturnValue(mockSql as never);
    mockedAtualizarStatusEscala.mockResolvedValue({
      id: "esc-1",
      usuario_id: "acolito-1",
      status: "FALTOU",
    } as any);

    const response = await PUT(new Request("http://localhost/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId: "esc-1", novoStatus: "FALTOU" }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockedAtualizarStatusEscala).toHaveBeenCalledWith("esc-1", "FALTOU");
    expect(data).toEqual({
      sucesso: true,
      escala: {
        id: "esc-1",
        usuario_id: "acolito-1",
        status: "FALTOU",
      },
    });
  });

  it("allows admin-like users to override a mistaken PRESENTE and mark the escala as FALTOU", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "coord-1", perfil: "COORDENADOR" },
    } as any);

    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { data_hora: "2026-05-03 19:00:00" },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);
    mockedAtualizarStatusEscala.mockResolvedValue({
      id: "esc-9",
      usuario_id: "acolito-1",
      status: "FALTOU",
    } as any);

    const response = await PUT(new Request("http://localhost/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId: "esc-9", novoStatus: "FALTOU" }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(mockedAtualizarStatusEscala).toHaveBeenCalledWith("esc-9", "FALTOU");
    expect(data).toEqual({
      sucesso: true,
      escala: {
        id: "esc-9",
        usuario_id: "acolito-1",
        status: "FALTOU",
      },
    });
  });
});

import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { GET, PATCH, POST } from "@/app/api/funcoes/route";

jest.mock("@/lib/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/supabase", () => ({
  getClient: jest.fn(),
}));

const mockedAuth = auth as jest.MockedFunction<typeof auth>;
const mockedGetClient = getClient as jest.MockedFunction<typeof getClient>;

function createMockSql() {
  return Object.assign(jest.fn(), {
    query: jest.fn(),
  });
}

describe("/api/funcoes", () => {
  beforeEach(() => {
    mockedAuth.mockReset();
    mockedGetClient.mockReset();
  });

  it("returns active and inactive functions for admin management", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", perfil: "ADMIN" },
    } as any);

    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { id: "func-1", nome: "Cruz", ativo: true },
      { id: "func-2", nome: "Turíbulo", ativo: false },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await GET(new Request("http://localhost/api/funcoes?incluirInativas=1") as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      sucesso: true,
      funcoes: [
        { id: "func-1", nome: "Cruz", ativo: true },
        { id: "func-2", nome: "Turíbulo", ativo: false },
      ],
    });
  });

  it("blocks non-admin users from listing inactive functions", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "acolito-1", perfil: "ACOLITO" },
    } as any);

    const response = await GET(new Request("http://localhost/api/funcoes?incluirInativas=1") as any);

    expect(response.status).toBe(403);
  });

  it("creates a function for admin users", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", perfil: "ADMIN" },
    } as any);

    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      { id: "func-3", nome: "Naveta", ativo: true },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await POST(new Request("http://localhost/api/funcoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "Naveta" }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data).toEqual({
      sucesso: true,
      funcao: { id: "func-3", nome: "Naveta", ativo: true },
    });
  });

  it("toggles the active state of an existing function", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", perfil: "ADMIN" },
    } as any);

    const mockSql = createMockSql();
    mockSql
      .mockResolvedValueOnce([{ id: "func-1", nome: "Cruz", ativo: true }])
      .mockResolvedValueOnce([{ id: "func-1", nome: "Cruz", ativo: false }]);
    mockedGetClient.mockReturnValue(mockSql as never);

    const response = await PATCH(new Request("http://localhost/api/funcoes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "func-1", ativo: false }),
    }) as any);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      sucesso: true,
      funcao: { id: "func-1", nome: "Cruz", ativo: false },
    });
  });
});

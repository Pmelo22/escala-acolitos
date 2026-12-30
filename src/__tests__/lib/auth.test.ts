import bcrypt from "bcryptjs";

// Mock Supabase so tests don't need a real DB
jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: jest.fn(),
  },
}));

// Mock db-server which uses supabase
jest.mock("@/lib/db-server", () => ({
  findUsuarioByEmail: jest.fn(),
}));

import { findUsuarioByEmail } from "@/lib/db-server";

const mockFindUsuarioByEmail = findUsuarioByEmail as jest.Mock;

async function authorize(credentials: { email: string; senha: string } | null) {
  // Replicate the authorize logic from auth.ts for isolated testing
  if (!credentials?.email || !credentials?.senha) return null;
  const usuario = await findUsuarioByEmail(credentials.email);
  if (!usuario || !usuario.ativo || !usuario.senha_hash) return null;
  const senhaValida = await bcrypt.compare(credentials.senha, usuario.senha_hash);
  if (!senhaValida) return null;
  return { id: usuario.id, name: usuario.nome, email: usuario.email, perfil: usuario.perfil };
}

describe("authorize function", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns null when credentials are missing", async () => {
    expect(await authorize(null)).toBeNull();
    expect(await authorize({ email: "", senha: "x" })).toBeNull();
  });

  it("returns null when user is not found", async () => {
    mockFindUsuarioByEmail.mockResolvedValue(null);
    expect(await authorize({ email: "x@x.com", senha: "pass" })).toBeNull();
  });

  it("returns null when user is inactive", async () => {
    mockFindUsuarioByEmail.mockResolvedValue({
      id: "1", nome: "João", email: "j@j.com", perfil: "ACOLITO",
      ativo: false, senha_hash: await bcrypt.hash("pass", 1),
    });
    expect(await authorize({ email: "j@j.com", senha: "pass" })).toBeNull();
  });

  it("returns null when senha_hash is missing", async () => {
    mockFindUsuarioByEmail.mockResolvedValue({
      id: "1", nome: "João", email: "j@j.com", perfil: "ACOLITO",
      ativo: true, senha_hash: null,
    });
    expect(await authorize({ email: "j@j.com", senha: "pass" })).toBeNull();
  });

  it("returns null on wrong password", async () => {
    mockFindUsuarioByEmail.mockResolvedValue({
      id: "1", nome: "João", email: "j@j.com", perfil: "ACOLITO",
      ativo: true, senha_hash: await bcrypt.hash("correta", 1),
    });
    expect(await authorize({ email: "j@j.com", senha: "errada" })).toBeNull();
  });

  it("returns user object on valid credentials", async () => {
    const hash = await bcrypt.hash("senha123", 1);
    mockFindUsuarioByEmail.mockResolvedValue({
      id: "abc-123", nome: "João Silva", email: "j@j.com",
      perfil: "ACOLITO", ativo: true, senha_hash: hash,
    });
    const result = await authorize({ email: "j@j.com", senha: "senha123" });
    expect(result).toEqual({
      id: "abc-123", name: "João Silva", email: "j@j.com", perfil: "ACOLITO",
    });
  });
});

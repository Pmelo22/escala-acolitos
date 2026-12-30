import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { gerarToken, gerarExpiracao, validarToken } from "@/lib/convites";
import bcrypt from "bcryptjs";
import { getCadastroUrl } from "@/lib/app-url";
import { isAdminLike } from "@/lib/auth-utils";

// POST /api/convites — coordinator creates invite for a user
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }

  const { usuarioId } = await request.json();
  if (!usuarioId) {
    return NextResponse.json({ erro: "usuarioId obrigatório" }, { status: 400 });
  }

  const token = gerarToken();
  const expiraEm = gerarExpiracao();

  try {
    const sql = getClient();
    await sql`
      INSERT INTO convites_usuario (usuario_id, token, expira_em, criado_em)
      VALUES (${usuarioId}, ${token}, ${expiraEm}, ${new Date().toISOString()})
    `;

    const link = getCadastroUrl(token);
    return NextResponse.json({ sucesso: true, link }, { status: 201 });
  } catch (error) {
    console.error("Erro ao criar convite:", error);
    return NextResponse.json({ erro: "Erro ao criar convite" }, { status: 500 });
  }
}

// PATCH /api/convites — user sets password using invite token
export async function PATCH(request: NextRequest) {
  const { token, senha } = await request.json();

  if (!token || !senha || senha.length < 6) {
    return NextResponse.json(
      { erro: "Token e senha (mín. 6 caracteres) obrigatórios" },
      { status: 400 }
    );
  }

  try {
    const sql = getClient();
    // Get invite
    const rows = await sql`SELECT * FROM convites_usuario WHERE token = ${token}`;
    const convite = rows[0] ?? null;

    if (!convite) {
      return NextResponse.json({ erro: "Convite inválido" }, { status: 404 });
    }

    const resultado = validarToken(convite as Parameters<typeof validarToken>[0]);
    if (resultado !== "VALIDO") {
      const msg = resultado === "EXPIRADO" ? "Convite expirado" : "Convite já utilizado";
      return NextResponse.json({ erro: msg }, { status: 410 });
    }

    const senhaHash = await bcrypt.hash(senha, 12);

    await sql`
      UPDATE usuarios
      SET senha_hash = ${senhaHash}
      WHERE id = ${convite.usuario_id}
    `;

    await sql`
      UPDATE convites_usuario
      SET usado = true
      WHERE id = ${convite.id}
    `;

    return NextResponse.json({ sucesso: true });
  } catch (error) {
    console.error("Erro ao validar convite:", error);
    return NextResponse.json({ erro: "Erro ao processar convite" }, { status: 500 });
  }
}

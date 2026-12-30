import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  try {
    const sql = getClient();
    const rows = await sql`
      SELECT id, nome, email, telefone, foto_url
      FROM usuarios
      WHERE id = ${session.user.id}
    `;
    const usuario = rows[0] ?? null;

    if (!usuario) return NextResponse.json({ erro: "Usuário não encontrado" }, { status: 404 });
    return NextResponse.json({ sucesso: true, usuario });
  } catch {
    return NextResponse.json({ erro: "Erro interno do servidor" }, { status: 500 });
  }
}

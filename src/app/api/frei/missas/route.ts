import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMissasFrei, salvarInstrucao } from "@/services/frei.service";
import { getClient } from "@/lib/supabase";

export async function GET() {
  const session = await auth();
  if (!session || session.user.perfil !== "FREI") {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const missas = await getMissasFrei(session.user.id);
    return NextResponse.json({ sucesso: true, missas });
  } catch (error) {
    console.error("Erro ao buscar missas do frei:", error);
    return NextResponse.json({ erro: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || session.user.perfil !== "FREI") {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const { missaId, conteudo } = await request.json();
    if (!missaId || !conteudo) {
      return NextResponse.json({ erro: "missaId e conteudo obrigatórios" }, { status: 400 });
    }

    const sql = getClient();
    const rows = await sql`
      SELECT id FROM missas
      WHERE id = ${missaId} AND frei_id = ${session.user.id}
    `;
    const missa = rows[0] ?? null;

    if (!missa) {
      return NextResponse.json({ erro: "Missa não encontrada ou não autorizado" }, { status: 403 });
    }

    const instrucao = await salvarInstrucao(missaId, session.user.id, conteudo);
    return NextResponse.json({ sucesso: true, instrucao });
  } catch (error) {
    console.error("Erro ao salvar instrução:", error);
    return NextResponse.json({ erro: "Erro interno do servidor" }, { status: 500 });
  }
}

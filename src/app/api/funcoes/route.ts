import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { auth } from "@/lib/auth";
import { isAdminLike } from "@/lib/auth-utils";
import { getClient } from "@/lib/supabase";

function validarGestaoFuncoes(session: { user: { perfil?: string | null } } | null) {
  if (!session) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  if (!isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }

  return null;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  try {
    const incluirInativas = new URL(request.url).searchParams.get("incluirInativas") === "1";
    if (incluirInativas) {
      const erroAcesso = validarGestaoFuncoes(session);
      if (erroAcesso) return erroAcesso;
    }

    const sql = getClient();
    const funcoes = incluirInativas
      ? await sql`SELECT id, nome, ativo FROM funcoes ORDER BY ativo DESC, nome ASC`
      : await sql`SELECT id, nome, ativo FROM funcoes WHERE ativo = true ORDER BY nome ASC`;

    return NextResponse.json({ sucesso: true, funcoes });
  } catch (error) {
    console.error("Erro ao buscar funções:", error);
    return NextResponse.json({ erro: "Erro ao buscar funções" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const erroAcesso = validarGestaoFuncoes(session);
  if (erroAcesso) return erroAcesso;

  try {
    const body = await request.json();
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";

    if (!nome) {
      return NextResponse.json({ erro: "nome obrigatório" }, { status: 400 });
    }

    const sql = getClient();
    const id = uuidv4();
    const [funcao] = await sql`
      INSERT INTO funcoes (id, nome, ativo)
      VALUES (${id}, ${nome}, true)
      RETURNING id, nome, ativo
    `;

    return NextResponse.json({ sucesso: true, funcao }, { status: 201 });
  } catch (error: any) {
    if (error?.code === "23505") {
      return NextResponse.json({ erro: "Já existe uma função com esse nome" }, { status: 409 });
    }

    console.error("Erro ao criar função:", error);
    return NextResponse.json({ erro: "Erro ao criar função" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  const erroAcesso = validarGestaoFuncoes(session);
  if (erroAcesso) return erroAcesso;

  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const nome = typeof body.nome === "string" ? body.nome.trim() : undefined;
    const ativo = typeof body.ativo === "boolean" ? body.ativo : undefined;

    if (!id) {
      return NextResponse.json({ erro: "id obrigatório" }, { status: 400 });
    }

    if (nome !== undefined && !nome) {
      return NextResponse.json({ erro: "nome inválido" }, { status: 400 });
    }

    if (nome === undefined && ativo === undefined) {
      return NextResponse.json({ erro: "Nenhum campo para atualizar" }, { status: 400 });
    }

    const sql = getClient();
    const [atual] = await sql`
      SELECT id, nome, ativo
      FROM funcoes
      WHERE id = ${id}
    `;

    if (!atual) {
      return NextResponse.json({ erro: "Função não encontrada" }, { status: 404 });
    }

    const [funcao] = await sql`
      UPDATE funcoes
      SET
        nome = ${nome ?? atual.nome},
        ativo = ${ativo ?? atual.ativo}
      WHERE id = ${id}
      RETURNING id, nome, ativo
    `;

    return NextResponse.json({ sucesso: true, funcao });
  } catch (error: any) {
    if (error?.code === "23505") {
      return NextResponse.json({ erro: "Já existe uma função com esse nome" }, { status: 409 });
    }

    console.error("Erro ao atualizar função:", error);
    return NextResponse.json({ erro: "Erro ao atualizar função" }, { status: 500 });
  }
}

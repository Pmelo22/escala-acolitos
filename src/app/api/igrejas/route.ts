import { NextRequest, NextResponse } from "next/server";
import { getClient } from "@/lib/supabase";
import { auth } from "@/lib/auth";
import { v4 as uuidv4 } from "uuid";
import { isAdminLike } from "@/lib/auth-utils";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

    const sql = getClient();
    const igrejas = await sql`SELECT id, nome, localizacao, foto_url FROM igrejas ORDER BY nome ASC`;

    return NextResponse.json({ sucesso: true, igrejas });
  } catch (error) {
    console.error("Erro no GET /api/igrejas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao buscar igrejas" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const { nome, localizacao, foto_url } = await request.json();
    if (!nome) return NextResponse.json({ erro: "nome obrigatório" }, { status: 400 });

    const id = uuidv4();
    const [igreja] = await sql`
      INSERT INTO igrejas (id, nome, localizacao, foto_url)
      VALUES (${id}, ${nome}, ${localizacao || null}, ${foto_url || null})
      RETURNING id, nome, localizacao, foto_url
    `;

    return NextResponse.json({ sucesso: true, igreja }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/igrejas:", error);
    return NextResponse.json({ erro: "Erro ao criar igreja" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const body = await request.json();
    const { id, nome, localizacao } = body;

    if (!id) {
      return NextResponse.json(
        { sucesso: false, erro: "id é obrigatório" },
        { status: 400 }
      );
    }

    if (!nome && !localizacao) {
      return NextResponse.json(
        { sucesso: false, erro: "Nenhum campo para atualizar" },
        { status: 400 }
      );
    }

    let igreja: Record<string, any>;

    if (nome && localizacao) {
      const [row] = await sql`
        UPDATE igrejas
        SET nome = ${nome}, localizacao = ${localizacao}
        WHERE id = ${id}
        RETURNING id, nome, localizacao
      `;
      igreja = row;
    } else if (nome) {
      const [row] = await sql`
        UPDATE igrejas
        SET nome = ${nome}
        WHERE id = ${id}
        RETURNING id, nome, localizacao
      `;
      igreja = row;
    } else {
      const [row] = await sql`
        UPDATE igrejas
        SET localizacao = ${localizacao}
        WHERE id = ${id}
        RETURNING id, nome, localizacao
      `;
      igreja = row;
    }

    return NextResponse.json({ sucesso: true, igreja });
  } catch (error) {
    console.error("Erro no PUT /api/igrejas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao atualizar igreja" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { sucesso: false, erro: "id é obrigatório" },
        { status: 400 }
      );
    }

    await sql`DELETE FROM igrejas WHERE id = ${id}`;

    return NextResponse.json({ sucesso: true, mensagem: "Igreja deletada" });
  } catch (error) {
    console.error("Erro no DELETE /api/igrejas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao deletar igreja" },
      { status: 500 }
    );
  }
}

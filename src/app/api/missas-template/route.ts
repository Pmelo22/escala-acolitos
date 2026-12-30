import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMissasTemplate, criarTemplate, atualizarTemplate, gerarMissasDoMes } from "@/services/missas.service";
import { isAdminLike } from "@/lib/auth-utils";

function isCoordOrAdmin(session: any) {
  return session && isAdminLike(session.user.perfil);
}

export async function GET() {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  try {
    const templates = await getMissasTemplate();
    return NextResponse.json({ sucesso: true, templates });
  } catch (error) {
    console.error("Erro no GET /api/missas-template:", error);
    return NextResponse.json({ erro: "Erro ao buscar templates" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  try {
    const body = await request.json();

    if (body.acao === "gerar") {
      const { mes, ano } = body;
      if (!mes || !ano || typeof mes !== "number" || typeof ano !== "number") {
        return NextResponse.json({ erro: "mes e ano obrigatórios e devem ser números" }, { status: 400 });
      }
      const result = await gerarMissasDoMes(mes, ano);
      return NextResponse.json({ sucesso: true, ...result });
    }

    const template = await criarTemplate({
      igrejaId: body.igrejaId,
      freiId: body.freiId,
      diaSemana: body.diaSemana,
      horario: body.horario,
      vagasMinimas: body.vagasMinimas ?? 2,
      semanaDoMes: body.semanaDoMes,
      pularSemanaDoMes: body.pularSemanaDoMes,
      aviso: body.aviso,
    });
    return NextResponse.json({ sucesso: true, template }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/missas-template:", error);
    return NextResponse.json({ erro: "Erro ao processar template" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  try {
    const { id, ...data } = await request.json();
    if (!id) return NextResponse.json({ erro: "id obrigatório" }, { status: 400 });
    const template = await atualizarTemplate(id, data);
    return NextResponse.json({ sucesso: true, template });
  } catch (error) {
    console.error("Erro no PATCH /api/missas-template:", error);
    return NextResponse.json({ erro: "Erro ao atualizar template" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getMissasDoMes,
  getMissasPeriodo,
  getMissasComOcorrencias,
  criarMissaAvulsa,
  editarMissa,
  deletarMissa,
} from "@/services/missas.service";
import { isAdminLike } from "@/lib/auth-utils";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const dataInicio = searchParams.get("dataInicio");
    const dataFim    = searchParams.get("dataFim");

    if (dataInicio && dataFim) {
      if (searchParams.get("comOcorrencias") === "1" &&
          isAdminLike(session.user.perfil as string)) {
        const missas = await getMissasComOcorrencias(dataInicio, dataFim);
        return NextResponse.json({ sucesso: true, missas });
      }
      const missas = await getMissasPeriodo(dataInicio, dataFim);
      return NextResponse.json({ sucesso: true, missas });
    }

    const mes      = searchParams.get("mes");
    const ano      = searchParams.get("ano");
    const igrejaId = searchParams.get("igrejaId") ?? undefined;
    if (!mes || !ano) return NextResponse.json({ erro: "mes e ano obrigatórios" }, { status: 400 });
    const missas = await getMissasDoMes(parseInt(mes), parseInt(ano), igrejaId);
    return NextResponse.json(
      { sucesso: true, missas },
      // Cache privado: 60s fresh, servível por mais 5min enquanto revalida em bg
      { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } }
    );
  } catch (error) {
    console.error("Erro no GET /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao buscar missas" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const body = await request.json();
    if (!body.dataHora) return NextResponse.json({ erro: "dataHora é obrigatório" }, { status: 400 });
    const missa = await criarMissaAvulsa({
      igrejaId:     body.igrejaId,
      freiId:       body.freiId,
      dataHora:     body.dataHora as string,
      vagasMinimas: body.vagasMinimas ?? 2,
      descricao:    body.descricao,
      templateId:   body.templateId,
      tipo:         body.tipo ?? "ESPECIAL",
    });
    return NextResponse.json({ sucesso: true, missa }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao criar missa" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const body = await request.json();
    const { id, dataHora, freiId, vagasMinimas, descricao, igrejaId } = body;
    if (!id) return NextResponse.json({ erro: "id é obrigatório" }, { status: 400 });
    const missa = await editarMissa(id, {
      dataHora:    dataHora as string | undefined,
      freiId,
      vagasMinimas,
      descricao,
      igrejaId,
    });
    return NextResponse.json({ sucesso: true, missa });
  } catch (error) {
    console.error("Erro no PATCH /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao editar missa" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ erro: "id é obrigatório" }, { status: 400 });
    await deletarMissa(id);
    return NextResponse.json({ sucesso: true });
  } catch (error: any) {
    console.error("Erro no DELETE /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao excluir missa" }, { status: 500 });
  }
}

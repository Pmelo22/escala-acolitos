import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAcolitoLike } from "@/lib/auth-utils";
import {
  getDisponibilidade,
  criarRestricao,
  deletarRestricao,
  criarDisponibilidade,
  deletarDisponibilidade,
  salvarPreferencia,
  deletarPreferencia,
  TipoRestricao,
} from "@/services/disponibilidade.service";

const TIPOS_VALIDOS = ["DIA_SEMANA", "DATA_ESPECIFICA"] as const;

function validarAcessoDisponibilidade(session: { user: { perfil?: string | null } } | null) {
  if (!session) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  if (!isAcolitoLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }

  return null;
}

export async function GET() {
  const session = await auth();
  const erroAcesso = validarAcessoDisponibilidade(session);
  if (erroAcesso) return erroAcesso;
  try {
    const usuarioId = session!.user.id;
    const data = await getDisponibilidade(usuarioId);
    return NextResponse.json({ sucesso: true, ...data });
  } catch (error) {
    console.error("Erro no GET /api/disponibilidade:", error);
    return NextResponse.json({ erro: "Erro ao buscar disponibilidade" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const erroAcesso = validarAcessoDisponibilidade(session);
  if (erroAcesso) return erroAcesso;
  try {
    const usuarioId = session!.user.id;
    const body = await request.json();
    const { tipo, valor, motivo, acao, igrejaId, nivelPreferencia } = body;

    if (acao === "restricao" || acao === "disponibilidade") {
      if (!tipo || !valor || !TIPOS_VALIDOS.includes(tipo)) {
        return NextResponse.json({ erro: "Tipo ou valor inválido" }, { status: 400 });
      }
    }
    if (acao === "preferencia") {
      if (!igrejaId || !nivelPreferencia || ![1, 2, 3].includes(nivelPreferencia)) {
        return NextResponse.json({ erro: "Parâmetros de preferência inválidos" }, { status: 400 });
      }
    }

    if (acao === "restricao") {
      const turno = body.turno ?? null; // 'MANHA' | 'TARDE' | 'NOITE' | null
      const result = await criarRestricao(usuarioId, tipo as TipoRestricao, valor, motivo, turno);
      return NextResponse.json({ sucesso: true, restricao: result }, { status: 201 });
    }
    if (acao === "disponibilidade") {
      const result = await criarDisponibilidade(usuarioId, tipo as TipoRestricao, valor);
      return NextResponse.json({ sucesso: true, disponibilidade: result }, { status: 201 });
    }
    if (acao === "preferencia") {
      const result = await salvarPreferencia(usuarioId, igrejaId, nivelPreferencia);
      return NextResponse.json({ sucesso: true, preferencia: result }, { status: 201 });
    }
    return NextResponse.json({ erro: "acao inválida" }, { status: 400 });
  } catch (error) {
    console.error("Erro no POST /api/disponibilidade:", error);
    return NextResponse.json({ erro: "Erro ao salvar disponibilidade" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  const erroAcesso = validarAcessoDisponibilidade(session);
  if (erroAcesso) return erroAcesso;
  try {
    const usuarioId = session!.user.id;
    const { searchParams } = new URL(request.url);
    const acao = searchParams.get("acao");
    const id = searchParams.get("id");
    const igrejaId = searchParams.get("igrejaId");

    if (acao === "restricao" && id) {
      await deletarRestricao(id, usuarioId);
      return NextResponse.json({ sucesso: true });
    }
    if (acao === "disponibilidade" && id) {
      await deletarDisponibilidade(id, usuarioId);
      return NextResponse.json({ sucesso: true });
    }
    if (acao === "preferencia" && igrejaId) {
      await deletarPreferencia(usuarioId, igrejaId);
      return NextResponse.json({ sucesso: true });
    }
    return NextResponse.json({ erro: "Parâmetros inválidos" }, { status: 400 });
  } catch (error) {
    console.error("Erro no DELETE /api/disponibilidade:", error);
    return NextResponse.json({ erro: "Erro ao deletar disponibilidade" }, { status: 500 });
  }
}

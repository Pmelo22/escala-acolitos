import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdminLike } from "@/lib/auth-utils";
import { getClient } from "@/lib/supabase";
import {
  criarSolicitacaoSubstituicao,
  getVagasAbertas,
  assumirVagaPool,
  cancelarSubstituicaoPorUsuario,
  solicitarTrocaDireta,
  aceitarTrocaDireta,
  recusarTrocaDireta,
  getTrocasDiretas,
  getSubstituicoesPorUsuario,
  getSubstituicoesPendentes,
  aprovarSubstituicao,
  recusarSubstituicao,
} from "@/services/substituicoes.service";

function responderErro(error: unknown) {
  const mensagem = error instanceof Error ? error.message : "Erro ao processar substituição";
  if (mensagem === "Não autorizado") {
    return NextResponse.json({ erro: mensagem }, { status: 403 });
  }
  if (mensagem.includes("não encontrada")) {
    return NextResponse.json({ erro: mensagem }, { status: 404 });
  }
  if (
    mensagem.includes("não pode") ||
    mensagem.includes("já realizada") ||
    mensagem.includes("precisa estar confirmada") ||
    mensagem.includes("em andamento") ||
    mensagem.includes("Vaga não disponível")
  ) {
    return NextResponse.json({ erro: mensagem }, { status: 400 });
  }
  return NextResponse.json({ erro: "Erro ao processar substituição" }, { status: 500 });
}

async function processarAcao(
  body: any,
  session: { user: { id: string; perfil: string } }
) {
  const { acao, escalaOrigemId, usuarioSubstitutoId, substituicaoId } = body;
  const usuarioId = session.user.id;
  const perfil = session.user.perfil as string;
  const adminLike = isAdminLike(perfil);

  if (acao === "solicitar") {
    if (!escalaOrigemId) {
      return NextResponse.json({ erro: "escalaOrigemId obrigatório" }, { status: 400 });
    }
    const sub = await criarSolicitacaoSubstituicao(escalaOrigemId, usuarioId);
    return NextResponse.json({ sucesso: true, substituicao: sub }, { status: 201 });
  }

  if (acao === "assumir-pool") {
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    const result = await assumirVagaPool(substituicaoId, usuarioId);
    return NextResponse.json({ sucesso: true, ...result });
  }

  if (acao === "troca-direta") {
    if (!escalaOrigemId || !usuarioSubstitutoId) {
      return NextResponse.json(
        { erro: "escalaOrigemId e usuarioSubstitutoId são obrigatórios" },
        { status: 400 }
      );
    }
    const sub = await solicitarTrocaDireta(escalaOrigemId, usuarioId, usuarioSubstitutoId);

    // Notify the target acólito about the direct trade request
    void (async () => {
      try {
        const sqlTroca = getClient();
        const [alvoRows, solicitanteRows, missaRows] = await Promise.all([
          sqlTroca`SELECT nome, telefone FROM usuarios WHERE id = ${usuarioSubstitutoId}`,
          sqlTroca`SELECT nome FROM usuarios WHERE id = ${usuarioId}`,
          sqlTroca`
            SELECT m.data_hora, i.nome AS igreja_nome
            FROM escalas e
            LEFT JOIN missas m ON e.missa_id = m.id
            LEFT JOIN igrejas i ON m.igreja_id = i.id
            WHERE e.id = ${escalaOrigemId}
          `,
        ]);
        if (alvoRows[0] && solicitanteRows[0] && missaRows[0]) {
          const { notificarTrocaDiretaRecebida } = await import("@/lib/notificacoes");
          await notificarTrocaDiretaRecebida({
            telefone: (alvoRows[0].telefone as string | null) ?? null,
            nome: alvoRows[0].nome as string,
            nomeSolicitante: solicitanteRows[0].nome as string,
            nomeIgreja: (missaRows[0].igreja_nome as string) ?? "",
            dataHora: new Date(missaRows[0].data_hora as string),
          });
        }
      } catch (err) {
        console.error("Erro ao notificar troca direta:", err);
      }
    })();

    return NextResponse.json({ sucesso: true, substituicao: sub }, { status: 201 });
  }

  if (acao === "recusar-troca") {
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    const result = await recusarTrocaDireta(substituicaoId, usuarioId);
    return NextResponse.json({ sucesso: true, ...result });
  }

  if (acao === "aceitar-troca") {
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    const result = await aceitarTrocaDireta(substituicaoId, usuarioId);
    return NextResponse.json({ sucesso: true, ...result });
  }

  if (acao === "cancelar") {
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    const sub = await cancelarSubstituicaoPorUsuario(substituicaoId, usuarioId, adminLike);
    return NextResponse.json({ sucesso: true, substituicao: sub });
  }

  if (acao === "aprovar") {
    if (!adminLike) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    // Fetch notification data before updating
    const sqlAprovar = getClient();
    const rowsAprovar = await sqlAprovar`
      SELECT u.nome, u.email, m.data_hora, i.nome AS igreja_nome
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas i ON m.igreja_id = i.id
      LEFT JOIN usuarios u ON s.usuario_solicitante_id = u.id
      WHERE s.id = ${substituicaoId}
    `;
    await aprovarSubstituicao(substituicaoId);
    if (rowsAprovar[0]) {
      const r = rowsAprovar[0];
      void import("@/lib/notificacoes").then(({ notificarSubstituicaoResolvida }) =>
        notificarSubstituicaoResolvida({
          email: r.email as string,
          nome: r.nome as string,
          aprovada: true,
          nomeIgreja: (r.igreja_nome as string) ?? "",
          dataHora: new Date(r.data_hora as string),
        }).catch((err: Error) => console.error("Erro ao notificar aprovação:", err))
      );
    }
    return NextResponse.json({ sucesso: true });
  }

  if (acao === "recusar") {
    if (!adminLike) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
    if (!substituicaoId) {
      return NextResponse.json({ erro: "substituicaoId obrigatório" }, { status: 400 });
    }
    // Fetch notification data before updating
    const sqlRecusar = getClient();
    const rowsRecusar = await sqlRecusar`
      SELECT u.nome, u.email, m.data_hora, i.nome AS igreja_nome
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas i ON m.igreja_id = i.id
      LEFT JOIN usuarios u ON s.usuario_solicitante_id = u.id
      WHERE s.id = ${substituicaoId}
    `;
    await recusarSubstituicao(substituicaoId);
    if (rowsRecusar[0]) {
      const r = rowsRecusar[0];
      void import("@/lib/notificacoes").then(({ notificarSubstituicaoResolvida }) =>
        notificarSubstituicaoResolvida({
          email: r.email as string,
          nome: r.nome as string,
          aprovada: false,
          nomeIgreja: (r.igreja_nome as string) ?? "",
          dataHora: new Date(r.data_hora as string),
        }).catch((err: Error) => console.error("Erro ao notificar recusa:", err))
      );
    }
    return NextResponse.json({ sucesso: true });
  }

  return NextResponse.json({ erro: "acao inválida" }, { status: 400 });
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get("tipo");
    const usuarioId = session.user.id;

    if (tipo === "pendentes") {
      if (!isAdminLike(session.user.perfil as string)) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      const pendentes = await getSubstituicoesPendentes();
      return NextResponse.json({ sucesso: true, pendentes });
    }
    if (tipo === "pool") {
      const vagas = await getVagasAbertas();
      return NextResponse.json({ sucesso: true, vagas });
    }
    if (tipo === "trocas-diretas") {
      const trocas = await getTrocasDiretas(usuarioId);
      return NextResponse.json({ sucesso: true, trocas });
    }
    const subs = await getSubstituicoesPorUsuario(usuarioId);
    return NextResponse.json({ sucesso: true, substituicoes: subs });
  } catch (error) {
    console.error("Erro no GET /api/substituicoes:", error);
    return NextResponse.json({ erro: "Erro ao buscar substituições" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const body = await request.json();
    return await processarAcao(body, session);
  } catch (error) {
    console.error("Erro no POST /api/substituicoes:", error);
    return responderErro(error);
  }
}

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const body = await request.json();
    return await processarAcao(body, session);
  } catch (error) {
    console.error("Erro no PUT /api/substituicoes:", error);
    return responderErro(error);
  }
}

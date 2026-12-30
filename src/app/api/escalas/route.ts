import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdminLike } from "@/lib/auth-utils";
import { gerarEscalasPeriodo as gerarEscalas } from "@/services/algoritmo-escala.service";
import { getClient } from "@/lib/supabase";
import {
  getMinhasEscalas,
  todasAsEscalas,
  criarEscala,
  atualizarStatusEscala,
  corrigirEscalaHistorica,
  deletarEscala,
  getEscalasMes,
  definirFuncoesEscala,
} from "@/services/escalas.service";

const STATUS_ESCALA_PERMITIDOS = ["CONFIRMADO", "PRESENTE", "PEDINDO_SUBSTITUICAO", "SUBSTITUIDO", "FALTOU"];

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const perfil = session.user.perfil as string;
    const { searchParams } = new URL(request.url);

    const tipo = searchParams.get("tipo"); // "minhas" ou "todas"
    if (tipo === "minhas") {
      const escalas = await getMinhasEscalas(session.user.id);
      return NextResponse.json({ sucesso: true, escalas });
    }

    const missaId = searchParams.get("missaId");
    if (missaId) {
      if (!isAdminLike(perfil)) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      const sql = getClient();
      const escalasRaw = await sql`
        SELECT e.id, e.usuario_id, e.status,
               u.nome AS usuario_nome,
               (SELECT ef.funcao_id FROM escala_funcoes ef WHERE ef.escala_id = e.id LIMIT 1) AS funcao_id,
               (SELECT f.nome FROM escala_funcoes ef JOIN funcoes f ON ef.funcao_id = f.id WHERE ef.escala_id = e.id LIMIT 1) AS funcao_nome
        FROM escalas e
        LEFT JOIN usuarios u ON e.usuario_id = u.id
        WHERE e.missa_id = ${missaId}
      `;
      return NextResponse.json({ sucesso: true, escalas: escalasRaw });
    }

    const mes = searchParams.get("mes");
    const ano = searchParams.get("ano");

    if (mes && ano) {
      if (!isAdminLike(perfil)) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      const escalas = await getEscalasMes(
        parseInt(mes),
        parseInt(ano),
        searchParams.get("igrejaId") || undefined
      );
      return NextResponse.json({ sucesso: true, escalas });
    }

    if (!isAdminLike(perfil)) {
      return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
    }
    const escalas = await todasAsEscalas();
    return NextResponse.json({ sucesso: true, escalas });
  } catch (error) {
    console.error("Erro no GET /api/escalas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao buscar escalas" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const body = await request.json();
    const { missaId, usuarioId, acao } = body;

    if (!isAdminLike(session.user.perfil as string)) {
      return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
    }

    if (acao === "gerar") {
      const { dataInicio, dataFim } = body;
      if (!dataInicio || !dataFim) {
        return NextResponse.json(
          { sucesso: false, erro: "dataInicio e dataFim são obrigatórios" },
          { status: 400 }
        );
      }
      // Garante que o último dia seja incluído por completo (T23:59:59)
      const inicioNorm = dataInicio.includes("T") ? dataInicio : `${dataInicio}T00:00:00`;
      const fimNorm    = dataFim.includes("T")    ? dataFim    : `${dataFim}T23:59:59`;
      const resultado = await gerarEscalas(inicioNorm, fimNorm);
      return NextResponse.json(resultado);
    }

    if (!missaId || !usuarioId) {
      return NextResponse.json(
        { sucesso: false, erro: "missaId e usuarioId são obrigatórios" },
        { status: 400 }
      );
    }

    const escala = await criarEscala(missaId, usuarioId);

    // Fire notification without blocking the response
    void (async () => {
      try {
        const sql = getClient();
        const [usuarioRows, missaRows] = await Promise.all([
          sql`SELECT nome, email, telefone FROM usuarios WHERE id = ${usuarioId}`,
          sql`
            SELECT m.data_hora, i.nome AS igreja_nome
            FROM missas m
            LEFT JOIN igrejas i ON m.igreja_id = i.id
            WHERE m.id = ${missaId}
          `,
        ]);
        if (usuarioRows[0] && missaRows[0]) {
          const { notificarAcolitoEscalado } = await import("@/lib/notificacoes");
          await notificarAcolitoEscalado({
            email: usuarioRows[0].email as string,
            telefone: (usuarioRows[0].telefone as string | null) ?? null,
            nome: usuarioRows[0].nome as string,
            nomeIgreja: (missaRows[0].igreja_nome as string) ?? "",
            dataHora: new Date(missaRows[0].data_hora as string),
          });
        }
      } catch (err) {
        console.error("Erro ao enviar notificação de escala manual:", err);
      }
    })();

    return NextResponse.json({ sucesso: true, escala }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/escalas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao criar escala" },
      { status: 500 }
    );
  }
}

/** PATCH — define as funções de uma escala existente */
export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const { escalaId, funcaoIds } = await request.json();
    if (!escalaId) return NextResponse.json({ erro: "escalaId obrigatório" }, { status: 400 });
    await definirFuncoesEscala(escalaId, funcaoIds ?? []);
    return NextResponse.json({ sucesso: true });
  } catch (error) {
    console.error("Erro no PATCH /api/escalas:", error);
    return NextResponse.json({ erro: "Erro ao atualizar funções" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  try {
    const body = await request.json();
    const { escalaId, novoStatus, usuarioId } = body;

    if (!escalaId || (!novoStatus && !usuarioId)) {
      return NextResponse.json(
        { sucesso: false, erro: "escalaId e novoStatus ou usuarioId são obrigatórios" },
        { status: 400 }
      );
    }

    if (novoStatus && !STATUS_ESCALA_PERMITIDOS.includes(novoStatus)) {
      return NextResponse.json(
        { sucesso: false, erro: "Status de escala inválido" },
        { status: 400 }
      );
    }

    const isAdmin = isAdminLike(session.user.perfil as string);

    if (usuarioId) {
      if (!isAdmin) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      const sql = getClient();
      const rows = await sql`
        SELECT m.data_hora
        FROM escalas e
        LEFT JOIN missas m ON e.missa_id = m.id
        WHERE e.id = ${escalaId}
      `;
      if (!rows[0]?.data_hora || new Date(rows[0].data_hora as string).getTime() > Date.now()) {
        return NextResponse.json(
          { erro: "Só é possível corrigir o histórico após o horário da missa" },
          { status: 400 }
        );
      }

      const escala = await corrigirEscalaHistorica(escalaId, usuarioId, "PRESENTE");
      return NextResponse.json({ sucesso: true, escala });
    }

    // Acólitos can only mark their own escala as PRESENTE/FALTOU after the missa happens
    if (!isAdmin) {
      if (!["PRESENTE", "FALTOU"].includes(novoStatus)) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      const sql = getClient();
      const rows = await sql`
        SELECT e.usuario_id, e.status, m.data_hora
        FROM escalas e
        LEFT JOIN missas m ON e.missa_id = m.id
        WHERE e.id = ${escalaId}
      `;
      if (!rows[0] || rows[0].usuario_id !== session.user.id) {
        return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
      }
      if (!["CONFIRMADO", "PEDINDO_SUBSTITUICAO", "SUBSTITUIDO"].includes(rows[0].status as string)) {
        return NextResponse.json({ erro: "A escala não pode mais ser atualizada" }, { status: 400 });
      }
      if (!rows[0].data_hora || new Date(rows[0].data_hora as string).getTime() > Date.now()) {
        return NextResponse.json(
          { erro: "Você só pode atualizar sua presença após o horário da missa" },
          { status: 400 }
        );
      }

      if (rows[0].status === "PEDINDO_SUBSTITUICAO") {
        await sql`
          UPDATE substituicoes
          SET status = 'CANCELADA'
          WHERE escala_origem_id = ${escalaId}
            AND status NOT IN ('CONCLUIDA', 'CANCELADA')
        `;
      }
    } else if (novoStatus === "FALTOU") {
      const sql = getClient();
      const rows = await sql`
        SELECT m.data_hora
        FROM escalas e
        LEFT JOIN missas m ON e.missa_id = m.id
        WHERE e.id = ${escalaId}
      `;
      if (!rows[0]?.data_hora || new Date(rows[0].data_hora as string).getTime() > Date.now()) {
        return NextResponse.json(
          { erro: "Só é possível marcar falta após o horário da missa" },
          { status: 400 }
        );
      }
    }

    const escala = await atualizarStatusEscala(escalaId, novoStatus);
    return NextResponse.json({ sucesso: true, escala });
  } catch (error) {
    console.error("Erro no PUT /api/escalas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao atualizar escala" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  if (!isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(request.url);

    // Undo auto-generated escalas for a period
    if (searchParams.get("desfazer") === "1") {
      const dataInicio = searchParams.get("dataInicio");
      const dataFim = searchParams.get("dataFim");
      if (!dataInicio || !dataFim) {
        return NextResponse.json(
          { sucesso: false, erro: "dataInicio e dataFim são obrigatórios" },
          { status: 400 }
        );
      }
      const sql = getClient();
      const deletadas = await sql`
        DELETE FROM escalas
        WHERE gerado_automaticamente = TRUE
          AND missa_id IN (
            SELECT id FROM missas
            WHERE data_hora >= ${dataInicio.includes("T") ? dataInicio : dataInicio + "T00:00:00"}
              AND data_hora <= ${dataFim.includes("T") ? dataFim : dataFim + "T23:59:59"}
          )
        RETURNING id
      `;
      return NextResponse.json({ sucesso: true, deletadas: deletadas.length });
    }

    const escalaId = searchParams.get("id");
    if (!escalaId) {
      return NextResponse.json(
        { sucesso: false, erro: "id é obrigatório" },
        { status: 400 }
      );
    }

    await deletarEscala(escalaId);
    return NextResponse.json({ sucesso: true, mensagem: "Escala deletada" });
  } catch (error) {
    console.error("Erro no DELETE /api/escalas:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao deletar escala" },
      { status: 500 }
    );
  }
}

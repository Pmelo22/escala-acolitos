import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { isAdminLike } from "@/lib/auth-utils";

/** GET — lista contestações: acólito vê as suas, admin vê todas pendentes */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const sql = getClient();
  const { searchParams } = new URL(request.url);
  const isAdmin = isAdminLike(session.user.perfil as string);

  try {
    if (isAdmin) {
      const rows = await sql`
        SELECT
          c.id, c.status, c.mensagem, c.criado_em, c.resolvido_em,
          c.escala_id,
          u.nome AS usuario_nome, u.email AS usuario_email,
          m.data_hora, ig.nome AS igreja_nome,
          f.nome AS funcao_nome
        FROM contestacoes_falta c
        LEFT JOIN escalas e ON c.escala_id = e.id
        LEFT JOIN missas m ON e.missa_id = m.id
        LEFT JOIN igrejas ig ON m.igreja_id = ig.id
        LEFT JOIN usuarios u ON c.usuario_id = u.id
        LEFT JOIN funcoes f ON c.funcao_id = f.id
        WHERE c.status = 'PENDENTE'
        ORDER BY c.criado_em ASC
      `;
      return NextResponse.json({ sucesso: true, contestacoes: rows });
    }

    // Acólito vê o histórico das suas contestações (último mês)
    const rows = await sql`
      SELECT
        c.id, c.status, c.mensagem, c.criado_em, c.resolvido_em,
        c.escala_id,
        m.data_hora, ig.nome AS igreja_nome,
        f.nome AS funcao_nome
      FROM contestacoes_falta c
      LEFT JOIN escalas e ON c.escala_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN funcoes f ON c.funcao_id = f.id
      WHERE c.usuario_id = ${session.user.id}
      ORDER BY c.criado_em DESC
      LIMIT 30
    `;
    return NextResponse.json({ sucesso: true, contestacoes: rows });
  } catch (error) {
    console.error("Erro no GET /api/contestacoes:", error);
    return NextResponse.json({ erro: "Erro ao buscar contestações" }, { status: 500 });
  }
}

/** POST — acólito contesta participação em uma missa:
 *  { missaId, funcaoId, mensagem }
 *  Funciona para qualquer missa dos últimos 30 dias, com ou sem escala registrada.
 *  Se não houver escala, cria uma com status FALTOU vinculada à contestação.
 */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const sql = getClient();
  try {
    const { missaId, funcaoId, mensagem } = await request.json();

    if (!missaId) {
      return NextResponse.json({ erro: "missaId obrigatório" }, { status: 400 });
    }
    if (!funcaoId) {
      return NextResponse.json({ erro: "A função exercida é obrigatória" }, { status: 400 });
    }
    if (!mensagem || !String(mensagem).trim()) {
      return NextResponse.json({ erro: "Observação obrigatória — explique por que está contestando" }, { status: 400 });
    }

    // Verifica que a missa existe e aconteceu nos últimos 30 dias
    const [missa] = await sql`
      SELECT id, data_hora FROM missas WHERE id = ${missaId}
    `;
    if (!missa) return NextResponse.json({ erro: "Missa não encontrada" }, { status: 404 });

    const missaDate = new Date(missa.data_hora as string);
    if (missaDate.getTime() > Date.now()) {
      return NextResponse.json({ erro: "Não é possível contestar missa futura" }, { status: 400 });
    }
    const diffDias = (Date.now() - missaDate.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDias > 30) {
      return NextResponse.json({ erro: "Só é possível contestar missas dos últimos 30 dias" }, { status: 400 });
    }

    // Busca ou cria escala do usuário para essa missa
    const [escalaExistente] = await sql`
      SELECT id, status FROM escalas
      WHERE missa_id = ${missaId} AND usuario_id = ${session.user.id}
      LIMIT 1
    `;

    let escalaId: string;
    if (escalaExistente) {
      escalaId = escalaExistente.id as string;
    } else {
      // Usuário serviu informalmente — cria escala FALTOU para registrar
      const { v4: uuidv4 } = await import("uuid");
      const novaId = uuidv4();
      await sql`
        INSERT INTO escalas (id, missa_id, usuario_id, status, gerado_automaticamente)
        VALUES (${novaId}, ${missaId}, ${session.user.id}, 'FALTOU', FALSE)
      `;
      escalaId = novaId;
    }

    // Verifica duplicata de contestação ativa para essa escala
    const [existente] = await sql`
      SELECT id FROM contestacoes_falta
      WHERE escala_id = ${escalaId}
        AND status IN ('PENDENTE', 'APROVADA')
    `;
    if (existente) {
      return NextResponse.json({ erro: "Já existe uma contestação ativa para esta missa" }, { status: 409 });
    }

    const [contestacao] = await sql`
      INSERT INTO contestacoes_falta (escala_id, usuario_id, funcao_id, mensagem)
      VALUES (${escalaId}, ${session.user.id}, ${funcaoId ?? null}, ${String(mensagem).trim()})
      RETURNING id, status, criado_em
    `;

    return NextResponse.json({ sucesso: true, contestacao }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/contestacoes:", error);
    return NextResponse.json({ erro: "Erro ao criar contestação" }, { status: 500 });
  }
}

/** PUT — coordenador resolve contestação: { contestacaoId, acao: "aprovar"|"rejeitar" } */
export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }

  const sql = getClient();
  try {
    const { contestacaoId, acao } = await request.json();
    if (!contestacaoId || !["aprovar", "rejeitar"].includes(acao)) {
      return NextResponse.json({ erro: "contestacaoId e acao (aprovar|rejeitar) obrigatórios" }, { status: 400 });
    }

    const [contestacao] = await sql`
      SELECT id, escala_id, funcao_id, status FROM contestacoes_falta WHERE id = ${contestacaoId}
    `;
    if (!contestacao) return NextResponse.json({ erro: "Contestação não encontrada" }, { status: 404 });
    if (contestacao.status !== "PENDENTE") {
      return NextResponse.json({ erro: "Contestação já foi resolvida" }, { status: 400 });
    }

    const novoStatus = acao === "aprovar" ? "APROVADA" : "REJEITADA";

    await sql`
      UPDATE contestacoes_falta
      SET status = ${novoStatus}, resolvido_em = NOW(), resolvido_por = ${session.user.id}
      WHERE id = ${contestacaoId}
    `;

    if (acao === "aprovar") {
      // Muda a escala para PRESENTE e atribui a função informada
      await sql`UPDATE escalas SET status = 'PRESENTE' WHERE id = ${contestacao.escala_id}`;
      if (contestacao.funcao_id) {
        await sql`
          INSERT INTO escala_funcoes (escala_id, funcao_id)
          VALUES (${contestacao.escala_id}, ${contestacao.funcao_id})
          ON CONFLICT DO NOTHING
        `;
      }
    }

    return NextResponse.json({ sucesso: true, novoStatus });
  } catch (error) {
    console.error("Erro no PUT /api/contestacoes:", error);
    return NextResponse.json({ erro: "Erro ao resolver contestação" }, { status: 500 });
  }
}

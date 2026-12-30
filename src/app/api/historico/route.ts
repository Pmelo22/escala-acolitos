import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";

const PONTOS_POR_FUNCAO: Record<string, number> = {
  "cerimoniario 1": 100, "cerimoniario 2": 90, "turibulo": 88,
  "mitra": 84, "baculo": 84, "librifero": 82, "cruz": 78,
  "velas": 74, "aspersao": 72, "credencia": 70, "naveta": 68,
  "lavabo": 62, "sineta": 60,
};

function normalizarFuncao(nome: string) {
  return (nome ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/°/g, "").trim().toLowerCase();
}

function pontosFuncao(funcoes: string[]): number {
  if (!funcoes.length) return 70;
  return funcoes.reduce((max, f) => Math.max(max, PONTOS_POR_FUNCAO[normalizarFuncao(f)] ?? 70), 0);
}

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const sql = getClient();
  const usuarioId = session.user.id;

  try {
    // Missas servidas (PRESENTE ou SUBSTITUIDO legado)
    const missasServidas = await sql`
      SELECT
        e.id AS escala_id,
        e.status,
        m.data_hora,
        ig.nome AS igreja_nome,
        COALESCE(
          ARRAY_AGG(f.nome ORDER BY f.nome) FILTER (WHERE f.nome IS NOT NULL),
          ARRAY[]::text[]
        ) AS funcoes
      FROM escalas e
      JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN escala_funcoes ef ON ef.escala_id = e.id
      LEFT JOIN funcoes f ON f.id = ef.funcao_id
      WHERE e.usuario_id = ${usuarioId}
        AND e.status IN ('PRESENTE', 'SUBSTITUIDO')
        AND m.data_hora <= NOW()
      GROUP BY e.id, e.status, m.data_hora, ig.nome
      ORDER BY m.data_hora DESC
      LIMIT 50
    `;

    // Faltas
    const faltas = await sql`
      SELECT
        e.id AS escala_id,
        m.data_hora,
        ig.nome AS igreja_nome,
        EXISTS(
          SELECT 1 FROM substituicoes s WHERE s.escala_origem_id = e.id
        ) AS teve_substituicao
      FROM escalas e
      JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      WHERE e.usuario_id = ${usuarioId}
        AND e.status = 'FALTOU'
        AND m.data_hora <= NOW()
      ORDER BY m.data_hora DESC
      LIMIT 50
    `;

    // Substituições feitas (o usuário substituiu alguém)
    const subFeitas = await sql`
      SELECT
        s.id,
        s.resolvido_em,
        m.data_hora,
        ig.nome AS igreja_nome,
        sol.nome AS solicitante_nome,
        COALESCE(
          ARRAY_AGG(f.nome ORDER BY f.nome) FILTER (WHERE f.nome IS NOT NULL),
          ARRAY[]::text[]
        ) AS funcoes
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN usuarios sol ON s.usuario_solicitante_id = sol.id
      LEFT JOIN escala_funcoes ef ON ef.escala_id = e.id
      LEFT JOIN funcoes f ON f.id = ef.funcao_id
      WHERE s.usuario_substituto_id = ${usuarioId}
        AND s.status = 'CONCLUIDA'
        AND m.data_hora <= NOW()
      GROUP BY s.id, s.resolvido_em, m.data_hora, ig.nome, sol.nome
      ORDER BY m.data_hora DESC
      LIMIT 50
    `;

    // Substituições recebidas (alguém substituiu o usuário)
    const subRecebidas = await sql`
      SELECT
        s.id,
        s.resolvido_em,
        m.data_hora,
        ig.nome AS igreja_nome,
        sub.nome AS substituto_nome
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN usuarios sub ON s.usuario_substituto_id = sub.id
      WHERE s.usuario_solicitante_id = ${usuarioId}
        AND s.status = 'CONCLUIDA'
        AND m.data_hora <= NOW()
      ORDER BY m.data_hora DESC
      LIMIT 30
    `;

    // Monta eventos unificados com pontuação
    type Evento = {
      tipo: "serviu" | "faltou" | "substituiu" | "substituido";
      data: string;
      igreja: string;
      descricao: string;
      pontos: number;
      funcoes?: string[];
    };

    const eventos: Evento[] = [];

    for (const m of missasServidas) {
      const funcoes = Array.isArray(m.funcoes) ? (m.funcoes as string[]) : [];
      eventos.push({
        tipo: "serviu",
        data: m.data_hora as string,
        igreja: m.igreja_nome as string ?? "",
        descricao: funcoes.length ? funcoes.join(", ") : "Sem função atribuída",
        pontos: pontosFuncao(funcoes),
        funcoes,
      });
    }

    for (const f of faltas) {
      const penalidade = Boolean(f.teve_substituicao) ? -20 : -35;
      eventos.push({
        tipo: "faltou",
        data: f.data_hora as string,
        igreja: f.igreja_nome as string ?? "",
        descricao: Boolean(f.teve_substituicao) ? "Falta com substituição" : "Falta sem substituição",
        pontos: penalidade,
      });
    }

    for (const s of subFeitas) {
      const funcoes = Array.isArray(s.funcoes) ? (s.funcoes as string[]) : [];
      eventos.push({
        tipo: "substituiu",
        data: s.data_hora as string,
        igreja: s.igreja_nome as string ?? "",
        descricao: `Substituiu ${s.solicitante_nome ?? "acólito"}`,
        pontos: 15,
        funcoes,
      });
    }

    for (const s of subRecebidas) {
      eventos.push({
        tipo: "substituido",
        data: s.data_hora as string,
        igreja: s.igreja_nome as string ?? "",
        descricao: `Substituído por ${s.substituto_nome ?? "acólito"}`,
        pontos: 0,
      });
    }

    eventos.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

    const totalPontos = eventos.reduce((sum, e) => sum + e.pontos, 0);

    return NextResponse.json({ sucesso: true, eventos, totalPontos });
  } catch (error) {
    console.error("Erro no GET /api/historico:", error);
    return NextResponse.json({ erro: "Erro ao buscar histórico" }, { status: 500 });
  }
}

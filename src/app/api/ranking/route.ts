import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";

const PONTOS_POR_FUNCAO: Record<string, number> = {
  "cerimoniario 1": 100,
  "cerimoniario 2": 90,
  "turibulo": 88,
  "mitra": 84,
  "baculo": 84,
  "librifero": 82,
  "cruz": 78,
  "velas": 74,
  "aspersao": 72,
  "credencia": 70,
  "naveta": 68,
  "lavabo": 62,
  "sineta": 60,
};

function normalizarNomeFuncao(nome: string | null | undefined) {
  return (nome ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/°/g, "")
    .trim()
    .toLowerCase();
}

function calcularPontosDaFuncao(funcoes: string[]) {
  if (funcoes.length === 0) return 70;
  return funcoes.reduce((maior, funcao) => {
    const pontos = PONTOS_POR_FUNCAO[normalizarNomeFuncao(funcao)] ?? 70;
    return Math.max(maior, pontos);
  }, 0);
}

function localDateTimeStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${hh}:${mm}:00`;
}

function calcularInicio(periodo: string): string {
  const agora = new Date();
  switch (periodo) {
    case "mes":
      return localDateTimeStr(new Date(agora.getFullYear(), agora.getMonth(), 1, 0, 0, 0));
    case "trimestre":
      return localDateTimeStr(new Date(agora.getFullYear(), agora.getMonth() - 2, 1, 0, 0, 0));
    case "semestre":
      return localDateTimeStr(new Date(agora.getFullYear(), agora.getMonth() - 5, 1, 0, 0, 0));
    case "ano":
      return localDateTimeStr(new Date(agora.getFullYear(), 0, 1, 0, 0, 0));
    default: // "tudo"
      return "2000-01-01T00:00:00";
  }
}

function calcularFim(periodo: string, anoSelecionado?: number): string {
  const agora = new Date();

  if (periodo === "ano" && anoSelecionado) {
    const anoAtual = agora.getFullYear();
    if (anoSelecionado < anoAtual) {
      return localDateTimeStr(new Date(anoSelecionado + 1, 0, 1, 0, 0, 0));
    }
  }

  return localDateTimeStr(agora);
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const periodo = searchParams.get("periodo") ?? "ano";
  const anoParam = searchParams.get("ano");
  const anoSelecionado =
    periodo === "ano" && anoParam && /^\d{4}$/.test(anoParam)
      ? Number(anoParam)
      : new Date().getFullYear();

  const inicio =
    periodo === "ano"
      ? localDateTimeStr(new Date(anoSelecionado, 0, 1, 0, 0, 0))
      : calcularInicio(periodo);
  const fim = calcularFim(periodo, anoSelecionado);
  const sql = getClient();

  try {
    const [usuarios, escalasPeriodo, totalMissasRows, substituicoesFeitasRows] = await Promise.all([
      sql`
        SELECT u.id, u.nome
        FROM usuarios u
        WHERE u.ativo = true
          AND u.perfil IN ('ACOLITO', 'COORDENADOR', 'COORDENADOR_VISITANTE', 'ADMIN')
        ORDER BY u.nome ASC
      `,
      sql`
        SELECT
          e.id,
          e.usuario_id,
          e.status,
          COALESCE(
            ARRAY_AGG(f.nome ORDER BY f.nome) FILTER (WHERE f.nome IS NOT NULL),
            ARRAY[]::text[]
          ) AS funcoes,
          EXISTS(
            SELECT 1
            FROM substituicoes s
            WHERE s.escala_origem_id = e.id
          ) AS teve_substituicao
        FROM escalas e
        JOIN missas m ON e.missa_id = m.id
        LEFT JOIN escala_funcoes ef ON ef.escala_id = e.id
        LEFT JOIN funcoes f ON f.id = ef.funcao_id
        WHERE m.data_hora >= ${inicio}
          AND m.data_hora < ${fim}
          AND e.status IN ('PRESENTE', 'FALTOU', 'SUBSTITUIDO')
        GROUP BY e.id, e.usuario_id, e.status
      `,
      sql`
        SELECT COUNT(*) AS total_missas
        FROM missas
        WHERE data_hora >= ${inicio} AND data_hora < ${fim}
      `,
      // Conta quantas vezes cada acólito substituiu alguém no período
      sql`
        SELECT s.usuario_substituto_id AS usuario_id, COUNT(*) AS total
        FROM substituicoes s
        LEFT JOIN escalas e ON s.escala_origem_id = e.id
        LEFT JOIN missas m ON e.missa_id = m.id
        WHERE s.status = 'CONCLUIDA'
          AND s.usuario_substituto_id IS NOT NULL
          AND m.data_hora >= ${inicio}
          AND m.data_hora < ${fim}
        GROUP BY s.usuario_substituto_id
      `,
    ]);

    const PONTOS_SUBSTITUICAO = 15; // bônus por ter substituído outro acólito

    // Monta mapa de substituições feitas por usuário
    const subFeitasMap = new Map<string, number>();
    for (const row of substituicoesFeitasRows as any[]) {
      subFeitasMap.set(row.usuario_id as string, Number(row.total));
    }

    const rankingMap = new Map<string, {
      id: string;
      nome: string;
      missas_servidas: number;
      faltas: number;
      substituicoes: number;       // vezes em que foi substituído
      substituicoes_feitas: number; // vezes em que substituiu alguém
      pontos: number;
    }>();

    for (const usuario of usuarios as any[]) {
      rankingMap.set(usuario.id as string, {
        id: usuario.id as string,
        nome: usuario.nome as string,
        missas_servidas: 0,
        faltas: 0,
        substituicoes: 0,
        substituicoes_feitas: subFeitasMap.get(usuario.id as string) ?? 0,
        pontos: (subFeitasMap.get(usuario.id as string) ?? 0) * PONTOS_SUBSTITUICAO,
      });
    }

    for (const escala of escalasPeriodo as any[]) {
      const item = rankingMap.get(escala.usuario_id as string);
      if (!item) continue;

      const funcoes = Array.isArray(escala.funcoes) ? (escala.funcoes as string[]) : [];

      if (escala.status === "PRESENTE" || escala.status === "SUBSTITUIDO") {
        item.missas_servidas += 1;
        item.pontos += calcularPontosDaFuncao(funcoes);
      } else if (escala.status === "FALTOU") {
        item.faltas += 1;
        item.substituicoes += 1;
        item.pontos += Boolean(escala.teve_substituicao) ? -20 : -35;
      }
    }

    const rows = Array.from(rankingMap.values()).sort((a, b) => {
      if (b.pontos !== a.pontos) return b.pontos - a.pontos;
      if (b.missas_servidas !== a.missas_servidas) return b.missas_servidas - a.missas_servidas;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });

    // Total de missas no período
    const total_missas = Number((totalMissasRows as any[])[0]?.total_missas ?? 0);

    return NextResponse.json({
      sucesso: true,
      ranking: rows,
      total_missas,
      periodo,
      inicio,
      fim,
      ano: periodo === "ano" ? anoSelecionado : null,
      pontos_substituicao: PONTOS_SUBSTITUICAO,
    });
  } catch (error) {
    console.error("Erro no GET /api/ranking:", error);
    return NextResponse.json({ erro: "Erro ao buscar ranking" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";
import { fimDoDia } from "@/lib/periodo";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const missaId = searchParams.get("missaId");
  const dataInicio = searchParams.get("dataInicio");
  const dataFim = searchParams.get("dataFim");

  if (!missaId || !dataInicio || !dataFim) {
    return NextResponse.json(
      { sucesso: false, erro: "missaId, dataInicio e dataFim são obrigatórios" },
      { status: 400 }
    );
  }

  try {
    const sql = getClient();

    const missaRows = await sql`SELECT igreja_id FROM missas WHERE id = ${missaId}`;
    const igrejaId = (missaRows[0] as any)?.igreja_id ?? null;

    const jaEscaladosRows = await sql`SELECT usuario_id FROM escalas WHERE missa_id = ${missaId}`;
    const jaEscaladosIds = new Set(jaEscaladosRows.map((e: any) => e.usuario_id as string));

    const usuarios = await sql`
      SELECT u.id, u.nome, u.foto_url,
        COUNT(e.id) AS escalas_no_periodo,
        MAX(CASE WHEN p.nivel_preferencia > 0 THEN 1 ELSE 0 END) AS tem_preferencia
      FROM usuarios u
      LEFT JOIN escalas e ON e.usuario_id = u.id
        AND e.status = 'CONFIRMADO'
        AND e.missa_id IN (
          SELECT id FROM missas WHERE data_hora >= ${dataInicio} AND data_hora <= ${fimDoDia(dataFim)}
        )
      LEFT JOIN preferencias_usuario p ON p.usuario_id = u.id AND p.igreja_id = ${igrejaId}
      WHERE u.ativo = true AND u.perfil IN ('ACOLITO', 'ADMIN', 'COORDENADOR', 'COORDENADOR_VISITANTE')
      GROUP BY u.id, u.nome, u.foto_url
      ORDER BY escalas_no_periodo ASC, u.nome ASC
    `;

    const acolitos = usuarios.map((u: any) => ({
      id: u.id,
      nome: u.nome,
      foto_url: u.foto_url,
      escalas_no_periodo: Number(u.escalas_no_periodo),
      tem_preferencia: Number(u.tem_preferencia) === 1,
      ja_escalado: jaEscaladosIds.has(u.id as string),
      excedeu_limite: Number(u.escalas_no_periodo) >= 2,
    }));

    return NextResponse.json({ sucesso: true, acolitos });
  } catch (error) {
    console.error("Erro ao buscar acólitos:", error);
    return NextResponse.json({ sucesso: false, erro: "Erro ao buscar acólitos" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { getClient } from "@/lib/supabase";

/**
 * Cron executado toda quinta-feira.
 * Marca FALTOU em escalas CONFIRMADO de missas que já ocorreram
 * e cujos acólitos ainda não confirmaram presença (PRESENTE).
 *
 * Configurar no Vercel: cron "0 8 * * 4" (toda quinta às 8h UTC)
 */
export async function GET(request: Request) {
  const secret = new URL(request.url).searchParams.get("secret");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  const sql = getClient();

  try {
    // Marca falta em escalas CONFIRMADO de missas já realizadas (até agora)
    const marcadas = await sql`
      UPDATE escalas
      SET status = 'FALTOU'
      WHERE status = 'CONFIRMADO'
        AND missa_id IN (
          SELECT id FROM missas
          WHERE data_hora < NOW()
        )
      RETURNING id, usuario_id, missa_id
    `;

    console.log(`[cron:marcar-faltas] ${marcadas.length} escalas marcadas como FALTOU`);

    return NextResponse.json({
      sucesso: true,
      marcadas: marcadas.length,
      ids: (marcadas as any[]).map(e => e.id),
    });
  } catch (error) {
    console.error("[cron:marcar-faltas] Erro:", error);
    return NextResponse.json({ erro: "Erro ao marcar faltas" }, { status: 500 });
  }
}

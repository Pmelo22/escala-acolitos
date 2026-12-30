import { NextRequest, NextResponse } from "next/server";
import { getClient } from "@/lib/supabase";
import { notificarAcolitoEscalado } from "@/lib/notificacoes";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/lembretes
 *
 * Sends 24h-ahead reminders for every confirmed escala whose missa starts
 * within the next 24 hours. Invoked daily at 08:00 by Vercel Cron.
 * Protected by the standard Vercel CRON_SECRET in the Authorization header.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  try {
    const sql = getClient();
    const agora = new Date();
    const em24h = new Date(agora.getTime() + 24 * 60 * 60 * 1000);

    const rows = await sql`
      SELECT
        e.id            AS escala_id,
        u.nome          AS usuario_nome,
        u.email         AS usuario_email,
        u.telefone      AS usuario_telefone,
        m.data_hora,
        i.nome          AS igreja_nome
      FROM escalas e
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      LEFT JOIN missas   m ON e.missa_id   = m.id
      LEFT JOIN igrejas  i ON m.igreja_id  = i.id
      WHERE e.status    = 'CONFIRMADO'
        AND m.data_hora >= ${agora.toISOString()}
        AND m.data_hora <= ${em24h.toISOString()}
    `;

    if (rows.length === 0) {
      return NextResponse.json({ sucesso: true, enviados: 0 });
    }

    const resultados = await Promise.allSettled(
      rows.map((row: any) =>
        notificarAcolitoEscalado({
          email: row.usuario_email as string,
          telefone: (row.usuario_telefone as string | null) ?? null,
          nome: row.usuario_nome as string,
          nomeIgreja: (row.igreja_nome as string) ?? "",
          dataHora: new Date(row.data_hora as string),
        })
      )
    );

    const enviados = resultados.filter((r) => r.status === "fulfilled").length;
    const falhos = resultados.filter((r) => r.status === "rejected").length;

    if (falhos > 0) {
      resultados.forEach((r, i) => {
        if (r.status === "rejected") {
          console.error(`Lembrete falhou para escala ${rows[i]?.escala_id}:`, r.reason);
        }
      });
    }

    return NextResponse.json({ sucesso: true, enviados, falhos });
  } catch (error) {
    console.error("Erro no cron de lembretes:", error);
    return NextResponse.json({ erro: "Erro ao processar lembretes" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getClient } from "@/lib/supabase";
import { notificarTrocaDiretaTimeout } from "@/lib/notificacoes";

export const dynamic = "force-dynamic";

const TIMEOUT_HORAS = 12;

/**
 * GET /api/cron/trocas-expiradas
 *
 * Cancels TROCA_DIRETA_PENDENTE substituições that have been waiting for more
 * than 12 hours without a response, restores the original escala to CONFIRMADO,
 * and notifies the requester.
 * Invoked every 2 hours by Vercel Cron.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  try {
    const sql = getClient();
    const limite = new Date(Date.now() - TIMEOUT_HORAS * 60 * 60 * 1000);

    // Find expired direct-trade requests
    const expiradas = await sql`
      SELECT
        s.id              AS sub_id,
        s.escala_origem_id,
        u.nome            AS usuario_nome,
        u.telefone        AS usuario_telefone,
        m.data_hora,
        i.nome            AS igreja_nome
      FROM substituicoes s
      LEFT JOIN escalas e  ON s.escala_origem_id = e.id
      LEFT JOIN missas m   ON e.missa_id = m.id
      LEFT JOIN igrejas i  ON m.igreja_id = i.id
      LEFT JOIN usuarios u ON s.usuario_solicitante_id = u.id
      WHERE s.status = 'TROCA_DIRETA_PENDENTE'
        AND s.criado_em <= ${limite.toISOString()}
    `;

    if (expiradas.length === 0) {
      return NextResponse.json({ sucesso: true, canceladas: 0 });
    }

    let canceladas = 0;
    const notifPromises: Promise<void>[] = [];

    for (const row of expiradas) {
      try {
        // Cancel substituição
        await sql`
          UPDATE substituicoes
          SET status = 'CANCELADA', resolvido_em = ${new Date().toISOString()}
          WHERE id = ${row.sub_id}
        `;

        // Restore original escala
        if (row.escala_origem_id) {
          await sql`
            UPDATE escalas SET status = 'CONFIRMADO'
            WHERE id = ${row.escala_origem_id}
          `;
        }

        canceladas++;

        // Queue notification (non-blocking)
        if (row.data_hora) {
          notifPromises.push(
            notificarTrocaDiretaTimeout({
              telefone: (row.usuario_telefone as string | null) ?? null,
              nome: row.usuario_nome as string,
              nomeIgreja: (row.igreja_nome as string) ?? "",
              dataHora: new Date(row.data_hora as string),
            }).catch((err: Error) =>
              console.error(`Falha ao notificar timeout da troca ${row.sub_id}:`, err)
            )
          );
        }
      } catch (err) {
        console.error(`Falha ao cancelar troca expirada ${row.sub_id}:`, err);
      }
    }

    await Promise.allSettled(notifPromises);

    return NextResponse.json({ sucesso: true, canceladas });
  } catch (error) {
    console.error("Erro no cron de trocas expiradas:", error);
    return NextResponse.json({ erro: "Erro ao processar trocas expiradas" }, { status: 500 });
  }
}

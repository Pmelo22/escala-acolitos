import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";

function normalizarDataHora(valor: unknown): string {
  if (!valor) return "";
  return String(valor)
    .replace(" ", "T")
    .replace(/([+-]\d{2}:?\d{2}|Z)$/, "")
    .slice(0, 19);
}

function mapSubstituicao(row: any) {
  return {
    id: row.id,
    status: row.status,
    criado_em: row.criado_em,
    escala_origem: {
      id: row.escala_id ?? row.escala_origem_id,
      usuario: row.escala_usuario_id
        ? {
            id: row.escala_usuario_id,
            nome: row.escala_usuario_nome ?? "",
          }
        : null,
      missa: {
        id: row.missa_id ?? row._missa_id ?? null,
        data_hora: normalizarDataHora(row.data_hora),
        igreja: {
          id: row.igreja_id ?? null,
          nome: row.igreja_nome ?? "",
        },
      },
    },
    usuario_solicitante: row.usuario_solicitante_id
      ? {
          id: row.usuario_solicitante_id,
          nome: row.usuario_solicitante_nome ?? "",
        }
      : null,
    usuario_substituto: row.usuario_substituto_id
      ? {
          id: row.usuario_substituto_id,
          nome: row.usuario_substituto_nome ?? "",
        }
      : null,
  };
}

function isMissaPassada(dataHora: unknown) {
  return new Date(String(dataHora)).getTime() < Date.now();
}

async function getEscalaOrigem(sql: ReturnType<typeof getClient>, escalaOrigemId: string) {
  const escalas = await sql`
    SELECT e.id, e.usuario_id, e.status, e.missa_id, m.data_hora
    FROM escalas e
    LEFT JOIN missas m ON e.missa_id = m.id
    WHERE e.id = ${escalaOrigemId}
  `;
  return escalas[0] ?? null;
}

export async function criarSolicitacaoSubstituicao(
  escalaOrigemId: string,
  usuarioSolicitanteId: string
) {
  const sql = getClient();
  const escala = await getEscalaOrigem(sql, escalaOrigemId);
  if (!escala) throw new Error("Escala não encontrada");
  if (escala.usuario_id !== usuarioSolicitanteId) throw new Error("Não autorizado");
  if (isMissaPassada(escala.data_hora)) throw new Error("Não é possível solicitar substituição para missa já realizada");
  if (escala.status !== "CONFIRMADO") {
    throw new Error("A escala precisa estar confirmada para solicitar substituição");
  }

  const substituicoesAtivas = await sql`
    SELECT id
    FROM substituicoes
    WHERE escala_origem_id = ${escalaOrigemId}
      AND status NOT IN ('CONCLUIDA', 'CANCELADA')
    LIMIT 1
  `;
  if (substituicoesAtivas.length > 0) {
    throw new Error("Já existe uma substituição em andamento para esta escala");
  }

  const subId = uuidv4();
  const [substituicao] = await sql`
    INSERT INTO substituicoes (id, escala_origem_id, usuario_solicitante_id, status)
    VALUES (${subId}, ${escalaOrigemId}, ${usuarioSolicitanteId}, 'ABERTA_NO_POOL')
    RETURNING id, escala_origem_id, usuario_solicitante_id, status
  `;

  try {
    await sql`
      UPDATE escalas SET status = 'PEDINDO_SUBSTITUICAO' WHERE id = ${escalaOrigemId}
    `;
  } catch (eErr) {
    // Attempt to clean up the substituicao we just inserted
    await sql`DELETE FROM substituicoes WHERE id = ${subId}`;
    throw eErr;
  }

  return substituicao;
}

export async function getVagasAbertas() {
  try {
    const sql = getClient();
    const agora = new Date().toISOString();
    const rows = await sql`
      SELECT s.id, s.escala_origem_id, s.usuario_solicitante_id, s.status, s.criado_em,
             e.id AS escala_id, e.usuario_id AS escala_usuario_id, e.missa_id,
             m.id AS _missa_id, m.data_hora,
             ig.id AS igreja_id, ig.nome AS igreja_nome,
             origem.nome AS escala_usuario_nome,
             u.nome AS usuario_solicitante_nome
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN usuarios origem ON e.usuario_id = origem.id
      LEFT JOIN usuarios u ON s.usuario_solicitante_id = u.id
      WHERE s.status = 'ABERTA_NO_POOL'
        AND m.data_hora >= ${agora}
      ORDER BY m.data_hora ASC, s.criado_em ASC
    `;
    return rows.map(mapSubstituicao);
  } catch (error) {
    console.error("Erro ao buscar vagas abertas:", error);
    throw error;
  }
}

export async function assumirVaga(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  const sql = getClient();
  const subs = await sql`
    SELECT id, escala_origem_id, status FROM substituicoes WHERE id = ${substituicaoId}
  `;
  const sub = subs[0];
  if (!sub) throw new Error("Substituição não encontrada");
  if (sub.status !== "ABERTA_NO_POOL") throw new Error("Esta vaga já foi preenchida ou foi cancelada");
  if (!sub.escala_origem_id) throw new Error("Substituição sem escala de origem");

  const [subAtualizada] = await sql`
    UPDATE substituicoes
    SET usuario_substituto_id = ${usuarioSubstitutoId}, status = 'CONCLUIDA'
    WHERE id = ${substituicaoId}
    RETURNING id, escala_origem_id, usuario_substituto_id, status
  `;

  await sql`
    UPDATE escalas SET usuario_id = ${usuarioSubstitutoId}, status = 'CONFIRMADO'
    WHERE id = ${sub.escala_origem_id}
  `;

  return subAtualizada;
}

// cancelarSubstituicao removida — use cancelarSubstituicaoPorUsuario

export async function cancelarSubstituicaoPorUsuario(
  substituicaoId: string,
  usuarioId: string,
  podeGerenciarTudo = false
) {
  const sql = getClient();
  const subs = await sql`
    SELECT id, escala_origem_id, status, usuario_solicitante_id
    FROM substituicoes
    WHERE id = ${substituicaoId}
  `;
  const sub = subs[0];
  if (!sub) throw new Error("Substituição não encontrada");
  if (!podeGerenciarTudo && sub.usuario_solicitante_id !== usuarioId) {
    throw new Error("Não autorizado");
  }
  if (["CONCLUIDA", "CANCELADA"].includes(sub.status)) {
    throw new Error("Substituição não pode mais ser cancelada");
  }

  const [subCancelada] = await sql`
    UPDATE substituicoes SET status = 'CANCELADA' WHERE id = ${substituicaoId}
    RETURNING id, status
  `;

  if (sub.escala_origem_id && sub.status !== "CONCLUIDA") {
    await sql`
      UPDATE escalas SET status = 'CONFIRMADO' WHERE id = ${sub.escala_origem_id}
    `;
  }

  return subCancelada;
}

export async function getSubstituicoesPorUsuario(usuarioId: string) {
  try {
    const sql = getClient();
    const rows = await sql`
      SELECT s.id, s.escala_origem_id, s.usuario_solicitante_id, s.usuario_substituto_id, s.status, s.criado_em,
             e.id AS escala_id, e.usuario_id AS escala_usuario_id, e.missa_id,
             m.id AS _missa_id, m.data_hora,
             ig.id AS igreja_id, ig.nome AS igreja_nome,
             eu.nome AS escala_usuario_nome,
             sol.nome AS usuario_solicitante_nome,
             sub.nome AS usuario_substituto_nome
      FROM substituicoes s
      LEFT JOIN escalas e ON s.escala_origem_id = e.id
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas ig ON m.igreja_id = ig.id
      LEFT JOIN usuarios eu ON e.usuario_id = eu.id
      LEFT JOIN usuarios sol ON s.usuario_solicitante_id = sol.id
      LEFT JOIN usuarios sub ON s.usuario_substituto_id = sub.id
      WHERE s.usuario_solicitante_id = ${usuarioId} OR s.usuario_substituto_id = ${usuarioId}
      ORDER BY s.criado_em DESC
    `;
    return rows.map(mapSubstituicao);
  } catch (error) {
    console.error("Erro ao buscar substituições do usuário:", error);
    throw error;
  }
}

/** Regra de aprovação por coordenador removida — substituições sempre concluídas imediatamente */
export function precisaAprovacaoCoordenador(_missaDataHora: Date): boolean {
  return false;
}

export async function assumirVagaPool(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  const sql = getClient();

  // Lê dados da substituição sem lock
  const subs = await sql`
    SELECT s.id, s.escala_origem_id, s.status, s.usuario_solicitante_id, m.data_hora
    FROM substituicoes s
    LEFT JOIN escalas e ON s.escala_origem_id = e.id
    LEFT JOIN missas m ON e.missa_id = m.id
    WHERE s.id = ${substituicaoId}
  `;
  const subRaw = subs[0];
  if (!subRaw) throw new Error("Substituição não encontrada");
  if (!subRaw.escala_origem_id) throw new Error("Missa não encontrada");
  if (isMissaPassada(subRaw.data_hora)) throw new Error("Não é possível assumir vaga de missa já realizada");
  if (subRaw.usuario_solicitante_id === usuarioSubstitutoId) {
    throw new Error("Você não pode assumir sua própria vaga");
  }

  const missaDataHora = new Date(subRaw.data_hora);
  const precisaAprovacao = precisaAprovacaoCoordenador(missaDataHora);
  const novoStatus = precisaAprovacao ? "POOL_PENDENTE_APROVACAO" : "CONCLUIDA";

  // UPDATE atômico com WHERE status = 'ABERTA_NO_POOL' — previne race condition:
  // se dois acólitos clicarem ao mesmo tempo, apenas um terá linhas retornadas.
  const updated = await sql`
    UPDATE substituicoes
    SET usuario_substituto_id = ${usuarioSubstitutoId},
        status = ${novoStatus},
        resolvido_em = ${novoStatus === "CONCLUIDA" ? new Date().toISOString() : null}
    WHERE id = ${substituicaoId}
      AND status = 'ABERTA_NO_POOL'
    RETURNING id, status
  `;

  if (updated.length === 0) {
    throw new Error("Vaga não disponível");
  }

  if (novoStatus === "CONCLUIDA") {
    await sql`
      UPDATE escalas SET usuario_id = ${usuarioSubstitutoId}, status = 'CONFIRMADO'
      WHERE id = ${subRaw.escala_origem_id}
    `;
  } else if (novoStatus === "POOL_PENDENTE_APROVACAO") {
    // Notifica coordenadores que há uma substituição aguardando aprovação
    void (async () => {
      try {
        const coordRows = await sql`
          SELECT email, telefone FROM usuarios
          WHERE perfil IN ('COORDENADOR', 'ADMIN') AND ativo = true
        `;
        const { notificarCoordenadoresPendente } = await import("@/lib/notificacoes");
        await notificarCoordenadoresPendente({
          coordenadores: coordRows as Array<{ email: string; telefone?: string | null }>,
          nomeIgreja: "", // será enriquecido se necessário
          dataHora: new Date(subRaw.data_hora),
        });
      } catch (err) {
        console.error("[notif] Erro ao notificar coordenadores:", err);
      }
    })();
  }

  return { substituicao: updated[0], precisaAprovacao };
}

export async function solicitarTrocaDireta(
  escalaOrigemId: string,
  usuarioSolicitanteId: string,
  usuarioSubstitutoId: string
) {
  const sql = getClient();
  const escala = await getEscalaOrigem(sql, escalaOrigemId);
  if (!escala) throw new Error("Escala não encontrada");
  if (escala.usuario_id !== usuarioSolicitanteId) throw new Error("Não autorizado");
  if (isMissaPassada(escala.data_hora)) throw new Error("Não é possível solicitar troca para missa já realizada");
  if (escala.status !== "CONFIRMADO") {
    throw new Error("A escala precisa estar confirmada para solicitar troca");
  }
  if (usuarioSolicitanteId === usuarioSubstitutoId) {
    throw new Error("Você não pode solicitar troca para si mesmo");
  }

  const subId = uuidv4();
  const [sub] = await sql`
    INSERT INTO substituicoes (id, escala_origem_id, usuario_solicitante_id, usuario_substituto_id, status)
    VALUES (${subId}, ${escalaOrigemId}, ${usuarioSolicitanteId}, ${usuarioSubstitutoId}, 'TROCA_DIRETA_PENDENTE')
    RETURNING id, status
  `;

  await sql`
    UPDATE escalas SET status = 'PEDINDO_SUBSTITUICAO' WHERE id = ${escalaOrigemId}
  `;

  return sub;
}

export async function aceitarTrocaDireta(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  const sql = getClient();
  const subs = await sql`
    SELECT s.id, s.escala_origem_id, s.status, s.usuario_substituto_id, m.data_hora
    FROM substituicoes s
    LEFT JOIN escalas e ON s.escala_origem_id = e.id
    LEFT JOIN missas m ON e.missa_id = m.id
    WHERE s.id = ${substituicaoId}
  `;
  const subRaw = subs[0];
  if (!subRaw) throw new Error("Substituição não encontrada");
  if (subRaw.usuario_substituto_id !== usuarioSubstitutoId) throw new Error("Não autorizado");
  if (isMissaPassada(subRaw.data_hora)) throw new Error("Não é possível aceitar troca de missa já realizada");

  const missaDataHora = new Date(subRaw.data_hora);
  const precisaAprovacao = precisaAprovacaoCoordenador(missaDataHora);
  const novoStatus = precisaAprovacao ? "TROCA_DIRETA_APROVACAO" : "CONCLUIDA";

  // UPDATE atômico com WHERE status — previne aceitar troca já processada
  const updated = await sql`
    UPDATE substituicoes
    SET status = ${novoStatus},
        resolvido_em = ${novoStatus === "CONCLUIDA" ? new Date().toISOString() : null}
    WHERE id = ${substituicaoId}
      AND status = 'TROCA_DIRETA_PENDENTE'
    RETURNING id, status
  `;

  if (updated.length === 0) {
    throw new Error("Troca não disponível");
  }

  if (novoStatus === "CONCLUIDA") {
    await sql`
      UPDATE escalas SET usuario_id = ${usuarioSubstitutoId}, status = 'CONFIRMADO'
      WHERE id = ${subRaw.escala_origem_id}
    `;
  } else if (novoStatus === "TROCA_DIRETA_APROVACAO") {
    void (async () => {
      try {
        const coordRows = await sql`
          SELECT email, telefone FROM usuarios
          WHERE perfil IN ('COORDENADOR', 'ADMIN') AND ativo = true
        `;
        const { notificarCoordenadoresPendente } = await import("@/lib/notificacoes");
        await notificarCoordenadoresPendente({
          coordenadores: coordRows as Array<{ email: string; telefone?: string | null }>,
          nomeIgreja: "",
          dataHora: new Date(subRaw.data_hora),
        });
      } catch (err) {
        console.error("[notif] Erro ao notificar coordenadores:", err);
      }
    })();
  }

  return { substituicao: updated[0], precisaAprovacao };
}

/** Reject a direct swap — the vacancy moves to the open pool instead of being cancelled */
export async function recusarTrocaDireta(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  const sql = getClient();
  const subs = await sql`
    SELECT s.id, s.escala_origem_id, s.status, s.usuario_substituto_id
    FROM substituicoes s
    WHERE s.id = ${substituicaoId}
  `;
  const subRaw = subs[0];
  if (!subRaw) throw new Error("Substituição não encontrada");
  if (subRaw.status !== "TROCA_DIRETA_PENDENTE") throw new Error("Troca não disponível");
  if (subRaw.usuario_substituto_id !== usuarioSubstitutoId) throw new Error("Não autorizado");

  // Move to open pool so other acolytes can pick it up
  const [subAtualizada] = await sql`
    UPDATE substituicoes
    SET status = 'ABERTA_NO_POOL',
        usuario_substituto_id = NULL
    WHERE id = ${substituicaoId}
    RETURNING id, status
  `;

  return { substituicao: subAtualizada };
}

export async function getTrocasDiretas(usuarioId: string) {
  const sql = getClient();
  const agora = new Date().toISOString();
  const rows = await sql`
    SELECT s.id, s.escala_origem_id, s.usuario_solicitante_id, s.status,
           e.id AS escala_id, e.usuario_id AS escala_usuario_id, e.missa_id,
           m.id AS _missa_id, m.data_hora,
           ig.id AS igreja_id, ig.nome AS igreja_nome,
           eu.nome AS escala_usuario_nome,
           u.nome AS usuario_solicitante_nome
    FROM substituicoes s
    LEFT JOIN escalas e ON s.escala_origem_id = e.id
    LEFT JOIN missas m ON e.missa_id = m.id
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios eu ON e.usuario_id = eu.id
    LEFT JOIN usuarios u ON s.usuario_solicitante_id = u.id
    WHERE s.usuario_substituto_id = ${usuarioId}
      AND s.status = 'TROCA_DIRETA_PENDENTE'
      AND m.data_hora >= ${agora}
    ORDER BY m.data_hora ASC, s.criado_em ASC
  `;
  return rows.map(mapSubstituicao);
}

export async function getSubstituicoesPendentes() {
  const sql = getClient();
  const agora = new Date().toISOString();
  const rows = await sql`
    SELECT s.id, s.escala_origem_id, s.usuario_solicitante_id, s.usuario_substituto_id, s.status, s.criado_em,
           e.id AS escala_id, e.missa_id, e.usuario_id AS escala_usuario_id,
           m.id AS _missa_id, m.data_hora,
           ig.id AS igreja_id, ig.nome AS igreja_nome,
           eu.nome AS escala_usuario_nome,
           sol.nome AS usuario_solicitante_nome,
           sub.nome AS usuario_substituto_nome
    FROM substituicoes s
    LEFT JOIN escalas e ON s.escala_origem_id = e.id
    LEFT JOIN missas m ON e.missa_id = m.id
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios eu ON e.usuario_id = eu.id
    LEFT JOIN usuarios sol ON s.usuario_solicitante_id = sol.id
    LEFT JOIN usuarios sub ON s.usuario_substituto_id = sub.id
    WHERE s.status IN ('POOL_PENDENTE_APROVACAO', 'TROCA_DIRETA_APROVACAO')
      AND m.data_hora >= ${agora}
    ORDER BY m.data_hora ASC, s.criado_em ASC
  `;
  return rows.map(mapSubstituicao);
}

export async function aprovarSubstituicao(substituicaoId: string) {
  const sql = getClient();
  const subs = await sql`
    SELECT id, status, escala_origem_id, usuario_substituto_id
    FROM substituicoes WHERE id = ${substituicaoId}
  `;
  const sub = subs[0];
  if (!sub) throw new Error("Substituição não encontrada");

  const statusPermitidos = ["POOL_PENDENTE_APROVACAO", "TROCA_DIRETA_APROVACAO"];
  if (!statusPermitidos.includes(sub.status)) {
    throw new Error(`Substituição não pode ser aprovada no status: ${sub.status}`);
  }

  // Valida dados obrigatórios ANTES de qualquer UPDATE
  if (!sub.escala_origem_id || !sub.usuario_substituto_id) {
    throw new Error("Substituição sem escala ou substituto definido — dados inconsistentes");
  }

  await sql`
    UPDATE substituicoes
    SET status = 'CONCLUIDA', resolvido_em = ${new Date().toISOString()}
    WHERE id = ${substituicaoId}
  `;

  await sql`
    UPDATE escalas SET usuario_id = ${sub.usuario_substituto_id}, status = 'CONFIRMADO'
    WHERE id = ${sub.escala_origem_id}
  `;
}

export async function recusarSubstituicao(substituicaoId: string) {
  const sql = getClient();
  const subs = await sql`
    SELECT id, status, escala_origem_id FROM substituicoes WHERE id = ${substituicaoId}
  `;
  const sub = subs[0];
  if (!sub) throw new Error("Substituição não encontrada");

  const statusPermitidos = ["POOL_PENDENTE_APROVACAO", "TROCA_DIRETA_APROVACAO"];
  if (!statusPermitidos.includes(sub.status)) {
    throw new Error(`Substituição não pode ser recusada no status: ${sub.status}`);
  }

  await sql`
    UPDATE substituicoes
    SET status = 'CANCELADA', resolvido_em = ${new Date().toISOString()}
    WHERE id = ${substituicaoId}
  `;

  if (sub.escala_origem_id) {
    await sql`
      UPDATE escalas SET status = 'CONFIRMADO' WHERE id = ${sub.escala_origem_id}
    `;
  }
}

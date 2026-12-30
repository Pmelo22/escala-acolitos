import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";

function normalizarDataHora(valor: unknown): string {
  if (!valor) return "";
  return String(valor)
    .replace(" ", "T")
    .replace(/([+-]\d{2}:?\d{2}|Z)$/, "")
    .slice(0, 19);
}

export async function getMinhasEscalas(usuarioId: string) {
  const sql = getClient();
  const rows = await sql`
    SELECT e.id, e.status, e.missa_id, e.usuario_id,
           m.data_hora, m.tipo, m.descricao, m.vagas_minimas,
           i.id as igreja_id, i.nome as igreja_nome, i.localizacao
    FROM escalas e
    LEFT JOIN missas m ON e.missa_id = m.id
    LEFT JOIN igrejas i ON m.igreja_id = i.id
    WHERE e.usuario_id = ${usuarioId}
    ORDER BY m.data_hora ASC
  `;

  return Promise.all(
    rows.map(async (row: any) => {
      const [instrucao] = await sql`
        SELECT im.id, im.conteudo,
               u.id AS frei_id, u.nome AS frei_nome
        FROM instrucoes_missa im
        LEFT JOIN usuarios u ON im.frei_id = u.id
        WHERE im.missa_id = ${row.missa_id}
        ORDER BY im.criado_em DESC
        LIMIT 1
      `;

      const funcoes = await sql`
        SELECT f.id, f.nome
        FROM escala_funcoes ef
        LEFT JOIN funcoes f ON ef.funcao_id = f.id
        WHERE ef.escala_id = ${row.id}
        ORDER BY f.nome ASC
      `;

      return {
        id: row.id,
        status: row.status,
        missa: {
          id: row.missa_id,
          data_hora: normalizarDataHora(row.data_hora),
          tipo: row.tipo,
          descricao: row.descricao ?? null,
          vagas_minimas: Number(row.vagas_minimas ?? 0),
          igreja: {
            id: row.igreja_id ?? null,
            nome: row.igreja_nome ?? "",
            localizacao: row.localizacao ?? null,
          },
          instrucoes: instrucao
            ? [{
                id: instrucao.id,
                conteudo: instrucao.conteudo,
                frei: {
                  id: instrucao.frei_id ?? null,
                  nome: instrucao.frei_nome ?? "",
                },
              }]
            : [],
        },
        funcoes: funcoes.map((funcao: any) => ({
          funcao: {
            id: funcao.id,
            nome: funcao.nome,
          },
        })),
      };
    })
  );
}

export async function todasAsEscalas() {
  try {
    const sql = getClient();
    const rows = await sql`
      SELECT e.id, e.missa_id, e.usuario_id, e.criado_em,
             m.data_hora,
             i.id as igreja_id, i.nome as igreja_nome,
             u.id as usuario_id_pk, u.nome as usuario_nome
      FROM escalas e
      LEFT JOIN missas m ON e.missa_id = m.id
      LEFT JOIN igrejas i ON m.igreja_id = i.id
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      ORDER BY m.data_hora ASC
    `;
    return rows;
  } catch (error) {
    console.error("Erro ao buscar todas as escalas:", error);
    throw error;
  }
}

export async function criarEscala(
  missaId: string,
  usuarioId: string,
  status: string = "CONFIRMADO"
) {
  try {
    const sql = getClient();
    const id = uuidv4();
    const [row] = await sql`
      INSERT INTO escalas (id, missa_id, usuario_id, status)
      VALUES (${id}, ${missaId}, ${usuarioId}, ${status})
      RETURNING id, missa_id, usuario_id, criado_em
    `;
    return row;
  } catch (error) {
    console.error("Erro ao criar escala:", error);
    throw error;
  }
}

export async function atualizarStatusEscala(
  escalaId: string,
  novoStatus: string
) {
  try {
    const sql = getClient();
    const [row] = await sql`
      UPDATE escalas
      SET status = ${novoStatus}
      WHERE id = ${escalaId}
      RETURNING id, missa_id, usuario_id, criado_em
    `;
    return row;
  } catch (error) {
    console.error("Erro ao atualizar status da escala:", error);
    throw error;
  }
}

export async function corrigirEscalaHistorica(
  escalaId: string,
  usuarioId: string,
  novoStatus: string = "PRESENTE"
) {
  try {
    const sql = getClient();
    const [row] = await sql`
      UPDATE escalas e
      SET usuario_id = ${usuarioId}, status = ${novoStatus}
      FROM usuarios u
      WHERE e.id = ${escalaId}
        AND u.id = ${usuarioId}
      RETURNING e.id, e.missa_id, e.usuario_id, e.status, u.nome AS usuario_nome, e.criado_em
    `;
    return row;
  } catch (error) {
    console.error("Erro ao corrigir escala histórica:", error);
    throw error;
  }
}

/** Substitui todas as funções de uma escala pelas fornecidas (array de funcao_id). */
export async function definirFuncoesEscala(escalaId: string, funcaoIds: string[]) {
  const sql = getClient();
  await sql`DELETE FROM escala_funcoes WHERE escala_id = ${escalaId}`;
  for (const funcaoId of funcaoIds) {
    await sql`
      INSERT INTO escala_funcoes (escala_id, funcao_id)
      VALUES (${escalaId}, ${funcaoId})
      ON CONFLICT DO NOTHING
    `;
  }
}

export async function deletarEscala(escalaId: string) {
  try {
    const sql = getClient();
    const [row] = await sql`
      DELETE FROM escalas WHERE id = ${escalaId} RETURNING id
    `;
    return row;
  } catch (error) {
    console.error("Erro ao deletar escala:", error);
    throw error;
  }
}

export async function getEscalasMes(
  mes: number,
  ano: number,
  igrejaId?: string
) {
  try {
    const sql = getClient();
    const inicio = new Date(ano, mes - 1, 1);
    const fim = new Date(ano, mes, 0, 23, 59, 59);

    const rows = igrejaId
      ? await sql`
          SELECT e.id, e.missa_id, e.usuario_id,
                 m.data_hora,
                 i.id as igreja_id, i.nome as igreja_nome,
                 u.id as usuario_id_pk, u.nome as usuario_nome
          FROM escalas e
          LEFT JOIN missas m ON e.missa_id = m.id
          LEFT JOIN igrejas i ON m.igreja_id = i.id
          LEFT JOIN usuarios u ON e.usuario_id = u.id
          WHERE m.data_hora >= ${inicio.toISOString()} AND m.data_hora <= ${fim.toISOString()}
            AND m.igreja_id = ${igrejaId}
          ORDER BY m.data_hora ASC
        `
      : await sql`
          SELECT e.id, e.missa_id, e.usuario_id,
                 m.data_hora,
                 i.id as igreja_id, i.nome as igreja_nome,
                 u.id as usuario_id_pk, u.nome as usuario_nome
          FROM escalas e
          LEFT JOIN missas m ON e.missa_id = m.id
          LEFT JOIN igrejas i ON m.igreja_id = i.id
          LEFT JOIN usuarios u ON e.usuario_id = u.id
          WHERE m.data_hora >= ${inicio.toISOString()} AND m.data_hora <= ${fim.toISOString()}
          ORDER BY m.data_hora ASC
        `;

    return rows;
  } catch (error) {
    console.error("Erro ao buscar escalas do mês:", error);
    throw error;
  }
}

export async function gerarEscalasMes(mes: number, ano: number) {
  try {
    const sql = getClient();
    const inicio = new Date(ano, mes - 1, 1);
    const fim = new Date(ano, mes, 0, 23, 59, 59);

    // Buscar todas as missas do mês
    const missas = await sql`
      SELECT id, data_hora, igreja_id FROM missas
      WHERE data_hora >= ${inicio.toISOString()} AND data_hora <= ${fim.toISOString()}
    `;

    // Buscar usuários ativos
    const usuarios = await sql`
      SELECT id, nome, email FROM usuarios WHERE ativo = true AND perfil = ${'acolito'}
    `;

    // Buscar restrições e preferências
    const restricoes = await sql`SELECT * FROM restricoes_agenda`;
    const preferencias = await sql`SELECT * FROM preferencias_usuario`;

    // Algoritmo simples: distribuir usuários entre as missas
    const escalasParaCriar: any[] = [];
    let usuarioIndex = 0;

    for (const missa of missas) {
      // Supondo 2 acolitos por missa se não houver vagas_minimas
      for (let i = 0; i < 2; i++) {
        if (usuarios.length === 0) break;

        const usuario = usuarios[usuarioIndex % usuarios.length];

        // Verificar se o usuário tem restrições para essa data
        const temRestricao = restricoes.some((r: any) => {
          if (r.usuario_id !== usuario.id) return false;
          if (r.tipo_restricao === "DATA_ESPECIFICA") {
            const dataRestricao = new Date(r.valor);
            return (
              dataRestricao.toDateString() ===
              new Date(missa.data_hora as string).toDateString()
            );
          }
          return false;
        });

        if (!temRestricao) {
          escalasParaCriar.push({
            missa_id: missa.id,
            usuario_id: usuario.id,
          });
          usuarioIndex++;
        }
      }
    }

    // Criar escalas em bulk
    if (escalasParaCriar.length > 0) {
      let criadasCount = 0;
      for (const data of escalasParaCriar) {
        try {
          const id = uuidv4();
          await sql`
            INSERT INTO escalas (id, missa_id, usuario_id) VALUES (${id}, ${data.missa_id}, ${data.usuario_id})
          `;
          criadasCount++;
        } catch (error) {
          console.error("Erro ao criar escala individual:", error);
        }
      }
      return { sucesso: true, criadasCount };
    }

    return { sucesso: true, criadasCount: 0 };
  } catch (error) {
    console.error("Erro ao gerar escalas do mês:", error);
    throw error;
  }
}

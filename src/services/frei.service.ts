import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";

function normalizarDataHora(valor: unknown): string {
  if (!valor) return "";
  return String(valor)
    .replace(" ", "T")
    .replace(/([+-]\d{2}:?\d{2}|Z)$/, "")
    .slice(0, 19);
}

export async function getMissasFrei(freiId: string) {
  const sql = getClient();
  const missas = await sql`
    SELECT m.id, m.igreja_id, m.data_hora, m.frei_id, m.tipo, m.descricao, m.criado_em,
           i.id as _igreja_id, i.nome as igreja_nome, i.localizacao
    FROM missas m
    LEFT JOIN igrejas i ON m.igreja_id = i.id
    WHERE m.frei_id = ${freiId}
    ORDER BY m.data_hora ASC
  `;

  // Fetch instructions and escalas for each missa
  for (const missa of missas) {
    const instrResult = await sql`
      SELECT id, missa_id, frei_id, conteudo FROM instrucoes_missa WHERE missa_id = ${missa.id}
    `;
    (missa as any).instrucoes = instrResult.map((instrucao: any) => ({
      id: instrucao.id,
      conteudo: instrucao.conteudo,
    }));

    const escalasResult = await sql`
      SELECT e.id, e.missa_id, e.usuario_id, e.status, e.criado_em,
             u.id as usuario_id_pk, u.nome as usuario_nome
      FROM escalas e
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      WHERE e.missa_id = ${missa.id}
    `;
    (missa as any).escalas = escalasResult.map((escala: any) => ({
      id: escala.id,
      status: escala.status,
      usuario: escala.usuario_id_pk
        ? {
            id: escala.usuario_id_pk,
            nome: escala.usuario_nome ?? "",
          }
        : null,
      funcoes: [],
    }));

    // Fetch funcoes for each escala
    for (const escala of (missa as any).escalas) {
      const funcoesResult = await sql`
        SELECT f.id, f.nome
        FROM escala_funcoes ef
        LEFT JOIN funcoes f ON ef.funcao_id = f.id
        WHERE ef.escala_id = ${escala.id}
      `;
      escala.funcoes = funcoesResult.map((funcao: any) => ({
        funcao: {
          id: funcao.id,
          nome: funcao.nome,
        },
      }));
    }

    (missa as any).data_hora = normalizarDataHora((missa as any).data_hora);
    (missa as any).igreja = {
      id: (missa as any)._igreja_id ?? (missa as any).igreja_id,
      nome: (missa as any).igreja_nome,
      localizacao: (missa as any).localizacao ?? null,
    };
  }

  return missas.map((missa: any) => ({
    id: missa.id,
    data_hora: missa.data_hora,
    tipo: missa.tipo,
    descricao: missa.descricao ?? null,
    igreja: missa.igreja,
    instrucoes: missa.instrucoes,
    escalas: missa.escalas,
  }));
}

export async function salvarInstrucao(missaId: string, freiId: string, conteudo: string) {
  const sql = getClient();
  // Try to update first
  const existing = await sql`
    SELECT id FROM instrucoes_missa WHERE missa_id = ${missaId} AND frei_id = ${freiId}
  `;

  if (existing.length > 0) {
    const [row] = await sql`
      UPDATE instrucoes_missa SET conteudo = ${conteudo}
      WHERE missa_id = ${missaId} AND frei_id = ${freiId}
      RETURNING id, missa_id, frei_id, conteudo
    `;
    return row;
  } else {
    const id = uuidv4();
    const [row] = await sql`
      INSERT INTO instrucoes_missa (id, missa_id, frei_id, conteudo)
      VALUES (${id}, ${missaId}, ${freiId}, ${conteudo})
      RETURNING id, missa_id, frei_id, conteudo
    `;
    return row;
  }
}

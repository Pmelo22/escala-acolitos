import { getClient } from "@/lib/supabase";
import { Usuario, Missa, Escala, Substituicao } from "@/types/database";
import { TABLES, selectFrom, getOne, insertInto, updateIn } from "@/lib/db-helpers";

/**
 * Domain-specific database queries
 */

// ────────────────────────────────────────────────────────────────────────────
// USUÁRIOS
// ────────────────────────────────────────────────────────────────────────────

export async function findUsuariosBy(filter: Record<string, any>): Promise<Usuario[]> {
  return selectFrom<Usuario>(TABLES.USUARIOS, filter);
}

export async function findUsuarioById(id: string): Promise<Usuario | null> {
  const usuarios = await selectFrom<Usuario>(TABLES.USUARIOS, { id });
  return usuarios[0] || null;
}

export async function findUsuarioByEmail(email: string): Promise<Usuario | null> {
  const usuarios = await selectFrom<Usuario>(TABLES.USUARIOS, { email });
  return usuarios[0] || null;
}

export async function createUsuario(data: Omit<Usuario, "id">): Promise<Usuario> {
  return insertInto<Usuario>(TABLES.USUARIOS, data);
}

export async function updateUsuario(
  id: string,
  data: Partial<Usuario>
): Promise<Usuario> {
  return updateIn<Usuario>(TABLES.USUARIOS, data, { id });
}

export async function getAllUsuarios(): Promise<Usuario[]> {
  return selectFrom<Usuario>(TABLES.USUARIOS);
}

// ────────────────────────────────────────────────────────────────────────────
// MISSAS
// ────────────────────────────────────────────────────────────────────────────

export async function findMissasBy(filter: Record<string, any>): Promise<Missa[]> {
  return selectFrom<Missa>(TABLES.MISSAS, filter);
}

export async function findMissaById(id: string): Promise<Missa | null> {
  const missas = await selectFrom<Missa>(TABLES.MISSAS, { id });
  return missas[0] || null;
}

export async function getMissasWithDetails(
  filtroDataInicio?: string,
  filtroDataFim?: string
): Promise<Missa[]> {
  const sql = getClient();
  const conditions: string[] = [];
  const values: any[] = [];

  if (filtroDataInicio) {
    values.push(filtroDataInicio);
    conditions.push(`m.data_hora >= $${values.length}`);
  }
  if (filtroDataFim) {
    values.push(filtroDataFim);
    conditions.push(`m.data_hora <= $${values.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const queryText = `
    SELECT m.*, i.nome AS igreja_nome, u.nome AS oficial_nome
    FROM missas m
    LEFT JOIN igrejas i ON i.id = m.igreja_id
    LEFT JOIN usuarios u ON u.id = m.oficial_id
    ${where}
    ORDER BY m.data_hora ASC
  `;

  const rows = await (sql as any).query(queryText, values);
  return (rows.rows ?? rows) as Missa[];
}

// ────────────────────────────────────────────────────────────────────────────
// ESCALAS
// ────────────────────────────────────────────────────────────────────────────

export async function findEscalasBy(filter: Record<string, any>): Promise<Escala[]> {
  return selectFrom<Escala>(TABLES.ESCALAS, filter);
}

export async function getEscalasComDetalhes(
  filtroMissaId?: string,
  filtroUsuarioId?: string
): Promise<any[]> {
  const sql = getClient();
  const conditions: string[] = [];
  const values: any[] = [];

  if (filtroMissaId) {
    values.push(filtroMissaId);
    conditions.push(`e.missa_id = $${values.length}`);
  }
  if (filtroUsuarioId) {
    values.push(filtroUsuarioId);
    conditions.push(`e.usuario_id = $${values.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const queryText = `
    SELECT e.*, m.data_hora AS missa_data_hora, i.nome AS missa_igreja_nome,
           f.nome AS funcao_nome, u.nome AS usuario_nome
    FROM escalas e
    LEFT JOIN missas m ON m.id = e.missa_id
    LEFT JOIN igrejas i ON i.id = m.igreja_id
    LEFT JOIN funcoes f ON f.id = e.funcao_id
    LEFT JOIN usuarios u ON u.id = e.usuario_id
    ${where}
    ORDER BY m.data_hora ASC
  `;

  const rows = await (sql as any).query(queryText, values);
  return (rows.rows ?? rows) as any[];
}

// ────────────────────────────────────────────────────────────────────────────
// SUBSTITUIÇÕES
// ────────────────────────────────────────────────────────────────────────────

export async function getSubstituicoesPendentes(usuarioId?: string): Promise<any[]> {
  const sql = getClient();
  const conditions: string[] = ["s.status = 'pendente'"];
  const values: any[] = [];

  if (usuarioId) {
    values.push(usuarioId);
    conditions.push(`s.usuario_substituindo_id = $${values.length}`);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;
  const queryText = `
    SELECT s.*,
           us.nome AS usuario_solicitante_nome,
           ub.nome AS usuario_substituindo_nome,
           f.nome AS funcao_nome,
           m.data_hora AS missa_data_hora
    FROM substituicoes s
    LEFT JOIN usuarios us ON us.id = s.usuario_solicitante_id
    LEFT JOIN usuarios ub ON ub.id = s.usuario_substituindo_id
    LEFT JOIN escalas e ON e.id = s.escala_id
    LEFT JOIN funcoes f ON f.id = e.funcao_id
    LEFT JOIN missas m ON m.id = e.missa_id
    ${where}
    ORDER BY m.data_hora ASC
  `;

  const rows = await (sql as any).query(queryText, values);
  return (rows.rows ?? rows) as any[];
}

// ────────────────────────────────────────────────────────────────────────────
// DISPONIBILIDADES
// ────────────────────────────────────────────────────────────────────────────

export async function getDisponibilidadesUsuario(
  usuarioId: string,
  dataInicio?: string,
  dataFim?: string
): Promise<any[]> {
  const sql = getClient();
  const conditions: string[] = [`usuario_id = $1`];
  const values: any[] = [usuarioId];

  if (dataInicio) {
    values.push(dataInicio);
    conditions.push(`data >= $${values.length}`);
  }
  if (dataFim) {
    values.push(dataFim);
    conditions.push(`data <= $${values.length}`);
  }

  const where = `WHERE ${conditions.join(" AND ")}`;
  const queryText = `SELECT * FROM disponibilidades_agenda ${where} ORDER BY data ASC`;

  const rows = await (sql as any).query(queryText, values);
  return (rows.rows ?? rows) as any[];
}

// ────────────────────────────────────────────────────────────────────────────
// FUNÇÕES
// ────────────────────────────────────────────────────────────────────────────

export async function getAllFuncoes(): Promise<any[]> {
  const sql = getClient();
  const rows = await sql`SELECT * FROM funcoes ORDER BY nome ASC`;
  return rows;
}

export async function getFuncaoById(id: string): Promise<any> {
  const sql = getClient();
  const rows = await sql`SELECT * FROM funcoes WHERE id = ${id}`;
  return rows[0] || null;
}

// ────────────────────────────────────────────────────────────────────────────
// IGREJAS
// ────────────────────────────────────────────────────────────────────────────

export async function getAllIgrejas(): Promise<any[]> {
  const sql = getClient();
  const rows = await sql`SELECT * FROM igrejas ORDER BY nome ASC`;
  return rows;
}

export async function getIgrejaById(id: string): Promise<any> {
  const sql = getClient();
  const rows = await sql`SELECT * FROM igrejas WHERE id = ${id}`;
  return rows[0] || null;
}

import { getClient } from "@/lib/supabase";

/**
 * Table names and helper functions for database operations
 */

const TABLES = {
  USUARIOS: "usuarios",
  FUNCOES: "funcoes",
  IGREJAS: "igrejas",
  MISSAS: "missas",
  MISSAS_TEMPLATE: "missas_template",
  INSTRUCOES_MISSA: "instrucoes_missa",
  ESCALAS: "escalas",
  ESCALA_FUNCOES: "escala_funcoes",
  SUBSTITUICOES: "substituicoes",
  DISPONIBILIDADES_AGENDA: "disponibilidades_agenda",
  RESTRICOES_AGENDA: "restricoes_agenda",
  PREFERENCIAS_USUARIO: "preferencias_usuario",
  CONVITES_USUARIO: "convites_usuario",
};

/**
 * Generic SELECT query helper
 * Builds a parameterized query dynamically using neon sql tag.
 */
export async function selectFrom<T = any>(
  table: string,
  conditions?: Record<string, any>,
  columns?: string[]
): Promise<T[]> {
  const sql = getClient();
  const cols = columns?.length ? columns.join(", ") : "*";

  if (!conditions || Object.keys(conditions).length === 0) {
    // No conditions — use a simple query per known table
    const rows = await sql.call(null, [`SELECT ${cols} FROM ${table}`] as unknown as TemplateStringsArray);
    return rows as T[];
  }

  // Build WHERE clause dynamically.
  // neon's tagged template requires static strings interleaved with values.
  // We handle the general case by constructing the query string and using
  // the underlying neon query function directly (it accepts (string, values[]) too).
  const entries = Object.entries(conditions);
  const whereParts = entries.map(([key], i) => `${key} = $${i + 1}`).join(" AND ");
  const values = entries.map(([, v]) => v);
  const queryText = `SELECT ${cols} FROM ${table} WHERE ${whereParts}`;

  // neon supports neon.query(string, params) for dynamic queries
  const rows = await (sql as any).query(queryText, values);
  return (rows.rows ?? rows) as T[];
}

/**
 * Generic INSERT query helper
 */
export async function insertInto<T = any>(
  table: string,
  data: Record<string, any>
): Promise<T> {
  const sql = getClient();
  const keys = Object.keys(data);
  const values = Object.values(data);
  const cols = keys.join(", ");
  const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
  const queryText = `INSERT INTO ${table} (${cols}) VALUES (${placeholders}) RETURNING *`;

  const rows = await (sql as any).query(queryText, values);
  const result = rows.rows ?? rows;
  return result[0] as T;
}

/**
 * Generic UPDATE query helper
 */
export async function updateIn<T = any>(
  table: string,
  data: Record<string, any>,
  conditions: Record<string, any>
): Promise<T> {
  const sql = getClient();
  const dataEntries = Object.entries(data);
  const condEntries = Object.entries(conditions);

  const setClauses = dataEntries.map(([key], i) => `${key} = $${i + 1}`).join(", ");
  const whereClauses = condEntries
    .map(([key], i) => `${key} = $${dataEntries.length + i + 1}`)
    .join(" AND ");
  const values = [...dataEntries.map(([, v]) => v), ...condEntries.map(([, v]) => v)];

  const queryText = `UPDATE ${table} SET ${setClauses} WHERE ${whereClauses} RETURNING *`;

  const rows = await (sql as any).query(queryText, values);
  const result = rows.rows ?? rows;
  return result[0] as T;
}

/**
 * Generic DELETE query helper
 */
export async function deleteFrom(
  table: string,
  conditions: Record<string, any>
): Promise<number> {
  const sql = getClient();
  const entries = Object.entries(conditions);
  const whereClauses = entries.map(([key], i) => `${key} = $${i + 1}`).join(" AND ");
  const values = entries.map(([, v]) => v);
  const queryText = `DELETE FROM ${table} WHERE ${whereClauses}`;

  await (sql as any).query(queryText, values);
  return 0;
}

/**
 * Get a single row
 */
export async function getOne<T = any>(
  table: string,
  id: string | number,
  idColumn = "id"
): Promise<T | null> {
  const rows = await selectFrom<T>(table, { [idColumn]: id });
  return rows[0] || null;
}

/**
 * Get count of rows
 */
export async function count(
  table: string,
  conditions?: Record<string, any>
): Promise<number> {
  const sql = getClient();
  if (!conditions || Object.keys(conditions).length === 0) {
    const rows = await (sql as any).query(`SELECT COUNT(*) AS cnt FROM ${table}`, []);
    const result = rows.rows ?? rows;
    return parseInt(result[0]?.cnt ?? "0", 10);
  }

  const entries = Object.entries(conditions);
  const whereClauses = entries.map(([key], i) => `${key} = $${i + 1}`).join(" AND ");
  const values = entries.map(([, v]) => v);
  const queryText = `SELECT COUNT(*) AS cnt FROM ${table} WHERE ${whereClauses}`;

  const rows = await (sql as any).query(queryText, values);
  const result = rows.rows ?? rows;
  return parseInt(result[0]?.cnt ?? "0", 10);
}

export { TABLES };

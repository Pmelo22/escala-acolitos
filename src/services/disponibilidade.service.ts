import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";

export type TipoRestricao = "DIA_SEMANA" | "DATA_ESPECIFICA";

export async function getDisponibilidade(usuarioId: string) {
  const sql = getClient();
  const [restricoes, disponibilidades, preferencias] = await Promise.all([
    sql`
      SELECT id, usuario_id, tipo_restricao, valor, motivo, turno
      FROM restricoes_agenda
      WHERE usuario_id = ${usuarioId}
    `,
    sql`
      SELECT id, usuario_id, tipo, valor
      FROM disponibilidades_agenda
      WHERE usuario_id = ${usuarioId}
    `,
    sql`
      SELECT usuario_id, igreja_id, nivel_preferencia
      FROM preferencias_usuario
      WHERE usuario_id = ${usuarioId}
    `,
  ]);
  return {
    restricoes,
    disponibilidades,
    preferencias,
  };
}

export async function criarRestricao(
  usuarioId: string,
  tipo: TipoRestricao,
  valor: string,
  motivo?: string,
  turno?: string | null
) {
  const sql = getClient();
  const id = uuidv4();
  const [row] = await sql`
    INSERT INTO restricoes_agenda (id, usuario_id, tipo_restricao, valor, motivo, turno)
    VALUES (${id}, ${usuarioId}, ${tipo}, ${valor}, ${motivo ?? null}, ${turno ?? null})
    RETURNING id, usuario_id, tipo_restricao, valor, motivo, turno
  `;
  return row;
}

export async function deletarRestricao(id: string, usuarioId: string) {
  const sql = getClient();
  await sql`
    DELETE FROM restricoes_agenda
    WHERE id = ${id} AND usuario_id = ${usuarioId}
  `;
}

export async function criarDisponibilidade(
  usuarioId: string,
  tipo: TipoRestricao,
  valor: string
) {
  const sql = getClient();
  const id = uuidv4();
  const [row] = await sql`
    INSERT INTO disponibilidades_agenda (id, usuario_id, tipo, valor)
    VALUES (${id}, ${usuarioId}, ${tipo}, ${valor})
    RETURNING id, usuario_id, tipo, valor
  `;
  return row;
}

export async function deletarDisponibilidade(id: string, usuarioId: string) {
  const sql = getClient();
  await sql`
    DELETE FROM disponibilidades_agenda
    WHERE id = ${id} AND usuario_id = ${usuarioId}
  `;
}

export async function salvarPreferencia(
  usuarioId: string,
  igrejaId: string,
  nivelPreferencia: number
) {
  const sql = getClient();
  const existing = await sql`
    SELECT usuario_id FROM preferencias_usuario
    WHERE usuario_id = ${usuarioId} AND igreja_id = ${igrejaId}
  `;

  if (existing.length > 0) {
    const [row] = await sql`
      UPDATE preferencias_usuario
      SET nivel_preferencia = ${nivelPreferencia}
      WHERE usuario_id = ${usuarioId} AND igreja_id = ${igrejaId}
      RETURNING usuario_id, igreja_id, nivel_preferencia
    `;
    return row;
  } else {
    const [row] = await sql`
      INSERT INTO preferencias_usuario (usuario_id, igreja_id, nivel_preferencia)
      VALUES (${usuarioId}, ${igrejaId}, ${nivelPreferencia})
      RETURNING usuario_id, igreja_id, nivel_preferencia
    `;
    return row;
  }
}

export async function deletarPreferencia(usuarioId: string, igrejaId: string) {
  const sql = getClient();
  await sql`
    DELETE FROM preferencias_usuario
    WHERE usuario_id = ${usuarioId} AND igreja_id = ${igrejaId}
  `;
}

/**
 * Server-side database queries
 * Uses @neondatabase/serverless (HTTPS, port 443)
 */

import { getClient } from "@/lib/supabase";

export async function findUsuarioByEmail(email: string) {
  const sql = getClient();
  const rows = await sql`
    SELECT id, nome, email, perfil, ativo, senha_hash
    FROM usuarios
    WHERE email = ${email}
  `;
  return rows[0] ?? null;
}

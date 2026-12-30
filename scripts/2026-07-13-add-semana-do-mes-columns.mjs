// scripts/2026-07-13-add-semana-do-mes-columns.mjs
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
for (const line of envContent.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [key, ...rest] = line.split('=');
  if (!key) continue;
  let value = rest.join('=').trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  process.env[key.trim()] = value;
}

const sql = neon(process.env.DATABASE_URL);

await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS semana_do_mes INTEGER`;
await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS pular_semana_do_mes INTEGER`;
await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS aviso TEXT`;

const cols = await sql`
  SELECT column_name, data_type
  FROM information_schema.columns
  WHERE table_name = 'missas_template'
    AND column_name IN ('semana_do_mes', 'pular_semana_do_mes', 'aviso')
  ORDER BY column_name
`;
console.log('Colunas confirmadas:', cols);

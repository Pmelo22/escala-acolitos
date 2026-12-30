// scripts/2026-07-13-seed-missa-terca-liturgia.mjs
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

const IGREJA_ID = 'd43aef8f-ae11-4736-bad4-030516e25a66'; // Paróquia Santo Antônio de Pádua
const AVISO_LITURGIA =
  'Nesta missa, 3 dos 5 acólitos escalados são responsáveis pela liturgia: 1ª leitura, salmo, 2ª leitura e preces.';

// 1. Funções de liturgia
await sql`
  INSERT INTO funcoes (nome, ativo) VALUES
  ('1ª Leitura', true),
  ('Salmo', true),
  ('2ª Leitura', true),
  ('Preces', true)
  ON CONFLICT (nome) DO NOTHING
`;

// 2. Template A: 1ª terça do mês, 5 vagas, aviso de liturgia
await sql`
  INSERT INTO missas_template (igreja_id, dia_semana, horario, vagas_minimas, semana_do_mes, aviso, ativo)
  VALUES (${IGREJA_ID}, 2, '19:30', 5, 1, ${AVISO_LITURGIA}, true)
`;

// 3. Template B: demais terças do mês, 2 vagas
await sql`
  INSERT INTO missas_template (igreja_id, dia_semana, horario, vagas_minimas, pular_semana_do_mes, ativo)
  VALUES (${IGREJA_ID}, 2, '19:30', 2, 1, true)
`;

// Verificação
const funcoes = await sql`
  SELECT nome FROM funcoes
  WHERE nome IN ('1ª Leitura', 'Salmo', '2ª Leitura', 'Preces')
  ORDER BY nome
`;
console.log('Funções de liturgia:', funcoes);

const templates = await sql`
  SELECT id, dia_semana, horario, vagas_minimas, semana_do_mes, pular_semana_do_mes, aviso
  FROM missas_template
  WHERE igreja_id = ${IGREJA_ID} AND dia_semana = 2 AND horario = '19:30'
  ORDER BY semana_do_mes NULLS LAST
`;
console.log('Templates de terça 19h30:', templates);

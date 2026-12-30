import { neon } from "@neondatabase/serverless";
import { readFileSync } from "fs";
import { resolve } from "path";

// Manual .env.local parser
const envPath = resolve(process.cwd(), ".env.local");
const envContent = readFileSync(envPath, "utf8");
for (const line of envContent.split("\n")) {
  const match = line.match(/^([^=]+)="?([^"]*)"?$/);
  if (match) process.env[match[1].trim()] = match[2].trim();
}

const sql = neon(process.env.DATABASE_URL!);

async function migrate() {
  console.log("Running migrations...");

  await sql`
    ALTER TABLE escalas
      ADD COLUMN IF NOT EXISTS gerado_automaticamente BOOLEAN NOT NULL DEFAULT FALSE
  `;
  console.log("✓ escalas.gerado_automaticamente added");

  await sql`
    ALTER TABLE restricoes_agenda
      ADD COLUMN IF NOT EXISTS turno VARCHAR(10) DEFAULT NULL
      CHECK (turno IS NULL OR turno IN ('MANHA', 'TARDE', 'NOITE'))
  `;
  console.log("✓ restricoes_agenda.turno added");

  // Check existing status constraint on escalas
  const constraints = await sql`
    SELECT conname, pg_get_constraintdef(oid)
    FROM pg_constraint
    WHERE conrelid = 'escalas'::regclass AND contype = 'c'
  `;
  console.log("Escalas constraints:", JSON.stringify(constraints, null, 2));

  await sql`
    ALTER TABLE usuarios
      ADD COLUMN IF NOT EXISTS excluir_geracao_auto BOOLEAN NOT NULL DEFAULT FALSE
  `;
  console.log("✓ usuarios.excluir_geracao_auto added");

  // Add PRESENTE to the status_escala enum (if it exists as an enum type)
  await sql`ALTER TYPE status_escala ADD VALUE IF NOT EXISTS 'PRESENTE'`;
  console.log("✓ status_escala enum: PRESENTE added");

  await sql`
    CREATE TABLE IF NOT EXISTS tokens_reset_senha (
      id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
      usuario_id  UUID        NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      token       TEXT        NOT NULL UNIQUE,
      expira_em   TIMESTAMPTZ NOT NULL,
      usado       BOOLEAN     NOT NULL DEFAULT FALSE,
      criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  console.log("✓ tokens_reset_senha table created");

  // Tabela de contestações de falta
  await sql`
    CREATE TABLE IF NOT EXISTS contestacoes_falta (
      id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
      escala_id     UUID        NOT NULL REFERENCES escalas(id) ON DELETE CASCADE,
      usuario_id    UUID        NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      funcao_id     UUID        REFERENCES funcoes(id),
      mensagem      TEXT,
      status        VARCHAR(20) NOT NULL DEFAULT 'PENDENTE'
                                CHECK (status IN ('PENDENTE','APROVADA','REJEITADA')),
      criado_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolvido_em  TIMESTAMPTZ,
      resolvido_por UUID        REFERENCES usuarios(id)
    )
  `;
  console.log("✓ contestacoes_falta table created");

  // Foto da fachada da igreja (data URL base64), usada nos cards de celebração
  await sql`ALTER TABLE igrejas ADD COLUMN IF NOT EXISTS foto_url TEXT`;
  console.log("✓ igrejas.foto_url added");

  console.log("All migrations applied.");
}

migrate().catch(console.error);

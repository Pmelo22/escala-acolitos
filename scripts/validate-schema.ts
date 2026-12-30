const { getClient } = require("../src/lib/supabase");
const { readFileSync } = require("fs");
const { resolve } = require("path");

const envPath = resolve(process.cwd(), ".env.local");
const envContent = readFileSync(envPath, "utf8");
for (const line of envContent.split("\n")) {
  const match = line.match(/^([^=]+)="?([^"]*)"?$/);
  if (match) process.env[match[1].trim()] = match[2].trim();
}

async function validateSchema() {
  const sql = getClient();
  console.log('\n=== SCHEMA VALIDATION ===\n');

  const tables = ['escalas', 'missas', 'missas_template', 'instrucoes_missa'];

  for (const table of tables) {
    try {
      console.log(`\n-- TABLE: ${table.toUpperCase()} --`);
      const rows = await sql`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = ${table}
        ORDER BY ordinal_position
      `;

      rows.forEach((r: any) => {
        console.log(
          `  ${r.column_name.padEnd(25)} | ${r.data_type.padEnd(15)} | nullable: ${r.is_nullable}`
        );
      });
    } catch (error: any) {
      console.error(`  ERROR: ${error.message}`);
    }
  }

  console.log('\n=== DONE ===\n');
  process.exit(0);
}

// Run the validation
validateSchema().catch(console.error);

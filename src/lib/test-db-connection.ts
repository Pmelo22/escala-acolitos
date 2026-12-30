import { getClient } from "@/lib/supabase";

/**
 * Quick test file to verify database connection via Neon serverless
 * Run with: npx ts-node src/lib/test-db-connection.ts
 */

async function testConnection() {
  const sql = getClient();
  console.log("Testando conexão com o banco de dados via Neon serverless...\n");

  try {
    // Test 1: Count users
    console.log("1. Contando usuários...");
    const userCountRows = await sql`SELECT COUNT(*) AS cnt FROM usuarios`;
    const userCount = userCountRows[0]?.cnt ?? 0;
    console.log("   Total de usuários:", userCount, "\n");

    // Test 2: List igrejas
    console.log("2. Listando igrejas...");
    const igrejas = await sql`SELECT nome FROM igrejas LIMIT 5`;
    console.log("   Igrejas encontradas:", igrejas.length);
    igrejas.forEach((ig: any) => console.log(`     - ${ig.nome}`));
    console.log();

    // Test 3: Count acolitos
    console.log("3. Contando acolitos...");
    const acolitoRows = await sql`SELECT COUNT(*) AS cnt FROM usuarios WHERE perfil = 'acolito'`;
    const acolitoCount = acolitoRows[0]?.cnt ?? 0;
    console.log("   Acolitos:", acolitoCount, "\n");

    // Test 4: Find admin user
    console.log("4. Buscando usuário admin...");
    const email = "admin@paroquia.com";
    const userRows = await sql`SELECT nome, email, perfil FROM usuarios WHERE email = ${email}`;
    const user = userRows[0] ?? null;
    if (user) {
      console.log("   Usuário encontrado!");
      console.log(`   Nome: ${user.nome}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Perfil: ${user.perfil}\n`);
    } else {
      console.log("   Usuário não encontrado\n");
    }

    console.log("Todos os testes passaram! Banco conectado e funcionando.");
  } catch (error) {
    console.error("Erro na conexão:", error);
    process.exit(1);
  }
}

testConnection();

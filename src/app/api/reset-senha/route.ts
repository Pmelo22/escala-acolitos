import { NextRequest, NextResponse } from "next/server";
import { getClient } from "@/lib/supabase";
import { gerarToken } from "@/lib/convites";
import { getResetSenhaUrl } from "@/lib/app-url";
import { enviarResetSenha } from "@/lib/email";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";

/** POST — solicita reset: { email } */
export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    if (!email || typeof email !== "string") {
      return NextResponse.json({ erro: "E-mail obrigatório" }, { status: 400 });
    }

    const sql = getClient();

    // Busca o usuário (retorna sucesso mesmo se não existir — segurança)
    const [usuario] = await sql`
      SELECT id, nome, email FROM usuarios
      WHERE LOWER(email) = LOWER(${email.trim()}) AND ativo = true
      LIMIT 1
    `;

    if (usuario) {
      // Invalida tokens anteriores não usados
      await sql`
        UPDATE tokens_reset_senha
        SET usado = true
        WHERE usuario_id = ${usuario.id} AND usado = false
      `;

      // Cria novo token com validade de 1 hora
      const token = gerarToken();
      const expiraEm = new Date(Date.now() + 60 * 60 * 1000); // 1h

      await sql`
        INSERT INTO tokens_reset_senha (id, usuario_id, token, expira_em)
        VALUES (${uuidv4()}, ${usuario.id}, ${token}, ${expiraEm.toISOString()})
      `;

      const link = getResetSenhaUrl(token);

      try {
        await enviarResetSenha({
          destinatario: usuario.email as string,
          nome: usuario.nome as string,
          link,
        });
      } catch (emailErr) {
        console.error("[reset-senha] Falha ao enviar e-mail:", emailErr);
      }
    }

    // Sempre retorna sucesso (não revelar se o e-mail existe)
    return NextResponse.json({ sucesso: true });
  } catch (error) {
    console.error("Erro no POST /api/reset-senha:", error);
    return NextResponse.json({ erro: "Erro interno" }, { status: 500 });
  }
}

/** PUT — confirma reset: { token, novaSenha } */
export async function PUT(request: NextRequest) {
  try {
    const { token, novaSenha } = await request.json();

    if (!token || !novaSenha) {
      return NextResponse.json({ erro: "Token e nova senha são obrigatórios" }, { status: 400 });
    }
    if (novaSenha.length < 6) {
      return NextResponse.json({ erro: "A senha deve ter pelo menos 6 caracteres" }, { status: 400 });
    }

    const sql = getClient();

    const [registro] = await sql`
      SELECT id, usuario_id, expira_em, usado
      FROM tokens_reset_senha
      WHERE token = ${token}
      LIMIT 1
    `;

    if (!registro) {
      return NextResponse.json({ erro: "Link inválido ou expirado." }, { status: 400 });
    }
    if (registro.usado) {
      return NextResponse.json({ erro: "Este link já foi utilizado." }, { status: 400 });
    }
    if (new Date(registro.expira_em as string) < new Date()) {
      return NextResponse.json({ erro: "Link expirado. Solicite um novo." }, { status: 400 });
    }

    const senhaHash = await bcrypt.hash(novaSenha, 12);

    await sql`
      UPDATE usuarios SET senha_hash = ${senhaHash}
      WHERE id = ${registro.usuario_id}
    `;

    await sql`
      UPDATE tokens_reset_senha SET usado = true
      WHERE id = ${registro.id}
    `;

    return NextResponse.json({ sucesso: true });
  } catch (error) {
    console.error("Erro no PUT /api/reset-senha:", error);
    return NextResponse.json({ erro: "Erro interno" }, { status: 500 });
  }
}

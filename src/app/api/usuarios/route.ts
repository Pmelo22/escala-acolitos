import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";
import { canManageRoles, isAdminLike } from "@/lib/auth-utils";
import { getCadastroUrl } from "@/lib/app-url";

/** Perfis que qualquer admin-like pode atribuir */
const PERFIS_LIVRES = ["ACOLITO", "FREI"] as const;
/** Perfis restritos: somente ADMIN pode atribuir */
const PERFIS_RESTRITOS = ["COORDENADOR", "COORDENADOR_VISITANTE", "ADMIN"] as const;

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  }

  // Qualquer usuário autenticado pode listar acólitos para troca direta
  const { searchParams: sp0 } = new URL(request.url);
  if (sp0.get("tipo") === "acolitos") {
    try {
      const sql = getClient();
      const usuarios = await sql`
        SELECT id, nome
        FROM usuarios
        WHERE ativo = true
          AND perfil IN ('ACOLITO', 'COORDENADOR', 'COORDENADOR_VISITANTE', 'ADMIN')
          AND id != ${session.user.id}
        ORDER BY nome ASC
      `;
      return NextResponse.json({ sucesso: true, usuarios });
    } catch {
      return NextResponse.json({ erro: "Erro ao buscar acólitos" }, { status: 500 });
    }
  }

  if (!isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const perfil = searchParams.get("perfil");

    if (id) {
      const rows = await sql`
        SELECT id, nome, email, telefone, perfil, ativo, data_inicio_servico
        FROM usuarios
        WHERE id = ${id}
      `;
      const usuario = rows[0] ?? null;

      if (!usuario) {
        return NextResponse.json(
          { sucesso: false, erro: "Usuário não encontrado" },
          { status: 404 }
        );
      }

      return NextResponse.json({ sucesso: true, usuario });
    }

    const usuarios = perfil
      ? await sql`
          SELECT id, nome, email, telefone, perfil, ativo, data_inicio_servico, excluir_geracao_auto
          FROM usuarios
          WHERE ativo = true AND perfil = ${perfil}
          ORDER BY nome ASC
        `
      : await sql`
          SELECT id, nome, email, telefone, perfil, ativo, data_inicio_servico, excluir_geracao_auto
          FROM usuarios
          WHERE ativo = true
          ORDER BY nome ASC
        `;

    return NextResponse.json({ sucesso: true, usuarios });
  } catch (error) {
    console.error("Erro no GET /api/usuarios:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao buscar usuários" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const body = await request.json();
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const perfil = body.perfil as string | undefined;

    if (!nome || !email || !perfil) {
      return NextResponse.json({ erro: "nome, email e perfil obrigatórios" }, { status: 400 });
    }

    // Apenas ADMIN pode criar usuários com perfil restrito (coordenadores e admin)
    if (
      (PERFIS_RESTRITOS as readonly string[]).includes(perfil) &&
      !canManageRoles(session.user.perfil as string)
    ) {
      return NextResponse.json(
        { erro: "Somente o Acólito Admin pode atribuir esse perfil" },
        { status: 403 }
      );
    }

    const [usuarioExistente] = await sql`
      SELECT id, ativo, senha_hash IS NOT NULL AS tem_senha
      FROM usuarios
      WHERE LOWER(email) = ${email}
      LIMIT 1
    `;

    // Usuário ativo e já com senha → não permite criar duplicata
    if (usuarioExistente?.ativo && usuarioExistente?.tem_senha) {
      return NextResponse.json(
        { erro: "Já existe um usuário ativo com este e-mail" },
        { status: 409 }
      );
    }

    // Usuário ativo mas SEM senha → nunca completou o cadastro.
    // Permite reenviar o convite normalmente (cai no bloco de "usuário existente" abaixo).

    let usuarioId: string;
    let usuario: { id: string; nome: string; email: string; perfil: string };

    if (usuarioExistente) {
      usuarioId = usuarioExistente.id as string;
      const rows = await sql`
        UPDATE usuarios
        SET
          nome = ${nome},
          email = ${email},
          perfil = ${perfil},
          ativo = true
        WHERE id = ${usuarioId}
        RETURNING id, nome, email, perfil
      `;
      usuario = rows[0] as { id: string; nome: string; email: string; perfil: string };

      await sql`
        UPDATE convites_usuario
        SET usado = true
        WHERE usuario_id = ${usuarioId}
      `;
    } else {
      usuarioId = uuidv4();
      const rows = await sql`
        INSERT INTO usuarios (id, nome, email, perfil)
        VALUES (${usuarioId}, ${nome}, ${email}, ${perfil})
        RETURNING id, nome, email, perfil
      `;
      usuario = rows[0] as { id: string; nome: string; email: string; perfil: string };
    }

    const { gerarToken, gerarExpiracao } = await import("@/lib/convites");
    const token = gerarToken();
    const expiresAt = gerarExpiracao();

    const conviteId = uuidv4();
    await sql`
      INSERT INTO convites_usuario (id, usuario_id, token, expira_em)
      VALUES (${conviteId}, ${usuarioId}, ${token}, ${expiresAt})
    `;

    const link = getCadastroUrl(token);
    let emailEnviado = false;
    let emailFallbackEnviado = false;

    try {
      const { enviarConvite } = await import("@/lib/email");
      await enviarConvite({ destinatario: email, nome, link });
      emailEnviado = true;
    } catch (emailErr) {
      console.error("Aviso: falha ao enviar email de convite para destinatário:", emailErr);
      // Fallback: envia o link para o admin (único endereço que Resend sandbox aceita)
      const adminEmail = session.user.email as string | undefined;
      if (adminEmail && adminEmail !== email) {
        try {
          const { enviarConviteFallbackAdmin } = await import("@/lib/email");
          await enviarConviteFallbackAdmin({
            adminEmail,
            nomeConvidado: nome,
            emailConvidado: email,
            link,
          });
          emailFallbackEnviado = true;
        } catch (fallbackErr) {
          console.error("Aviso: falha no envio de fallback para admin:", fallbackErr);
        }
      }
    }

    return NextResponse.json(
      {
        sucesso: true,
        usuario,
        link,
        emailEnviado,
        emailFallbackEnviado,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro no POST /api/usuarios:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao criar usuário" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const body = await request.json();
    const { id, nome, telefone, perfil, ativo, dataInicioServico, excluirGeracaoAuto } = body;

    if (!id) {
      return NextResponse.json(
        { sucesso: false, erro: "id é obrigatório" },
        { status: 400 }
      );
    }

    // Apenas ADMIN pode alterar para perfil restrito (coordenadores e admin)
    if (
      perfil &&
      (PERFIS_RESTRITOS as readonly string[]).includes(perfil) &&
      !canManageRoles(session.user.perfil as string)
    ) {
      return NextResponse.json(
        { erro: "Somente o Acólito Admin pode atribuir esse perfil" },
        { status: 403 }
      );
    }

    const updates: Record<string, any> = {};
    if (nome) updates.nome = nome;
    if (telefone) updates.telefone = telefone;
    if (perfil) updates.perfil = perfil;
    if (ativo !== undefined) updates.ativo = ativo;
    if (dataInicioServico) updates.data_inicio_servico = new Date(dataInicioServico).toISOString();
    if (excluirGeracaoAuto !== undefined) updates.excluir_geracao_auto = excluirGeracaoAuto;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { sucesso: false, erro: "Nenhum campo para atualizar" },
        { status: 400 }
      );
    }

    // Build a single UPDATE query covering all possible combinations
    // by always passing each field (using existing value when not provided)
    const [current] = await sql`
      SELECT nome, telefone, perfil, ativo, data_inicio_servico, excluir_geracao_auto
      FROM usuarios WHERE id = ${id}
    `;
    if (!current) {
      return NextResponse.json(
        { sucesso: false, erro: "Usuário não encontrado" },
        { status: 404 }
      );
    }

    const [usuario] = await sql`
      UPDATE usuarios
      SET
        nome = ${updates.nome ?? current.nome},
        telefone = ${updates.telefone ?? current.telefone},
        perfil = ${updates.perfil ?? current.perfil},
        ativo = ${updates.ativo ?? current.ativo},
        data_inicio_servico = ${updates.data_inicio_servico ?? current.data_inicio_servico},
        excluir_geracao_auto = ${updates.excluir_geracao_auto ?? current.excluir_geracao_auto}
      WHERE id = ${id}
      RETURNING id, nome, email, telefone, perfil, ativo, data_inicio_servico, excluir_geracao_auto
    `;

    return NextResponse.json({ sucesso: true, usuario });
  } catch (error) {
    console.error("Erro no PUT /api/usuarios:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao atualizar usuário" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  try {
    const sql = getClient();
    const { nome, telefone, senhaAtual, novaSenha } = await request.json();
    let usuarioId = session.user.id;

    const updates: Record<string, unknown> = {};
    if (typeof nome === "string" && nome.trim() !== "") updates.nome = nome.trim();
    if (typeof telefone === "string" && telefone !== "") updates.telefone = telefone;

    if (novaSenha) {
      if (novaSenha.length < 6) {
        return NextResponse.json({ erro: "Nova senha deve ter no mínimo 6 caracteres" }, { status: 400 });
      }
      const rows = await sql`SELECT senha_hash FROM usuarios WHERE id = ${usuarioId}`;
      const usuario = rows[0] ?? null;
      if (!usuario?.senha_hash) return NextResponse.json({ erro: "Sem senha definida" }, { status: 400 });

      const ok = await bcrypt.compare(senhaAtual ?? "", usuario.senha_hash);
      if (!ok) return NextResponse.json({ erro: "Senha atual incorreta" }, { status: 400 });

      updates.senha_hash = await bcrypt.hash(novaSenha, 12);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ erro: "Nenhum campo para atualizar" }, { status: 400 });
    }

    let currentRows = await sql`
      SELECT id, nome, telefone, senha_hash FROM usuarios WHERE id = ${usuarioId}
    `;
    // Fallback: se o ID da sessão não bate (usuário foi deletado e recriado),
    // tenta encontrar pelo e-mail e assume o novo registro.
    if (currentRows.length === 0 && session.user.email) {
      currentRows = await sql`
        SELECT id, nome, telefone, senha_hash FROM usuarios
        WHERE LOWER(email) = LOWER(${session.user.email}) AND ativo = true
        LIMIT 1
      `;
      if (currentRows.length > 0) usuarioId = currentRows[0].id as string;
    }
    const current = currentRows[0] ?? null;

    if (!current) {
      return NextResponse.json({ erro: "Usuário não encontrado" }, { status: 404 });
    }

    const [updatedUser] = await sql`
      UPDATE usuarios
      SET
        nome       = ${(updates.nome       ?? current.nome)       as string},
        telefone   = ${(updates.telefone   ?? current.telefone)   as string},
        senha_hash = ${(updates.senha_hash ?? current.senha_hash) as string}
      WHERE id = ${usuarioId}
      RETURNING id, nome, email, telefone
    `;

    return NextResponse.json({ sucesso: true, usuario: updatedUser });
  } catch (error) {
    console.error("Erro ao atualizar usuário:", error);
    return NextResponse.json({ erro: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session || !isAdminLike(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const sql = getClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { sucesso: false, erro: "id é obrigatório" },
        { status: 400 }
      );
    }

    // Bug 6: impede que o admin se auto-exclua
    if (id === session.user.id) {
      return NextResponse.json(
        { sucesso: false, erro: "Você não pode excluir sua própria conta." },
        { status: 400 }
      );
    }

    // Hard delete: remove o usuário e todos os registros relacionados
    // 1. Remove escalas_funcoes vinculadas às escalas do usuário
    await sql`
      DELETE FROM escala_funcoes
      WHERE escala_id IN (SELECT id FROM escalas WHERE usuario_id = ${id})
    `;
    // 2. Restaura status das escalas que estavam com substituição ativa antes de deletar
    //    (evita escalas presas em PEDINDO_SUBSTITUICAO sem substituição correspondente)
    await sql`
      UPDATE escalas SET status = 'CONFIRMADO'
      WHERE status IN ('PEDINDO_SUBSTITUICAO', 'SUBSTITUIDO')
        AND id IN (
          SELECT escala_origem_id FROM substituicoes
          WHERE (usuario_solicitante_id = ${id} OR usuario_substituto_id = ${id})
            AND status NOT IN ('CONCLUIDA', 'CANCELADA')
        )
    `;
    // 3. Remove substituições onde o usuário é solicitante ou substituto
    await sql`
      DELETE FROM substituicoes
      WHERE usuario_solicitante_id = ${id} OR usuario_substituto_id = ${id}
    `;
    // 4. Remove escalas do usuário
    await sql`DELETE FROM escalas WHERE usuario_id = ${id}`;
    // 4. Remove instruções de missa criadas pelo frei
    await sql`DELETE FROM instrucoes_missa WHERE frei_id = ${id}`;
    // 5. Desvincula o frei de missas e templates (campo nullable)
    await sql`UPDATE missas SET frei_id = NULL WHERE frei_id = ${id}`;
    await sql`UPDATE missas_template SET frei_id = NULL WHERE frei_id = ${id}`;
    // 6. Remove restrições, disponibilidades e preferências
    await sql`DELETE FROM restricoes_agenda WHERE usuario_id = ${id}`;
    await sql`DELETE FROM disponibilidades_agenda WHERE usuario_id = ${id}`;
    await sql`DELETE FROM preferencias_usuario WHERE usuario_id = ${id}`;
    // 7. Remove convites pendentes
    await sql`DELETE FROM convites_usuario WHERE usuario_id = ${id}`;
    // 8. Exclui o usuário
    await sql`DELETE FROM usuarios WHERE id = ${id}`;

    return NextResponse.json({
      sucesso: true,
      mensagem: "Usuário excluído",
    });
  } catch (error) {
    console.error("Erro no DELETE /api/usuarios:", error);
    return NextResponse.json(
      { sucesso: false, erro: "Erro ao excluir usuário" },
      { status: 500 }
    );
  }
}

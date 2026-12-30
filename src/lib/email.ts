import nodemailer from "nodemailer";

function createTransport() {
  // SMTP genérico (Outlook, Hotmail, etc.)
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: false, // STARTTLS
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  // Atalho Gmail
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

function getSender() {
  const name = process.env.EMAIL_SENDER_NAME ?? "Sistema Angele Dei";
  const email = process.env.SMTP_HOST
    ? (process.env.SMTP_USER ?? "")
    : (process.env.GMAIL_USER ?? "");
  return `"${name}" <${email}>`;
}

function isConfigured() {
  return !!(process.env.SMTP_HOST
    ? process.env.SMTP_USER && process.env.SMTP_PASS
    : process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}) {
  if (!isConfigured()) {
    console.warn("[email] Credenciais SMTP não configuradas — pulando envio para", to);
    return null;
  }

  const transporter = createTransport();
  const info = await transporter.sendMail({
    from: getSender(),
    to,
    subject,
    text,
    html,
  });
  return info;
}

export async function enviarConvite({
  destinatario,
  nome,
  link,
}: {
  destinatario: string;
  nome: string;
  link: string;
}) {
  return sendEmail({
    to: destinatario,
    subject: "Convite para Escala de Acólitos",
    text: textoConvite({ nome, link }),
    html: htmlConvite({ nome, link }),
  });
}

/**
 * Fallback: envia o link de convite para o e-mail do admin
 * quando a entrega direta ao convidado falha.
 */
export async function enviarConviteFallbackAdmin({
  adminEmail,
  nomeConvidado,
  emailConvidado,
  link,
}: {
  adminEmail: string;
  nomeConvidado: string;
  emailConvidado: string;
  link: string;
}) {
  return sendEmail({
    to: adminEmail,
    subject: `[Ação necessária] Convite para ${nomeConvidado}`,
    text: [
      `O sistema não conseguiu entregar o convite diretamente para ${emailConvidado}.`,
      "",
      `Encaminhe o link abaixo para ${nomeConvidado} via WhatsApp ou outro canal:`,
      link,
      "",
      "O link expira em 48 horas.",
    ].join("\n"),
    html: `
<body style="font-family:Arial,sans-serif;background:#f4f4f5;padding:40px 0;">
  <table width="560" style="background:#fff;border-radius:8px;padding:32px 40px;margin:0 auto;box-shadow:0 2px 8px rgba(0,0,0,.08);">
    <tr><td style="border-left:4px solid #C9973A;padding-left:16px;margin-bottom:24px;">
      <p style="margin:0;font-size:13px;color:#92400E;font-weight:bold;">AÇÃO NECESSÁRIA — ENCAMINHE ESTE LINK</p>
    </td></tr>
    <tr><td style="padding-top:20px;">
      <p style="font-size:15px;color:#374151;">
        O sistema não conseguiu entregar o convite diretamente para
        <strong>${emailConvidado}</strong>.
      </p>
      <p style="font-size:15px;color:#374151;">
        Encaminhe o link abaixo para <strong>${nomeConvidado}</strong>
        via WhatsApp ou outro canal de sua preferência:
      </p>
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:16px;margin:20px 0;word-break:break-all;">
        <a href="${link}" style="color:#6b0f1a;font-size:14px;">${link}</a>
      </div>
      <p style="font-size:13px;color:#6b7280;">O link expira em <strong>48 horas</strong>.</p>
    </td></tr>
  </table>
</body>`,
  });
}

export async function enviarResetSenha({
  destinatario,
  nome,
  link,
}: {
  destinatario: string;
  nome: string;
  link: string;
}) {
  return sendEmail({
    to: destinatario,
    subject: "Redefinição de senha — Angele Dei",
    text: [
      `Olá, ${nome}!`,
      "",
      "Recebemos um pedido para redefinir a senha da sua conta no Sistema Angele Dei.",
      "Clique no link abaixo para criar uma nova senha:",
      link,
      "",
      "O link expira em 1 hora.",
      "Se você não solicitou isso, ignore este e-mail — sua senha permanece a mesma.",
    ].join("\n"),
    html: `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08);">
        <tr>
          <td style="background:#6b0f1a;padding:32px 40px;text-align:center;">
            <p style="margin:0;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:.5px;">Angele Dei</p>
            <p style="margin:6px 0 0;color:#f5c6cb;font-size:13px;">Sistema de Escala de Acólitos</p>
          </td>
        </tr>
        <tr>
          <td style="padding:40px 40px 32px;">
            <p style="margin:0 0 16px;font-size:16px;color:#111827;">Olá, <strong>${nome}</strong>!</p>
            <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.6;">
              Recebemos um pedido para redefinir a senha da sua conta.<br />
              Clique no botão abaixo para criar uma nova senha:
            </p>
            <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr>
                <td style="background:#6b0f1a;border-radius:6px;">
                  <a href="${link}" style="display:inline-block;padding:14px 32px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:6px;">
                    Redefinir minha senha
                  </a>
                </td>
              </tr>
            </table>
            <p style="margin:24px 0 0;font-size:13px;color:#6b7280;">
              O link expira em <strong>1 hora</strong>.<br />
              Se você não solicitou a redefinição, ignore este e-mail — sua senha permanece a mesma.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;padding:20px 40px;border-top:1px solid #e5e7eb;">
            <p style="margin:0;font-size:12px;color:#9ca3af;text-align:center;">
              Se o botão não funcionar, copie e cole este link no navegador:<br />
              <a href="${link}" style="color:#6b0f1a;word-break:break-all;">${link}</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });
}

function textoConvite({ nome, link }: { nome: string; link: string }) {
  return [
    `Olá, ${nome}!`,
    "",
    "Você foi convidado para fazer parte do sistema de Escala de Acólitos.",
    "Clique no link abaixo para definir sua senha e acessar o Sistema Angele Dei:",
    link,
    "",
    "O link expira em 48 horas.",
  ].join("\n");
}

function htmlConvite({ nome, link }: { nome: string; link: string }) {
  return `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Convite — Escala de Acólitos</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08);">
          <tr>
            <td style="background:#6b0f1a;padding:32px 40px;text-align:center;">
              <p style="margin:0;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:.5px;">
                Escala de Acólitos
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 40px 32px;">
              <p style="margin:0 0 16px;font-size:16px;color:#111827;">
                Olá, <strong>${nome}</strong>!
              </p>
              <p style="margin:0 0 24px;font-size:15px;color:#374151;line-height:1.6;">
                Você foi convidado para fazer parte do Sistema Angele Dei.
                Clique no botão abaixo para definir sua senha e acessar o sistema.
              </p>
              <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
                <tr>
                  <td style="background:#6b0f1a;border-radius:6px;">
                    <a href="${link}"
                       style="display:inline-block;padding:14px 32px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:6px;">
                      Definir senha para acesso ao Sistema Angele Dei
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:24px 0 0;font-size:13px;color:#6b7280;">
                O link expira em <strong>48 horas</strong>.
                Se você não esperava este convite, ignore este e-mail.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;padding:20px 40px;border-top:1px solid #e5e7eb;">
              <p style="margin:0;font-size:12px;color:#9ca3af;text-align:center;">
                Se o botão não funcionar, copie e cole este link no navegador:<br />
                <a href="${link}" style="color:#6b0f1a;word-break:break-all;">${link}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

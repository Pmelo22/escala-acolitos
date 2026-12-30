import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sendEmail } from "@/lib/email";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session || session.user?.perfil !== "ADMIN") {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const destinatario = searchParams.get("to") ?? (session.user.email as string);

  const usandoSMTP = !!process.env.SMTP_HOST;
  const diagnostico = usandoSMTP
    ? {
        modo: "SMTP genérico",
        SMTP_HOST: process.env.SMTP_HOST,
        SMTP_USER: process.env.SMTP_USER ?? "AUSENTE ⚠️",
        SMTP_PASS: process.env.SMTP_PASS ? "presente" : "AUSENTE ⚠️",
        destinatario,
      }
    : {
        modo: "Gmail",
        GMAIL_USER: process.env.GMAIL_USER ?? "AUSENTE ⚠️",
        GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD ? "presente" : "AUSENTE ⚠️",
        destinatario,
      };

  try {
    const info = await sendEmail({
      to: destinatario,
      subject: "✅ Teste de e-mail — Escala de Acólitos",
      text: `Olá! Este é um e-mail de diagnóstico enviado para ${destinatario}.\n\nSe você recebeu esta mensagem, o Gmail SMTP está configurado corretamente.`,
    });

    return NextResponse.json({
      sucesso: true,
      diagnostico,
      messageId: (info as any)?.messageId ?? null,
      mensagem: `E-mail enviado para ${destinatario} — verifique inbox e spam.`,
    });
  } catch (err) {
    return NextResponse.json({
      sucesso: false,
      diagnostico,
      erro: err instanceof Error ? err.message : String(err),
    });
  }
}

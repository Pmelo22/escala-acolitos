import { sendEmail } from "@/lib/email";

// ─── Message formatters (pure functions — easy to test) ──────────────────────

export function formatarMensagemEscala(
  nomeAcolito: string,
  nomeIgreja: string,
  dataHora: Date
): string {
  const data = dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Olá ${nomeAcolito}! Você foi escalado para servir na ${nomeIgreja} no dia ${data} às ${hora}. Acesse o app para ver os detalhes.`;
}

export function formatarMensagemSubstituicao(
  nomeIgreja: string,
  dataHora: Date,
  nomeSolicitante: string
): string {
  const data = dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Vaga disponível! ${nomeSolicitante} não pode ir na ${nomeIgreja} em ${data} às ${hora}. Acesse o app para aceitar.`;
}

// ─── Email sender ─────────────────────────────────────────────────────────────

export async function enviarEmailEscala(
  emailDestinatario: string,
  nomeAcolito: string,
  nomeIgreja: string,
  dataHora: Date
) {
  const corpo = formatarMensagemEscala(nomeAcolito, nomeIgreja, dataHora);
  await sendEmail({
    to: emailDestinatario,
    subject: `Você foi escalado — ${nomeIgreja}`,
    text: corpo,
  });
}

export async function enviarEmailConvite(
  emailDestinatario: string,
  nomeUsuario: string,
  link: string
) {
  await sendEmail({
    to: emailDestinatario,
    subject: "Convite — Escala de Acólitos",
    text: `Olá ${nomeUsuario}! Você foi adicionado ao sistema de escala.\n\nClique no link para criar sua senha (válido por 48h):\n${link}`,
  });
}

// ─── WhatsApp sender ──────────────────────────────────────────────────────────

export async function enviarWhatsApp(telefone: string, mensagem: string) {
  const instanceId = process.env.ZAPI_INSTANCE_ID;
  const token = process.env.ZAPI_TOKEN;

  if (!instanceId || !token) {
    console.log("[whatsapp] Z-API not configured — skipping message:", mensagem);
    return;
  }

  const url = `https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`;
  const phoneFormatted = telefone.replace(/\D/g, "");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phoneFormatted, message: mensagem }),
  });

  if (!res.ok) {
    console.error("[whatsapp] Z-API error:", await res.text());
  }
}

// ─── High-level notification dispatchers ─────────────────────────────────────

export async function notificarAcolitoEscalado(params: {
  email: string;
  telefone?: string | null;
  nome: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  await enviarEmailEscala(params.email, params.nome, params.nomeIgreja, params.dataHora);
  if (params.telefone) {
    const msg = formatarMensagemEscala(params.nome, params.nomeIgreja, params.dataHora);
    await enviarWhatsApp(params.telefone, msg);
  }
}

export async function notificarVagaAberta(params: {
  acolitos: Array<{ email: string; telefone?: string | null; nome: string }>;
  nomeIgreja: string;
  dataHora: Date;
  nomeSolicitante: string;
}) {
  const msg = formatarMensagemSubstituicao(params.nomeIgreja, params.dataHora, params.nomeSolicitante);
  await Promise.allSettled(
    params.acolitos.map(async (a) => {
      if (a.telefone) await enviarWhatsApp(a.telefone, msg);
    })
  );
}

export async function notificarCoordenadoresPendente(params: {
  coordenadores: Array<{ email: string; telefone?: string | null }>;
  nomeIgreja: string;
  dataHora: Date;
}) {
  const data = params.dataHora.toLocaleDateString("pt-BR");
  const msg = `⚠️ Substituição pendente de aprovação: ${params.nomeIgreja} em ${data}. Acesse o painel para aprovar.`;
  await Promise.allSettled(
    params.coordenadores.map(async (c) => {
      if (c.telefone) await enviarWhatsApp(c.telefone, msg);
    })
  );
}

export async function notificarTrocaDiretaRecebida(params: {
  telefone?: string | null;
  nome: string;
  nomeSolicitante: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  if (!params.telefone) return;
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = params.dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const msg = `${params.nomeSolicitante} pediu troca com você na ${params.nomeIgreja} em ${data} às ${hora}. Acesse o app para aceitar ou recusar.`;
  await enviarWhatsApp(params.telefone, msg);
}

export async function notificarSubstituicaoResolvida(params: {
  email: string;
  nome: string;
  aprovada: boolean;
  nomeIgreja: string;
  dataHora: Date;
}) {
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const acao = params.aprovada ? "aprovada" : "recusada";
  await sendEmail({
    to: params.email,
    subject: `Substituição ${acao} — ${params.nomeIgreja}`,
    text: `Olá ${params.nome}! Sua substituição na ${params.nomeIgreja} em ${data} foi ${acao}. Acesse o app para mais detalhes.`,
  });
}

export async function notificarTrocaDiretaTimeout(params: {
  telefone?: string | null;
  nome: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  if (!params.telefone) return;
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const msg = `Olá ${params.nome}! Sua troca direta para ${params.nomeIgreja} em ${data} expirou (sem resposta em 12h) e foi cancelada. Tente pelo pool aberto.`;
  await enviarWhatsApp(params.telefone, msg);
}

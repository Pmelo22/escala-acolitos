import crypto from "crypto";

export function gerarToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function gerarExpiracao(): Date {
  const expiracao = new Date();
  expiracao.setHours(expiracao.getHours() + 48);
  return expiracao;
}

type ConviteMinimo = {
  expira_em: Date | string;
  usado: boolean;
  usuario_id: string;
  token: string;
};

export type ResultadoValidacao = "VALIDO" | "EXPIRADO" | "JA_USADO";

export function validarToken(convite: ConviteMinimo): ResultadoValidacao {
  if (convite.usado) return "JA_USADO";
  if (new Date(convite.expira_em) < new Date()) return "EXPIRADO";
  return "VALIDO";
}

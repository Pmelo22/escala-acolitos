export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.APP_URL ??
  "https://angeledei.vercel.app";

export function getCadastroUrl(token: string) {
  return `${APP_URL.replace(/\/$/, "")}/cadastro?token=${token}`;
}

export function getResetSenhaUrl(token: string) {
  return `${APP_URL.replace(/\/$/, "")}/recuperar-senha?token=${token}`;
}
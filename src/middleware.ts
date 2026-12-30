import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { canAccessPath, getRedirectByPerfil } from "@/lib/auth-utils";

// Nomes possíveis do cookie de sessão do Auth.js (dev e produção HTTPS)
const SESSION_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
];

function limparSessao(res: NextResponse) {
  for (const nome of SESSION_COOKIES) res.cookies.delete(nome);
  return res;
}

export default auth((req) => {
  const { nextUrl, auth: session } = req as any;

  // Sessão só é válida se existir E tiver um id de usuário utilizável.
  // Token legado/corrompido (id vazio) é tratado como NÃO logado.
  const temSessao = !!session;
  const sessaoValida = temSessao && !!session.user?.id;

  const isAuthPage = nextUrl.pathname.startsWith("/login") ||
    nextUrl.pathname.startsWith("/cadastro") ||
    nextUrl.pathname.startsWith("/recuperar-senha");

  // Páginas públicas de autenticação
  if (isAuthPage) {
    if (sessaoValida) {
      const perfil = session.user?.perfil ?? "ACOLITO";
      return NextResponse.redirect(new URL(getRedirectByPerfil(perfil), nextUrl));
    }
    // Se há um token presente mas inválido, limpa o cookie ao chegar no login
    if (temSessao && !sessaoValida) {
      return limparSessao(NextResponse.next());
    }
    return NextResponse.next();
  }

  // Rotas protegidas — sem sessão válida vai para o login
  if (!sessaoValida) {
    const res = NextResponse.redirect(new URL("/login", nextUrl));
    // Token corrompido: limpa o cookie para forçar um login limpo
    if (temSessao) limparSessao(res);
    return res;
  }

  const perfil = session.user?.perfil ?? "ACOLITO";
  if (!canAccessPath(nextUrl.pathname, perfil)) {
    return NextResponse.redirect(new URL(getRedirectByPerfil(perfil), nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|manifest.json|icons).*)",
  ],
};

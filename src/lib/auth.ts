import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";

// Dynamic import to avoid loading 'pg' in middleware/edge runtime
async function getUsuarioByEmail(email: string) {
  const { findUsuarioByEmail } = await import("@/lib/db-server");
  return findUsuarioByEmail(email);
}

// TODO: Update this file to use SQL queries instead of Prisma
// Use query() function from @/lib/db for database calls

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,   // expira em 30 dias de inatividade
    updateAge: 24 * 60 * 60,     // renova o token a cada 24h de uso (sessão deslizante)
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        senha: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.senha) return null;

        const usuario = await getUsuarioByEmail(credentials.email as string);

        if (!usuario || !usuario.ativo || !usuario.senha_hash) return null;

        const senhaValida = await bcrypt.compare(
          credentials.senha as string,
          usuario.senha_hash
        );

        if (!senhaValida) return null;

        return {
          id: usuario.id,
          name: usuario.nome,
          email: usuario.email,
          perfil: usuario.perfil,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        // user.id pode ser undefined em alguns fluxos — usa sub como fallback
        token.id = user.id || token.sub || "";
        token.perfil = (user as any).perfil;
      }
      // Re-hidrata id a partir de sub se o id ficou vazio (sessão legada)
      if (!token.id && token.sub) {
        token.id = token.sub;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = (token.id as string) || "";
      (session.user as any).perfil = token.perfil;
      return session;
    },
  },
});

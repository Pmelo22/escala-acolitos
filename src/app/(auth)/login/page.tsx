"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthBrand } from "@/components/auth/AuthBrand";

type Tela = "login" | "esqueci" | "link-enviado";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const senhaAlterada = searchParams.get("senha-alterada") === "ok";

  // Login
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [lembrar, setLembrar] = useState(false);
  const [showSenha, setShowSenha] = useState(false);
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  // Esqueci minha senha
  const [tela, setTela] = useState<Tela>("login");
  const [emailReset, setEmailReset] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroReset, setErroReset] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setLoading(true);

    const result = await signIn("credentials", {
      email,
      senha,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setErro("E-mail ou senha incorretos.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  async function handleEnviarReset(e: React.FormEvent) {
    e.preventDefault();
    setErroReset("");
    setEnviando(true);
    try {
      await fetch("/api/reset-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailReset }),
      });
      // Sempre mostra sucesso (não revela se o e-mail existe)
      setTela("link-enviado");
    } catch {
      setErroReset("Erro de conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  /* ── Tela: link enviado ──────────────────────────────────────── */
  if (tela === "link-enviado") {
    return (
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
        <AuthBrand />
        <div className="px-8 pb-8 text-center space-y-4">
          <div
            className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center"
            style={{ backgroundColor: "#8B263510" }}
          >
            <span
              className="material-symbols-outlined text-3xl"
              style={{ color: "#8B2635", fontVariationSettings: "'FILL' 1" }}
            >
              mark_email_read
            </span>
          </div>
          <div>
            <h2
              className="text-xl font-bold text-[#1a0a0e]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Verifique seu e-mail
            </h2>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              Se houver uma conta com o e-mail{" "}
              <span className="font-semibold text-slate-700">{emailReset}</span>,
              você receberá um link para redefinir a senha em breve.
            </p>
            <p className="text-xs text-slate-400 mt-2">O link expira em 1 hora.</p>
          </div>
          <button
            onClick={() => { setTela("login"); setEmailReset(""); }}
            className="w-full py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all"
          >
            Voltar ao login
          </button>
        </div>
      </div>
    );
  }

  /* ── Tela: esqueci minha senha ───────────────────────────────── */
  if (tela === "esqueci") {
    return (
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
        <AuthBrand />
        <form onSubmit={handleEnviarReset} className="px-8 pb-8 space-y-4">
          <div className="text-center pb-2">
            <h1
              className="text-2xl font-bold text-[#1a0a0e] tracking-tight"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Esqueci minha senha
            </h1>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Digite seu e-mail e enviaremos um link para criar uma nova senha.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">E-mail</label>
            <div className="flex items-center gap-2 border border-slate-200 rounded-xl bg-slate-50 px-3 focus-within:border-[#8B2635] focus-within:ring-2 focus-within:ring-[#8B2635]/10 transition-all">
              <span className="material-symbols-outlined text-slate-400 text-[20px] flex-shrink-0">mail</span>
              <input
                type="email"
                value={emailReset}
                onChange={(e) => setEmailReset(e.target.value)}
                required
                autoFocus
                placeholder="exemplo@igreja.org"
                className="flex-1 py-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none border-none focus:ring-0"
              />
            </div>
          </div>

          {erroReset && (
            <p className="text-sm text-red-600 text-center">{erroReset}</p>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="w-full bg-[#8B2635] hover:bg-[#7a2030] disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
            style={{ borderBottom: "3px solid #C9973A" }}
          >
            {enviando ? (
              <>
                <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                Enviando...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-base">send</span>
                Enviar link de recuperação
              </>
            )}
          </button>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => { setTela("login"); setErroReset(""); }}
              className="text-sm text-slate-400 hover:text-slate-600 transition-colors"
            >
              Voltar ao login
            </button>
          </div>
        </form>
      </div>
    );
  }

  /* ── Tela: login (padrão) ────────────────────────────────────── */
  return (
    <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
      <AuthBrand />

      <form onSubmit={handleSubmit} className="px-8 pb-8 space-y-4">
        {/* Feedback: senha alterada com sucesso */}
        {senhaAlterada && (
          <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl px-3 py-2.5">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            Senha redefinida! Faça login com a nova senha.
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">E-mail</label>
          <div className="flex items-center gap-2 border border-slate-200 rounded-xl bg-slate-50 px-3 focus-within:border-[#8B2635] focus-within:ring-2 focus-within:ring-[#8B2635]/10 transition-all">
            <span className="material-symbols-outlined text-slate-400 text-[20px] flex-shrink-0">mail</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="exemplo@igreja.org"
              className="flex-1 py-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none border-none focus:ring-0"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Senha</label>
          <div className="flex items-center gap-2 border border-slate-200 rounded-xl bg-slate-50 px-3 focus-within:border-[#8B2635] focus-within:ring-2 focus-within:ring-[#8B2635]/10 transition-all">
            <span className="material-symbols-outlined text-slate-400 text-[20px] flex-shrink-0">lock</span>
            <input
              type={showSenha ? "text" : "password"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              placeholder="Sua senha secreta"
              className="flex-1 py-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none border-none focus:ring-0"
            />
            <button
              type="button"
              onClick={() => setShowSenha(!showSenha)}
              className="text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">
                {showSenha ? "visibility_off" : "visibility"}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lembrar}
              onChange={(e) => setLembrar(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#8B2635] focus:ring-[#8B2635]/30 cursor-pointer"
            />
            <span className="text-sm text-slate-600">Lembrar neste dispositivo</span>
          </label>
          <button
            type="button"
            onClick={() => { setTela("esqueci"); setErro(""); }}
            className="text-sm text-[#C9973A] font-semibold hover:underline transition-all"
          >
            Esqueci a senha
          </button>
        </div>

        {erro && <p className="text-sm text-red-600 text-center">{erro}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-[#8B2635] hover:bg-[#7a2030] disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
          style={{ borderBottom: "3px solid #C9973A" }}
        >
          {loading ? "Entrando..." : (
            <>
              Entrar
              <span className="material-symbols-outlined text-[18px]">login</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

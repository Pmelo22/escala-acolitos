"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense } from "react";
import { AuthBrand } from "@/components/auth/AuthBrand";

function RecuperarSenhaForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") ?? "";

  const [novaSenha, setNovaSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [showSenha, setShowSenha] = useState(false);
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");

    if (novaSenha !== confirmar) {
      setErro("As senhas não coincidem.");
      return;
    }
    if (novaSenha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/reset-senha", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, novaSenha }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Erro ao redefinir senha.");
        return;
      }
      router.push("/login?senha-alterada=ok");
    } catch {
      setErro("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
        <AuthBrand />
        <div className="px-8 pb-8 text-center space-y-3">
          <span className="material-symbols-outlined text-5xl text-red-300">link_off</span>
          <p className="text-sm text-red-600 font-medium">Link inválido ou ausente.</p>
          <a
            href="/login"
            className="inline-block text-sm font-semibold text-[#8B2635] hover:underline"
          >
            Voltar ao login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
      <AuthBrand />

      <form onSubmit={handleSubmit} className="px-8 pb-8 space-y-4">
        <div className="text-center pb-2">
          <h1
            className="text-2xl font-bold text-[#1a0a0e] tracking-tight"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Nova senha
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Escolha uma nova senha para sua conta
          </p>
        </div>

        {/* Nova senha */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Nova senha</label>
          <div className="flex items-center gap-2 border border-slate-200 rounded-xl bg-slate-50 px-3 focus-within:border-[#8B2635] focus-within:ring-2 focus-within:ring-[#8B2635]/10 transition-all">
            <span className="material-symbols-outlined text-slate-400 text-[20px] flex-shrink-0">lock</span>
            <input
              type={showSenha ? "text" : "password"}
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              required
              minLength={6}
              placeholder="Mínimo 6 caracteres"
              className="flex-1 py-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none border-none focus:ring-0"
            />
            <button
              type="button"
              onClick={() => setShowSenha((v) => !v)}
              className="text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">
                {showSenha ? "visibility_off" : "visibility"}
              </span>
            </button>
          </div>
        </div>

        {/* Confirmar senha */}
        <div className="space-y-1.5">
          <label className="text-sm font-semibold text-slate-700">Confirmar nova senha</label>
          <div
            className="flex items-center gap-2 border rounded-xl bg-slate-50 px-3 transition-all"
            style={{
              borderColor: confirmar && confirmar !== novaSenha ? "#ef4444" : "#e2e8f0",
            }}
          >
            <span className="material-symbols-outlined text-slate-400 text-[20px] flex-shrink-0">lock_reset</span>
            <input
              type={showSenha ? "text" : "password"}
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              required
              placeholder="Repita a nova senha"
              className="flex-1 py-3 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none border-none focus:ring-0"
            />
          </div>
          {confirmar && confirmar !== novaSenha && (
            <p className="text-xs text-red-500">As senhas não coincidem</p>
          )}
        </div>

        {erro && (
          <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>error</span>
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-[#8B2635] hover:bg-[#7a2030] disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
          style={{ borderBottom: "3px solid #C9973A" }}
        >
          {loading ? (
            <>
              <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
              Salvando...
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>lock_reset</span>
              Redefinir senha
            </>
          )}
        </button>

        <div className="text-center pt-1">
          <a href="/login" className="text-sm text-slate-400 hover:text-slate-600 transition-colors">
            Voltar ao login
          </a>
        </div>
      </form>
    </div>
  );
}

export default function RecuperarSenhaPage() {
  return (
    <Suspense>
      <RecuperarSenhaForm />
    </Suspense>
  );
}

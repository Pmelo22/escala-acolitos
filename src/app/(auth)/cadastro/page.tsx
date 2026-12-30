"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Suspense } from "react";
import { AuthBrand } from "@/components/auth/AuthBrand";

function CadastroForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") ?? "";

  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");

    if (senha !== confirmar) {
      setErro("As senhas não coincidem.");
      return;
    }
    if (senha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    const res = await fetch("/api/convites", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, senha }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setErro(data.erro ?? "Erro ao definir senha.");
      return;
    }

    router.push("/login?cadastro=ok");
  }

  if (!token) {
    return (
      <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-[0_8px_40px_rgba(139,38,53,0.10)] overflow-hidden">
        <AuthBrand />
        <div className="px-8 pb-8 text-center">
          <h1
            className="text-3xl font-bold text-[#1a0a0e] tracking-tight"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Criar sua senha
          </h1>
          <p className="text-sm text-red-600 mt-4">
            Link de convite inválido ou ausente.
          </p>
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
            className="text-3xl font-bold text-[#1a0a0e] tracking-tight"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Criar sua senha
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Defina uma senha para acessar o Sistema Angele Dei
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-semibold text-slate-700 mb-1 block">
              Nova senha
            </label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              minLength={6}
              className="w-full px-3 py-3 border border-slate-200 rounded-xl text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] focus:ring-2 focus:ring-[#8B2635]/10 transition-colors"
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700 mb-1 block">
              Confirmar senha
            </label>
            <input
              type="password"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              required
              className="w-full px-3 py-3 border border-slate-200 rounded-xl text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] focus:ring-2 focus:ring-[#8B2635]/10 transition-colors"
            />
          </div>

          {erro && <p className="text-sm text-red-600 text-center">{erro}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#8B2635] hover:bg-[#7a2030] disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
            style={{ borderBottom: "3px solid #C9973A" }}
          >
            {loading ? "Salvando..." : "Criar senha e entrar"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function CadastroPage() {
  return (
    <Suspense>
      <CadastroForm />
    </Suspense>
  );
}

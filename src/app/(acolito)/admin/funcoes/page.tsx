"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Funcao { id: string; nome: string; ativo: boolean }

export default function AdminFuncoesPage() {
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(true);

  async function reload() {
    const r = await fetch("/api/funcoes?incluirInativas=1");
    const d = await r.json();
    if (d.sucesso) setFuncoes(d.funcoes);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload().finally(() => setLoading(false));
  }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault(); setErro("");
    try {
      const r = await fetch("/api/funcoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome }),
      });
      const d = await r.json();
      if (d.sucesso) { setNome(""); await reload(); }
      else setErro(d.erro ?? "Erro ao criar função.");
    } catch { setErro("Erro ao criar função."); }
  }

  async function toggleAtivo(id: string, ativo: boolean) {
    try {
      await fetch("/api/funcoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ativo: !ativo }),
      });
      await reload();
    } catch { setErro("Erro ao atualizar função."); }
  }

  const ativas = funcoes.filter((f) => f.ativo);
  const inativas = funcoes.filter((f) => !f.ativo);

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Funções Litúrgicas
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie as funções dos acólitos nas missas</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${WINE}` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Funções Ativas</p>
            <p className="text-3xl font-bold mt-1" style={{ color: WINE }}>{ativas.length}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid #9CA3AF` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Inativas</p>
            <p className="text-3xl font-bold mt-1 text-gray-400">{inativas.length}</p>
          </div>
        </div>

        {/* Lista */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-gray-800">Todas as Funções</h2>
          </div>
          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : funcoes.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhuma função cadastrada</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {funcoes.map((f) => (
                <div key={f.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: f.ativo ? `${WINE}12` : "#F1F5F9" }}>
                    <span
                      className="material-symbols-outlined text-[18px]"
                      style={{ color: f.ativo ? WINE : "#9CA3AF", fontVariationSettings: "'FILL' 1" }}
                    >
                      stars
                    </span>
                  </div>
                  <p className={`flex-1 text-sm font-semibold ${f.ativo ? "text-gray-900" : "text-gray-400 line-through"}`}>
                    {f.nome}
                  </p>
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: f.ativo ? "#DCFCE7" : "#F1F5F9", color: f.ativo ? "#166534" : "#6B7280" }}
                  >
                    {f.ativo ? "Ativa" : "Inativa"}
                  </span>
                  <button
                    onClick={() => toggleAtivo(f.id, f.ativo)}
                    className="text-xs font-medium transition-colors"
                    style={{ color: f.ativo ? "#991B1B" : "#16A34A" }}
                  >
                    {f.ativo ? "Desativar" : "Ativar"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Criar função */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h2 className="font-semibold text-gray-800 mb-4">Nova Função</h2>
          <form onSubmit={criar} className="flex gap-3">
            <input
              value={nome} onChange={(e) => setNome(e.target.value)} required
              placeholder="Ex: Turíbulo, Naveta, Cruciferário..."
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white font-semibold text-sm flex-shrink-0"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Criar
            </button>
          </form>
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}
        </div>
      </div>
    </AdminGuard>
  );
}

"use client";

import { useEffect, useState } from "react";
import { cacheGet, cacheSet, cacheInvalidate } from "@/lib/cache";
import { useToast } from "@/components/Toast";
import { getApiErrorMessage } from "@/lib/api-error";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const MESES_ABR = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
const DIAS_ABR  = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

interface Vaga {
  id: string;
  escala_origem: {
    missa: { data_hora: string; igreja: { nome: string } };
    usuario: { nome: string } | null;
  };
  usuario_solicitante: { nome: string };
}

interface Troca {
  id: string;
  escala_origem: {
    missa: { data_hora: string; igreja: { nome: string } };
  };
  usuario_solicitante: { nome: string };
}

const CACHE_KEY = "vagas_substituicoes";

function ordenarPorDataHoraAsc<T extends Vaga | Troca>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      new Date(a.escala_origem.missa.data_hora).getTime() -
      new Date(b.escala_origem.missa.data_hora).getTime()
  );
}

function filtrarMissasFuturas<T extends Vaga | Troca>(items: T[]): T[] {
  const agora = Date.now();
  return items.filter((item) => new Date(item.escala_origem.missa.data_hora).getTime() >= agora);
}

function DataBadge({ dataHora }: { dataHora: Date }) {
  return (
    <div className="w-12 rounded-xl overflow-hidden border border-slate-100 shadow-sm flex-shrink-0">
      <div className="text-white text-[10px] font-bold text-center py-0.5" style={{ backgroundColor: WINE }}>
        {DIAS_ABR[dataHora.getDay()]}
      </div>
      <div className="bg-white text-center py-1">
        <p className="text-lg font-bold text-gray-900 leading-none">{dataHora.getDate()}</p>
        <p className="text-[10px] text-gray-400">{MESES_ABR[dataHora.getMonth()]}</p>
      </div>
    </div>
  );
}

export default function VagasPage() {
  const { showToast } = useToast();
  const [vagas,    setVagas]    = useState<Vaga[]>([]);
  const [trocas,   setTrocas]   = useState<Troca[]>([]);
  const [aba,      setAba]      = useState<"pool" | "trocas">("pool");
  const [loading,  setLoading]  = useState(true);
  const [erro,     setErro]     = useState<string | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [assumindo, setAssumindo] = useState<string | null>(null);

  async function reload(force = false) {
    if (!force) {
      const cached = cacheGet<{ vagas: Vaga[]; trocas: Troca[] }>(CACHE_KEY);
      if (cached) { setVagas(cached.vagas); setTrocas(cached.trocas); setLoading(false); return; }
    }
    const [r1, r2] = await Promise.all([
      fetch("/api/substituicoes?tipo=pool").then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
      fetch("/api/substituicoes?tipo=trocas-diretas").then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
    ]);
    const v: Vaga[] = r1.sucesso ? ordenarPorDataHoraAsc<Vaga>(filtrarMissasFuturas<Vaga>(r1.vagas)) : [];
    const t: Troca[] = r2.sucesso ? ordenarPorDataHoraAsc<Troca>(filtrarMissasFuturas<Troca>(r2.trocas)) : [];
    setVagas(v); setTrocas(t);
    cacheSet(CACHE_KEY, { vagas: v, trocas: t });
  }

  useEffect(() => {
    reload()
      .catch(() => setErro("Não foi possível carregar as vagas."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function assumir(substituicaoId: string) {
    setAssumindo(substituicaoId);
    setMensagem("");
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "assumir-pool", substituicaoId }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível aceitar a vaga. Tente novamente."));
      }
      const data = await res.json();
      const mensagemSucesso = data.precisaAprovacao
        ? "Solicitação enviada! Aguardando aprovação do coordenador."
        : "Vaga aceita com sucesso!";
      setMensagem(mensagemSucesso);
      showToast(mensagemSucesso, "success");
      cacheInvalidate(CACHE_KEY);
      await reload(true);
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível aceitar a vaga. Tente novamente.";
      setMensagem("");
      showToast(mensagemErro, "danger");
    } finally {
      setAssumindo(null);
    }
  }

  async function aceitarTroca(substituicaoId: string) {
    setAssumindo(substituicaoId);
    setMensagem("");
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "aceitar-troca", substituicaoId }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível aceitar a troca. Tente novamente."));
      }
      setMensagem("Troca aceita com sucesso!");
      showToast("Troca aceita com sucesso!", "success");
      cacheInvalidate(CACHE_KEY);
      await reload(true);
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível aceitar a troca. Tente novamente.";
      setMensagem("");
      showToast(mensagemErro, "danger");
    } finally {
      setAssumindo(null);
    }
  }

  async function recusarTroca(substituicaoId: string) {
    setAssumindo(substituicaoId);
    setMensagem("");
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "recusar-troca", substituicaoId }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível recusar a troca."));
      }
      showToast("Troca recusada — a vaga foi para o pool aberto.", "success");
      cacheInvalidate(CACHE_KEY);
      await reload(true);
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível recusar a troca.";
      showToast(mensagemErro, "danger");
    } finally {
      setAssumindo(null);
    }
  }

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-2xl mx-auto">

      {/* Cabeçalho */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
          Vagas e Trocas
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">Missas disponíveis para você assumir</p>
      </div>

      {/* Feedback */}
      {mensagem && (
        <div
          className="flex items-center gap-2 rounded-xl px-4 py-3 mb-5 text-sm font-medium"
          style={{ backgroundColor: `${WINE}10`, color: WINE }}
        >
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          {mensagem}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {(["pool", "trocas"] as const).map((t) => {
          const count = t === "pool" ? vagas.length : trocas.length;
          const ativa = aba === t;
          return (
            <button
              key={t}
              onClick={() => setAba(t)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
              style={ativa
                ? { backgroundColor: WINE, color: "#fff" }
                : { backgroundColor: "#f1f5f9", color: "#64748b" }}
            >
              <span className="material-symbols-outlined text-[16px]">
                {t === "pool" ? "person_search" : "swap_horiz"}
              </span>
              {t === "pool" ? "Pool Aberto" : "Trocas Diretas"}
              {count > 0 && (
                <span
                  className="text-[11px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center"
                  style={ativa
                    ? { backgroundColor: "rgba(255,255,255,0.25)", color: "#fff" }
                    : { backgroundColor: WINE, color: "#fff" }}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Conteúdo */}
      {loading ? (
        <div className="flex justify-center py-16">
          <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>
            progress_activity
          </span>
        </div>
      ) : erro ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{erro}</div>
      ) : aba === "pool" ? (
        vagas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
            <span className="material-symbols-outlined text-5xl text-slate-200">event_available</span>
            <p className="text-slate-400 mt-3 text-sm font-medium">Nenhuma vaga disponível no momento</p>
            <p className="text-slate-300 text-xs mt-1">Quando um acólito não puder ir, a vaga aparecerá aqui</p>
          </div>
        ) : (
          <div className="space-y-3">
            {vagas.map((v) => {
              const dt = new Date(v.escala_origem.missa.data_hora);
              const hora = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
              return (
                <div
                  key={v.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex items-center gap-4"
                >
                  <DataBadge dataHora={dt} />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {v.escala_origem.missa.igreja.nome}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{hora}</p>
                    <p className="text-xs mt-1" style={{ color: GOLD }}>
                      Liberada por {v.usuario_solicitante.nome}
                    </p>
                  </div>

                  <button
                    onClick={() => assumir(v.id)}
                    disabled={assumindo === v.id}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white flex-shrink-0 transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: WINE }}
                  >
                    {assumindo === v.id
                      ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                      : <span className="material-symbols-outlined text-[16px]">add_circle</span>
                    }
                    Aceitar
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : (
        trocas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
            <span className="material-symbols-outlined text-5xl text-slate-200">swap_horiz</span>
            <p className="text-slate-400 mt-3 text-sm font-medium">Nenhuma troca direta pendente</p>
            <p className="text-slate-300 text-xs mt-1">Pedidos de troca enviados para você aparecerão aqui</p>
          </div>
        ) : (
          <div className="space-y-3">
            {trocas.map((t) => {
              const dt = new Date(t.escala_origem.missa.data_hora);
              const hora = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
              return (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex items-center gap-4"
                >
                  <DataBadge dataHora={dt} />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {t.escala_origem.missa.igreja.nome}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{hora}</p>
                    <p className="text-xs mt-1" style={{ color: GOLD }}>
                      {t.usuario_solicitante.nome} pediu para você substituir
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <button
                      onClick={() => aceitarTroca(t.id)}
                      disabled={assumindo === t.id}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                      style={{ backgroundColor: "#16A34A" }}
                    >
                      {assumindo === t.id
                        ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                        : <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      }
                      Aceitar
                    </button>
                    <button
                      onClick={() => recusarTroca(t.id)}
                      disabled={assumindo === t.id}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}

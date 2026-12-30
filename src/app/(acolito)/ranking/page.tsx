"use client";

import { useEffect, useState } from "react";
import { cacheGet, cacheSet } from "@/lib/cache";

const WINE   = "#8B2635";
const GOLD   = "#C9973A";
const SILVER = "#8FA3B1";
const BRONZE = "#B87333";

const PERIODOS = [
  { valor: "mes",       label: "Este Mês" },
  { valor: "trimestre", label: "3 Meses"  },
  { valor: "semestre",  label: "6 Meses"  },
  { valor: "ano",       label: "Este Ano" },
  { valor: "tudo",      label: "Tudo"     },
] as const;

type Periodo = typeof PERIODOS[number]["valor"];
type ModoVisualizacao = "missas" | "substituicoes" | "faltas";

interface AcolitoRanking {
  id: string;
  nome: string;
  missas_servidas: number;
  faltas: number;
  substituicoes: number;
  substituicoes_feitas: number;
  pontos: number; // mantido na interface para compatibilidade com API
}

const MEDALHA = [
  { cor: GOLD,   bg: `${GOLD}15`,   icon: "workspace_premium" }, // 1º
  { cor: SILVER, bg: "#EEF2F6",     icon: "emoji_events"      }, // 2º
  { cor: BRONZE, bg: "#FDF3E8",     icon: "emoji_events"      }, // 3º
];

function iniciais(nome: string) {
  return nome.trim().split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();
}

function PodioCard({
  posicao,
  acolito,
  modo,
}: {
  posicao: number;
  acolito: AcolitoRanking;
  modo: ModoVisualizacao;
}) {
  const m        = MEDALHA[posicao - 1];
  const grande   = posicao === 1;
  const servidas = Number(acolito.missas_servidas);
  const subs     = Number(acolito.substituicoes_feitas);
  const faltas   = Number(acolito.faltas);
  const partes   = acolito.nome.split(" ");
  const valorPrincipal = modo === "missas" ? servidas : modo === "substituicoes" ? subs : faltas;
  const labelPrincipal = modo === "missas"
    ? valorPrincipal === 1 ? "missa" : "missas"
    : modo === "substituicoes"
      ? valorPrincipal === 1 ? "substituição" : "substituições"
      : valorPrincipal === 1 ? "falta" : "faltas";

  return (
    <div
      className="rounded-2xl bg-white border p-4 text-center shadow-md"
      style={{ borderColor: `${m.cor}35` }}
    >
      {/* Número da posição */}
      <div
        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] font-black mx-auto mb-2"
        style={{ backgroundColor: m.cor }}
      >
        {posicao}
      </div>

      {/* Ícone */}
      <span
        className="material-symbols-outlined block"
        style={{ fontSize: grande ? "28px" : "22px", color: m.cor, fontVariationSettings: "'FILL' 1" }}
      >
        {m.icon}
      </span>

      {/* Avatar */}
      <div
        className={`rounded-full mx-auto mt-2 flex items-center justify-center text-white font-black ${grande ? "w-14 h-14 text-base" : "w-10 h-10 text-sm"}`}
        style={{ backgroundColor: m.cor }}
      >
        {iniciais(acolito.nome)}
      </div>

      {/* Nome */}
      <p className={`font-bold text-slate-900 mt-2 leading-tight ${grande ? "text-sm" : "text-xs"}`}>
        {partes[0]}
        {partes.length > 1 && (
          <span className="block text-slate-400 font-medium text-[10px]">
            {partes.slice(1).join(" ")}
          </span>
        )}
      </p>

      {/* Missas */}
      <p className="font-black mt-2 leading-none" style={{ color: valorPrincipal > 0 ? m.cor : "#CBD5E1", fontSize: grande ? "2rem" : "1.4rem" }}>
        {valorPrincipal}
      </p>
      <p className="text-[10px] text-slate-400 mt-0.5">
        {labelPrincipal}
      </p>

      {/* Faltas */}
      {Number(acolito.faltas) > 0 && (
        <p className="text-[10px] text-red-400 mt-1.5">
          {Number(acolito.faltas)} falta{Number(acolito.faltas) > 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}

export default function RankingPage() {
  const anoAtual = new Date().getFullYear();
  const [periodo, setPeriodo]         = useState<Periodo>("ano");
  const [modo, setModo]               = useState<ModoVisualizacao>("missas");
  const [ranking, setRanking]         = useState<AcolitoRanking[]>([]);
  const [totalMissas, setTotalMissas] = useState(0);
  const [loading, setLoading]         = useState(true);
  const [erro, setErro]               = useState<string | null>(null);

  async function carregar(p: Periodo, force = false) {
    setLoading(true);
    setErro(null);
    const key = `ranking_${p}`;
    if (!force) {
      const cached = cacheGet<{ ranking: AcolitoRanking[]; total_missas: number }>(key);
      if (cached) {
        setRanking(cached.ranking);
        setTotalMissas(cached.total_missas);
        setLoading(false);
        return;
      }
    }
    try {
      const params = new URLSearchParams({ periodo: p });
      if (p === "ano") params.set("ano", String(anoAtual));
      const r = await fetch(`/api/ranking?${params.toString()}`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      setRanking(d.ranking);
      setTotalMissas(d.total_missas);
      cacheSet(key, { ranking: d.ranking, total_missas: d.total_missas });
    } catch {
      setErro("Não foi possível carregar o ranking.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(periodo); }, [periodo]);

  const rankingOrdenado = [...ranking].sort((a, b) => {
    if (modo === "substituicoes") {
      const diff = Number(b.substituicoes_feitas) - Number(a.substituicoes_feitas);
      if (diff !== 0) return diff;
      return a.nome.localeCompare(b.nome, "pt-BR");
    }
    if (modo === "faltas") {
      // Menos faltas = melhor posição
      const diff = Number(a.faltas) - Number(b.faltas);
      if (diff !== 0) return diff;
      return Number(b.missas_servidas) - Number(a.missas_servidas);
    }
    // "missas" — padrão
    if (Number(b.missas_servidas) !== Number(a.missas_servidas)) {
      return Number(b.missas_servidas) - Number(a.missas_servidas);
    }
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  const top3   = rankingOrdenado.slice(0, 3);
  const demais = rankingOrdenado.slice(3);
  const valorPorAcolito = rankingOrdenado.map((acolito) =>
    modo === "missas" ? Number(acolito.missas_servidas)
    : modo === "substituicoes" ? Number(acolito.substituicoes_feitas)
    : Number(acolito.faltas)
  );
  const acolitosQueServiram = rankingOrdenado.filter((acolito) => Number(acolito.missas_servidas) > 0).length;
  const totalPresencas = rankingOrdenado.reduce((soma, acolito) => soma + Number(acolito.missas_servidas), 0);
  const totalFaltas = rankingOrdenado.reduce((soma, acolito) => soma + Number(acolito.faltas), 0);
  const taxaPresenca = totalPresencas + totalFaltas > 0
    ? (totalPresencas / (totalPresencas + totalFaltas)) * 100
    : 0;

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-2xl mx-auto">

      {/* Cabeçalho */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${GOLD}18` }}>
          <span className="material-symbols-outlined text-[24px]" style={{ color: GOLD, fontVariationSettings: "'FILL' 1" }}>leaderboard</span>
        </div>
        <div>
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>Ranking</h1>
          <p className="text-sm text-slate-500 mt-0.5">Acólitos que mais serviram nas missas</p>
        </div>
      </div>

      {/* Período */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1 -mx-1 px-1">
        {PERIODOS.map((p) => {
          const ativo = periodo === p.valor;
          return (
            <button
              key={p.valor}
              onClick={() => setPeriodo(p.valor)}
              className="px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex-shrink-0"
              style={ativo ? { backgroundColor: WINE, color: "#fff" } : { backgroundColor: "#f1f5f9", color: "#64748b" }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {([
          { valor: "missas",        label: "Missas",        icon: "church"      },
          { valor: "substituicoes", label: "Substituições", icon: "swap_horiz"  },
          { valor: "faltas",        label: "Faltas",        icon: "event_busy"  },
        ] as const).map((opcao) => {
          const ativo = modo === opcao.valor;
          return (
            <button
              key={opcao.valor}
              onClick={() => setModo(opcao.valor)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex-shrink-0"
              style={ativo ? { backgroundColor: GOLD, color: "#fff" } : { backgroundColor: "#f8fafc", color: "#64748b" }}
            >
              <span className="material-symbols-outlined text-[15px]">{opcao.icon}</span>
              {opcao.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
        </div>
      ) : erro ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{erro}</div>
      ) : ranking.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
          <span className="material-symbols-outlined text-5xl text-slate-200">emoji_events</span>
          <p className="text-slate-400 mt-3 text-sm font-medium">Nenhum dado disponível para este período</p>
        </div>
      ) : (
        <>
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 mb-8">
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-3 text-center">
              <p className="text-xl font-black text-slate-900">{totalMissas}</p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Missas no Período</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-3 text-center">
              <p className="text-xl font-black" style={{ color: WINE }}>{acolitosQueServiram}</p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Acólitos que Serviram</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-3 text-center">
              <p className="text-xl font-black" style={{ color: taxaPresenca >= 80 ? GOLD : "#B91C1C" }}>
                {taxaPresenca.toFixed(0)}%
              </p>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">Taxa de Presença</p>
            </div>
          </div>

          {/* Pódio — cards flutuantes, altura escalonada via margin-top */}
          {top3.length > 0 && (
            <div className="mb-8">
              {top3.length === 1 && (
                <div className="max-w-[180px] mx-auto">
                  <PodioCard posicao={1} acolito={top3[0]} modo={modo} />
                </div>
              )}
              {top3.length === 2 && (
                <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto">
                  <PodioCard posicao={1} acolito={top3[0]} modo={modo} />
                  <div className="mt-8"><PodioCard posicao={2} acolito={top3[1]} modo={modo} /></div>
                </div>
              )}
              {top3.length === 3 && (
                <div className="grid grid-cols-3 gap-3">
                  {/* 2º — levemente abaixo do 1º */}
                  <div className="mt-6"><PodioCard posicao={2} acolito={top3[1]} modo={modo} /></div>
                  {/* 1º — no topo */}
                  <PodioCard posicao={1} acolito={top3[0]} modo={modo} />
                  {/* 3º — mais abaixo */}
                  <div className="mt-12"><PodioCard posicao={3} acolito={top3[2]} modo={modo} /></div>
                </div>
              )}
            </div>
          )}

          {/* Lista 4º em diante */}
          {demais.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="divide-y divide-slate-50">
                {demais.map((acolito, idx) => {
                  const pos      = idx + 4;
                  const servidas = Number(acolito.missas_servidas);
                  const subs     = Number(acolito.substituicoes_feitas);
                  const faltas   = Number(acolito.faltas);
                  const valorPrincipal = modo === "missas" ? servidas : modo === "substituicoes" ? subs : faltas;
                  const labelPrincipal = modo === "missas"
                    ? servidas === 1 ? "missa" : "missas"
                    : modo === "substituicoes"
                      ? subs === 1 ? "substituição" : "substituições"
                      : faltas === 1 ? "falta" : "faltas";
                  return (
                    <div key={acolito.id} className="flex items-center gap-4 px-5 py-4">
                      <span className="text-sm font-black text-slate-300 w-5 text-center flex-shrink-0">{pos}</span>
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                        style={{ backgroundColor: WINE }}
                      >
                        {iniciais(acolito.nome)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{acolito.nome}</p>
                        {modo !== "faltas" && faltas > 0 && (
                          <p className="text-[11px] text-red-400">{faltas} falta{faltas > 1 ? "s" : ""}</p>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-base font-black" style={{ color: valorPrincipal > 0 ? WINE : "#CBD5E1" }}>{valorPrincipal}</p>
                        <p className="text-[10px] text-slate-400">{labelPrincipal}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-center text-xs text-slate-300 mt-6">
            Contagem baseada em presenças confirmadas em missas já realizadas
          </p>
        </>
      )}
    </div>
  );
}

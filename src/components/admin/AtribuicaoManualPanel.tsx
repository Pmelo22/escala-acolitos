"use client";

import { useEffect, useState } from "react";
import { formatarNomeAcolito } from "@/lib/format-nome";

interface Acolito {
  id: string;
  nome: string;
  foto_url: string | null;
  escalas_no_periodo: number;
  tem_preferencia: boolean;
  ja_escalado: boolean;
  excedeu_limite: boolean;
}

interface Funcao {
  id: string;
  nome: string;
}

interface Atribuicao {
  usuarioId: string;
  funcaoId: string | null;
}

interface Missa {
  id: string;
  data_hora: string;
  igreja_nome: string;
}

interface Props {
  missa: Missa | null;
  dataInicio: string;
  dataFim: string;
  onFechar: () => void;
  onSalvar: (missaId: string, atribuicoes: Atribuicao[]) => Promise<void>;
}

const WINE = "#8B2635";
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CERIMONARIO_1 = "Cerimoniário 1";
const CERIMONARIO_2 = "Cerimoniário 2";

export default function AtribuicaoManualPanel({ missa, dataInicio, dataFim, onFechar, onSalvar }: Props) {
  const [acolitos, setAcolitos] = useState<Acolito[]>([]);
  const [atribuicoes, setAtribuicoes] = useState<Atribuicao[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);

  // Fetch available roles once
  useEffect(() => {
    fetch("/api/funcoes")
      .then((r) => r.json())
      .then((d) => { if (d.sucesso) setFuncoes(d.funcoes); });
  }, []);

  // Fetch acolitos + existing assignments when missa changes
  useEffect(() => {
    if (!missa) return;
    setLoading(true);
    setAtribuicoes([]);

    Promise.all([
      fetch(`/api/escalas/acolitos?missaId=${missa.id}&dataInicio=${dataInicio}&dataFim=${dataFim}`).then((r) => r.json()),
      fetch(`/api/escalas?missaId=${missa.id}`).then((r) => r.json()),
    ])
      .then(([acData, escData]) => {
        if (!acData.sucesso) return;
        setAcolitos(acData.acolitos);

        // Build a map of usuario_id → funcao_id from current escalas
        const funcaoMap = new Map<string, string | null>();
        for (const e of escData.escalas ?? []) {
          funcaoMap.set(e.usuario_id as string, (e.funcao_id as string | null) ?? null);
        }

        // Pre-select already-escalated acolytes with their existing function
        const initial: Atribuicao[] = acData.acolitos
          .filter((a: Acolito) => a.ja_escalado)
          .map((a: Acolito) => ({
            usuarioId: a.id,
            funcaoId: funcaoMap.get(a.id) ?? null,
          }));

        setAtribuicoes(initial);
      })
      .finally(() => setLoading(false));
  }, [missa, dataInicio, dataFim]);

  if (!missa) return null;

  const dt = new Date(missa.data_hora);
  const diaSemana = DIAS_SEMANA[dt.getDay()];
  const dataFormatada = `${diaSemana}, ${dt.toLocaleDateString("pt-BR")}`;
  const hora = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  function findFuncaoId(nome: string): string | null {
    return funcoes.find((f) => f.nome === nome)?.id ?? null;
  }

  function toggle(id: string) {
    // Capture funcao IDs outside the updater to avoid stale closure issues
    const c1 = findFuncaoId(CERIMONARIO_1);
    const c2 = findFuncaoId(CERIMONARIO_2);

    setAtribuicoes((prev) => {
      if (prev.some((a) => a.usuarioId === id)) {
        return prev.filter((a) => a.usuarioId !== id);
      }
      const idx = prev.length; // 0-based insertion index
      const funcaoId = idx === 0 ? c1 : idx === 1 ? c2 : null;
      return [...prev, { usuarioId: id, funcaoId }];
    });
  }

  function setFuncaoAtrib(usuarioId: string, funcaoId: string | null) {
    setAtribuicoes((prev) =>
      prev.map((a) => (a.usuarioId === usuarioId ? { ...a, funcaoId } : a))
    );
  }

  async function handleSalvar() {
    setSalvando(true);
    try {
      await onSalvar(missa!.id, atribuicoes);
      onFechar();
    } finally {
      setSalvando(false);
    }
  }

  function badgeCarga(a: Acolito) {
    if (a.excedeu_limite) {
      return (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
          META AUTOMÁTICA ATINGIDA
        </span>
      );
    }
    const bgMap: Record<number, string> = {
      0: "bg-gray-100 text-gray-500",
      1: "bg-blue-50 text-blue-700",
      2: "bg-amber-50 text-amber-700",
    };
    const cls = bgMap[a.escalas_no_periodo] ?? "bg-amber-50 text-amber-700";
    return (
      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}`}>
        {a.escalas_no_periodo} {a.escalas_no_periodo === 1 ? "ESCALA" : "ESCALAS"}
        {a.escalas_no_periodo >= 2 && " (LIMITE)"}
      </span>
    );
  }

  // Badge derivado da FUNÇÃO selecionada (não da posição na lista)
  function funcaoBadge(funcaoId: string | null) {
    if (!funcaoId) return { label: "—", style: "bg-gray-100 text-gray-400" };
    const funcao = funcoes.find((f) => f.id === funcaoId);
    if (!funcao) return { label: "—", style: "bg-gray-100 text-gray-400" };

    const nome = funcao.nome
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim()
      .toLowerCase();

    if (nome.includes("cerimoniario 1")) return { label: "C1", style: "bg-amber-100 text-amber-800" };
    if (nome.includes("cerimoniario 2")) return { label: "C2", style: "bg-blue-100 text-blue-800" };

    // Demais funções: sigla com as 3 primeiras letras do nome
    const sigla = funcao.nome.replace(/[0-9°º\s]/g, "").slice(0, 3).toUpperCase();
    return { label: sigla || "FN", style: "bg-slate-100 text-slate-600" };
  }

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/30 z-40" onClick={onFechar} />

      {/* Painel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-1 rounded-full bg-amber-50 text-amber-700 mb-2 inline-block">
              Atribuição Manual
            </span>
            <h2 className="text-base sm:text-2xl font-bold text-gray-900">
              {dataFormatada} — {hora}
            </h2>
            <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
              <span className="material-symbols-outlined text-[14px]">location_on</span>
              {missa.igreja_nome}
            </p>
          </div>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-slate-100 flex-shrink-0 ml-4">
            <span className="material-symbols-outlined text-gray-400">close</span>
          </button>
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <p className="text-[11px] uppercase tracking-widest font-bold text-gray-400 mb-3 px-2">
            Acólitos disponíveis
          </p>

          {loading ? (
            <div className="flex justify-center py-16">
              <span
                className="material-symbols-outlined text-3xl animate-spin"
                style={{ color: WINE }}
              >
                progress_activity
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {acolitos.map((a) => {
                const atrib = atribuicoes.find((x) => x.usuarioId === a.id);
                const selecionado = !!atrib;
                const badge = selecionado ? funcaoBadge(atrib!.funcaoId) : null;

                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border transition-all ${
                      selecionado
                        ? "border-[#8B2635] bg-[#8B263508]"
                        : "border-gray-100 bg-gray-50 hover:border-gray-200"
                    }`}
                  >
                    {/* Acolito row — click to toggle */}
                    <button
                      onClick={() => toggle(a.id)}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left"
                    >
                      {/* Checkbox / position badge */}
                      <div
                        className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 ${
                          selecionado
                            ? "border-[#8B2635] bg-[#8B2635]"
                            : "border-gray-300 bg-white"
                        }`}
                      >
                        {selecionado && (
                          <span className="material-symbols-outlined text-white text-[14px]">
                            check
                          </span>
                        )}
                      </div>

                      {/* Avatar */}
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-white text-sm font-bold overflow-hidden"
                        style={{ backgroundColor: WINE }}
                      >
                        {a.foto_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={a.foto_url}
                            alt={a.nome}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          a.nome
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-sm font-semibold text-gray-900 truncate">{formatarNomeAcolito(a.nome)}</p>
                          {a.tem_preferencia && (
                            <span
                              className="material-symbols-outlined text-[14px] text-emerald-600 flex-shrink-0"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            >
                              star
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5">{badgeCarga(a)}</div>
                      </div>
                    </button>

                    {/* Function selector — only when selected */}
                    {selecionado && atrib && badge && (
                      <div className="px-4 pb-3 flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                        <select
                          value={atrib.funcaoId ?? ""}
                          onChange={(e) => setFuncaoAtrib(a.id, e.target.value || null)}
                          className="flex-1 text-xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-gray-700 outline-none focus:border-[#8B2635] cursor-pointer"
                        >
                          <option value="">Nenhuma função</option>
                          {funcoes.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-4 border-t border-slate-100 space-y-2">
          <button
            onClick={handleSalvar}
            disabled={salvando}
            className="w-full py-4 rounded-xl text-white text-sm font-bold disabled:opacity-60"
            style={{ backgroundColor: WINE }}
          >
            {salvando ? "Salvando..." : "Salvar Escala"}
          </button>
          <button
            onClick={onFechar}
            className="w-full py-2 text-sm text-gray-400 hover:text-gray-600"
          >
            Cancelar
          </button>
        </div>
      </div>
    </>
  );
}

"use client";

import { useState } from "react";
import { useToast } from "@/components/Toast";
import { exportMissaImage } from "@/lib/export-missa-image";
import { formatarNomeAcolito } from "@/lib/format-nome";

interface Escala {
  id: string;
  usuario_id: string | null;
  usuario_nome: string | null;
  status: string;
}

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  vagas_minimas: number;
  escala_incompleta: boolean;
  igreja_nome: string;
  igreja_id: string;
  frei_nome: string | null;
  frei_id: string | null;
  escalas: Escala[];
  is_template?: boolean;
  template_id?: string;
}

interface Igreja { id: string; nome: string }
interface Frei   { id: string; nome: string }
interface AcolitoOption { id: string; nome: string }

interface Props {
  missa: Missa;
  igrejas: Igreja[];
  freis:   Frei[];
  acolitos: AcolitoOption[];
  podeEditar: boolean;
  onFechar: () => void;
  onAtualizarEscalaStatus: (escalaId: string, novoStatus: string) => Promise<void>;
  onCorrigirEscalaHistorica: (escalaId: string, usuarioId: string) => Promise<void>;
  onSalvarEdicao: (id: string, data: {
    dataHora?: string; freiId?: string | null;
    vagasMinimas?: number; descricao?: string | null; igrejaId?: string;
  }) => Promise<void>;
  onExcluir: (id: string) => Promise<void>;
  onConfirmarTemplate: (missa: Missa) => Promise<void>;
}

const WINE  = "#8B2635";
const DIAS  = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

const STATUS_ESCALA: Record<string, { bg: string; text: string; label: string }> = {
  CONFIRMADO:            { bg: "#E0E7FF", text: "#4338CA", label: "Escalado" },
  PRESENTE:              { bg: "#DCFCE7", text: "#166534", label: "Serviu" },
  PEDINDO_SUBSTITUICAO:  { bg: "#FEF3C7", text: "#92400E", label: "Subst. pedida" },
  SUBSTITUIDO:           { bg: "#F1F5F9", text: "#475569", label: "Substituído" },
  FALTOU:                { bg: "#FEE2E2", text: "#991B1B", label: "Faltou" },
};

export default function MissaDetalheModal({
  missa, igrejas, freis, acolitos, podeEditar, onFechar,
  onAtualizarEscalaStatus,
  onCorrigirEscalaHistorica,
  onSalvarEdicao, onExcluir, onConfirmarTemplate,
}: Props) {
  const [modo, setModo] = useState<"ver"|"editar"|"excluir">("ver");
  const [salvando, setSalvando] = useState(false);
  const [atualizandoEscalaId, setAtualizandoEscalaId] = useState<string | null>(null);
  const [editandoEscalaId, setEditandoEscalaId] = useState<string | null>(null);
  const [novoAcolitoId, setNovoAcolitoId] = useState("");
  const [erro, setErro] = useState("");
  const { showToast } = useToast();

  // data_hora é armazenada como hora local sem timezone — usar diretamente
  const rawDt = (missa.data_hora as string).replace(" ", "T").slice(0, 16);
  const dt = new Date(rawDt);
  const isoLocal = rawDt;

  const [editDataHora,  setEditDataHora]  = useState(isoLocal);
  const [editFreiId,    setEditFreiId]    = useState(missa.frei_id ?? "");
  const [editVagas,     setEditVagas]     = useState(missa.vagas_minimas);
  const [editDescricao, setEditDescricao] = useState(missa.descricao ?? "");
  const [editIgrejaId,  setEditIgrejaId]  = useState(missa.igreja_id);
  const [nomeCelebracao, setNomeCelebracao] = useState("Celebração");
  const missaJaAconteceu = dt.getTime() <= Date.now();

  const temSubstPendente = missa.escalas.some(e => e.status === "PEDINDO_SUBSTITUICAO");
  const escalasConfirmadas = missa.escalas.filter((e) => e.status === "CONFIRMADO");
  const nEscalados = missa.escalas.length;
  const urgente = !missa.is_template && nEscalados < missa.vagas_minimas &&
    (new Date(missa.data_hora).getTime() - Date.now()) < 3 * 86400000;

  async function exportarImagem() {
    if (missa.is_template || escalasConfirmadas.length === 0) {
      showToast("Não há acólitos confirmados para exportar esta celebração.", "warning");
      return;
    }

    try {
      await exportMissaImage({
        igrejaNome: missa.igreja_nome,
        dataHora: dt,
        tituloCelebracao: nomeCelebracao.trim() || "Celebração",
        celebrante: missa.frei_nome,
        tipo: missa.tipo,
        descricao: missa.descricao,
        vagasMinimas: missa.vagas_minimas,
        acolitos: escalasConfirmadas.map((e) => ({ nome: e.usuario_nome ?? "—" })),
      });
      showToast("Imagem da escala gerada com sucesso.", "success");
    } catch (e) {
      const message = e instanceof Error && e.name === "AbortError"
        ? null
        : e instanceof Error
          ? e.message
          : "Não foi possível exportar a imagem.";
      if (message) {
        showToast(message, "danger");
      }
    }
  }

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      await onSalvarEdicao(missa.id, {
        dataHora:     editDataHora,
        freiId:       editFreiId || null,
        vagasMinimas: editVagas,
        descricao:    editDescricao || null,
        igrejaId:     editIgrejaId,
      });
      setModo("ver");
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    setSalvando(true); setErro("");
    try {
      await onExcluir(missa.id);
      onFechar();
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao excluir.");
      setSalvando(false);
    }
  }

  async function atualizarStatusHistorico(escalaId: string, novoStatus: "FALTOU" | "CONFIRMADO" | "PRESENTE") {
    setAtualizandoEscalaId(escalaId);
    try {
      await onAtualizarEscalaStatus(escalaId, novoStatus);
      const mensagemSucesso =
        novoStatus === "FALTOU"
          ? "Falta registrada com sucesso."
          : novoStatus === "PRESENTE"
            ? "Serviço restaurado com sucesso."
            : "Status da escala restaurado com sucesso.";
      showToast(mensagemSucesso, "success");
    } catch (e: any) {
      showToast(e?.message ?? "Não foi possível atualizar o status da escala.", "danger");
    } finally {
      setAtualizandoEscalaId(null);
    }
  }

  async function salvarCorrecaoHistorica(escalaId: string) {
    if (!novoAcolitoId) {
      showToast("Selecione o acólito que realmente serviu nesta celebração.", "warning");
      return;
    }

    setAtualizandoEscalaId(escalaId);
    try {
      await onCorrigirEscalaHistorica(escalaId, novoAcolitoId);
      const nome = acolitos.find((acolito) => acolito.id === novoAcolitoId)?.nome ?? "Acólito";
      showToast(`${nome} foi registrado no histórico como quem serviu a celebração.`, "success");
      setEditandoEscalaId(null);
      setNovoAcolitoId("");
    } catch (e: any) {
      showToast(e?.message ?? "Não foi possível corrigir o histórico desta celebração.", "danger");
    } finally {
      setAtualizandoEscalaId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="sticky top-0 bg-white px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between z-10">
          <div>
            {missa.is_template && (
              <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 mb-1 inline-block">
                Template — não confirmado
              </span>
            )}
            {urgente && (
              <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-red-50 text-red-700 mb-1 inline-block ml-1">
                Urgente — menos de 3 dias
              </span>
            )}
            <h2 className="text-lg font-bold text-gray-900">
              {DIAS[dt.getDay()]}, {dt.toLocaleDateString("pt-BR")} — {dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}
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

        <div className="p-5 space-y-5">

          {/* Modo VER */}
          {modo === "ver" && (
            <>
              {/* Template — confirmar / ignorar */}
              {missa.is_template && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-amber-800 mb-1">
                    Celebração recorrente aguardando confirmação
                  </p>
                  <p className="text-xs text-amber-700 mb-3">
                    Esta celebração vem do template semanal. Confirme para criar o registro e escalar acólitos,
                    ou ignore para não realizá-la (ex: Semana Santa).
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onConfirmarTemplate(missa)}
                      className="flex-1 py-2 rounded-lg text-white text-sm font-bold"
                      style={{ backgroundColor: WINE }}
                    >
                      Confirmar Celebração
                    </button>
                    <button
                      onClick={onFechar}
                      className="flex-1 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
                    >
                      Ignorar
                    </button>
                  </div>
                </div>
              )}

              {/* Info geral */}
              <div className="space-y-2 text-sm">
                {[
                  ["Celebrante", missa.frei_nome ?? "Não definido"],
                  ["Tipo",       missa.tipo === "REGULAR" ? "Regular" : "Especial"],
                  ["Vagas mín.", String(missa.vagas_minimas)],
                  ...(missa.descricao ? [["Descrição", missa.descricao]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-medium text-gray-800">{v}</span>
                  </div>
                ))}
              </div>

              {/* Acólitos */}
              {!missa.is_template && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">
                    Acólitos ({nEscalados}/{missa.vagas_minimas})
                    {temSubstPendente && (
                      <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 normal-case tracking-normal">
                        Substituição pendente
                      </span>
                    )}
                  </p>
                  {missa.escalas.length === 0 ? (
                    <p className="text-sm text-gray-400 italic">Nenhum acólito escalado.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {missa.escalas.map(e => {
                        const s = STATUS_ESCALA[e.status] ?? STATUS_ESCALA.CONFIRMADO;
                        const podeMarcarFalta = missaJaAconteceu && ["CONFIRMADO", "PRESENTE", "SUBSTITUIDO"].includes(e.status);
                        const podeRestaurarFalta = missaJaAconteceu && e.status === "FALTOU";
                        const atualizandoEstaEscala = atualizandoEscalaId === e.id;
                        const editandoEstaEscala = editandoEscalaId === e.id;
                        const acolitosDisponiveis = acolitos.filter((acolito) => acolito.id !== e.usuario_id);
                        return (
                          <div key={e.id} className="py-2 px-3 rounded-lg bg-slate-50 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                              <div className="min-w-0">
                                <span className="text-sm font-medium text-gray-800 block">{e.usuario_nome ? formatarNomeAcolito(e.usuario_nome) : "—"}</span>
                                {missaJaAconteceu && e.status === "CONFIRMADO" && (
                                  <span className="text-[11px] text-slate-400">
                                    Aguardando confirmação do acólito
                                  </span>
                                )}
                                {missaJaAconteceu && e.status === "PRESENTE" && (
                                  <span className="text-[11px] text-emerald-600">
                                    Já contabilizado no ranking e no histórico
                                  </span>
                                )}
                                {missaJaAconteceu && e.status === "FALTOU" && (
                                  <span className="text-[11px] text-red-500">
                                    Marcado como ausência no histórico
                                  </span>
                                )}
                                {missaJaAconteceu && e.status === "SUBSTITUIDO" && (
                                  <span className="text-[11px] text-slate-400">
                                    Substituto — aguardando confirmação de presença
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                      style={{ backgroundColor: s.bg, color: s.text }}>
                                  {s.label}
                                </span>
                                {missaJaAconteceu && (
                                  <button
                                    onClick={() => {
                                      setEditandoEscalaId(editandoEstaEscala ? null : e.id);
                                      setNovoAcolitoId("");
                                    }}
                                    disabled={atualizandoEstaEscala}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    <span className="material-symbols-outlined text-[14px]">
                                      {editandoEstaEscala ? "close" : "swap_horiz"}
                                    </span>
                                    {editandoEstaEscala ? "Cancelar ajuste" : "Corrigir histórico"}
                                  </button>
                                )}
                                {podeMarcarFalta && (
                                  <button
                                    onClick={() => atualizarStatusHistorico(e.id, "FALTOU")}
                                    disabled={atualizandoEstaEscala}
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                                  >
                                    <span className="material-symbols-outlined text-[14px]">
                                      {atualizandoEstaEscala ? "progress_activity" : "person_off"}
                                    </span>
                                    Marcar falta
                                  </button>
                                )}
                                {podeRestaurarFalta && (
                                  <>
                                    <button
                                      onClick={() => atualizarStatusHistorico(e.id, "CONFIRMADO")}
                                      disabled={atualizandoEstaEscala}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">
                                        {atualizandoEstaEscala ? "progress_activity" : "undo"}
                                      </span>
                                      Voltar para escalado
                                    </button>
                                    <button
                                      onClick={() => atualizarStatusHistorico(e.id, "PRESENTE")}
                                      disabled={atualizandoEstaEscala}
                                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">
                                        {atualizandoEstaEscala ? "progress_activity" : "check_circle"}
                                      </span>
                                      Restaurar serviço
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            {editandoEstaEscala && (
                              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
                                <div>
                                  <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                                    Quem realmente serviu
                                  </label>
                                  <select
                                    value={novoAcolitoId}
                                    onChange={(event) => setNovoAcolitoId(event.target.value)}
                                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:border-[#8B2635]"
                                  >
                                    <option value="">Selecione o acólito correto</option>
                                    {acolitosDisponiveis.map((acolito) => (
                                      <option key={acolito.id} value={acolito.id}>
                                        {acolito.nome}
                                      </option>
                                    ))}
                                  </select>
                                  <p className="mt-1 text-[11px] text-slate-400">
                                    Ao salvar, esta escala histórica passa a contar como serviço realizado para o acólito selecionado.
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => {
                                      setEditandoEscalaId(null);
                                      setNovoAcolitoId("");
                                    }}
                                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    onClick={() => salvarCorrecaoHistorica(e.id)}
                                    disabled={atualizandoEstaEscala || !novoAcolitoId}
                                    className="flex-1 rounded-xl px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                                    style={{ backgroundColor: WINE }}
                                  >
                                    {atualizandoEstaEscala ? "Salvando..." : "Salvar no histórico"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Botões edição/exclusão */}
              {podeEditar && !missa.is_template && (
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setModo("editar")}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Editar
                  </button>
                  <button
                    onClick={() => setModo("excluir")}
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-100 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                  </button>
                </div>
              )}

              {!missa.is_template && escalasConfirmadas.length > 0 && (
                <div className="pt-1">
                  <button
                    onClick={exportarImagem}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90"
                    style={{ backgroundColor: WINE }}
                  >
                    <span className="material-symbols-outlined text-[18px]">image</span>
                    Exportar imagem para WhatsApp
                  </button>
                  <p className="text-[11px] text-gray-400 mt-2 text-center">
                    Gera um PNG com a celebração e os acólitos confirmados.
                  </p>

                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
                        Nome da celebração
                      </label>
                      <input
                        type="text"
                        value={nomeCelebracao}
                        onChange={(e) => setNomeCelebracao(e.target.value)}
                        placeholder="Celebração"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#8B2635]"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Se não editar, a imagem usará “Celebração”.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Modo EDITAR */}
          {modo === "editar" && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Data e Horário</label>
                <input type="datetime-local" value={editDataHora} onChange={e => setEditDataHora(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]" />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Igreja</label>
                <select value={editIgrejaId} onChange={e => setEditIgrejaId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]">
                  <option value="">Selecione uma igreja</option>
                  {igrejas.map(ig => (
                    <option key={ig.id} value={ig.id}>{ig.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Celebrante (Frei)</label>
                <select value={editFreiId} onChange={e => setEditFreiId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]">
                  <option value="">Sem celebrante definido</option>
                  {freis.map(f => (
                    <option key={f.id} value={f.id}>{f.nome}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Nome da Celebração</label>
                <input type="text" value={editDescricao} onChange={e => setEditDescricao(e.target.value)} placeholder="Ex: Missa de Corpus Christi"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]" />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Vagas mínimas</label>
                <div className="flex items-center gap-3">
                  <button onClick={() => setEditVagas(v => Math.max(1, v-1))} className="w-9 h-9 rounded-xl border border-slate-200 font-bold text-gray-600 hover:bg-slate-100">−</button>
                  <span className="text-xl font-bold w-8 text-center" style={{ color: WINE }}>{editVagas}</span>
                  <button onClick={() => setEditVagas(v => v+1)} className="w-9 h-9 rounded-xl border border-slate-200 font-bold text-gray-600 hover:bg-slate-100">+</button>
                </div>
              </div>

              {missa.escalas.length > 0 && (
                <div className="flex gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
                  <span className="material-symbols-outlined text-[18px] flex-shrink-0">warning</span>
                  <span>Esta celebração já tem acólitos escalados. Alterar a data pode impactar a disponibilidade deles.</span>
                </div>
              )}

              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}

              <div className="flex gap-2">
                <button onClick={() => setModo("ver")} className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50">Cancelar</button>
                <button onClick={salvar} disabled={salvando} className="flex-1 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-60" style={{ backgroundColor: WINE }}>
                  {salvando ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          )}

          {/* Modo EXCLUIR */}
          {modo === "excluir" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
                <span className="material-symbols-outlined text-red-600 text-[20px] flex-shrink-0">warning</span>
                <div>
                  <p className="text-sm font-semibold text-red-800">Excluir esta celebração?</p>
                  <p className="text-xs text-red-600 mt-1">
                    {missa.escalas.filter(e => e.status === "CONFIRMADO").length > 0
                      ? "Há acólitos confirmados nesta celebração. Remova-os primeiro antes de excluir."
                      : "Esta ação não pode ser desfeita. As escalas pendentes também serão removidas."}
                  </p>
                </div>
              </div>
              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}
              <div className="flex gap-2">
                <button onClick={() => setModo("ver")} className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50">Cancelar</button>
                <button
                  onClick={excluir}
                  disabled={salvando || missa.escalas.filter(e => e.status === "CONFIRMADO").length > 0}
                  className="flex-1 py-3 rounded-xl text-white text-sm font-bold bg-red-600 disabled:opacity-40"
                >
                  {salvando ? "Excluindo..." : "Excluir"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

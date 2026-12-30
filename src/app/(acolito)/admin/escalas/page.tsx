"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";
import { cacheGet, cacheSet, cacheInvalidatePrefix } from "@/lib/cache";
import GerarEscalaModal from "@/components/admin/GerarEscalaModal";
import AtribuicaoManualPanel from "@/components/admin/AtribuicaoManualPanel";
import ExportarEscalaModal from "@/components/admin/ExportarEscalaModal";
import { DateRangePicker } from "@/components/ui/DateRangePicker";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const DIAS_ABR = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES_ABR = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function toISO(d: Date) {
  return d.toISOString().split("T")[0];
}

function primeiroDiaMes() {
  const h = new Date();
  return toISO(new Date(h.getFullYear(), h.getMonth(), 1));
}

function ultimoDiaMes() {
  const h = new Date();
  return toISO(new Date(h.getFullYear(), h.getMonth() + 1, 0));
}

interface EscalaItem {
  id: string;
  status: string;
  usuario_nome: string | null;
  usuario_id: string;
  foto_url?: string | null;
  funcoes: string[];
}

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  escala_incompleta: boolean;
  vagas_minimas: number;
  igreja_nome: string;
  frei_nome: string | null;
  escalas: EscalaItem[];
}

type Filtro = "todos" | "pendente" | "incompleta";

function statusMissa(m: Missa): "completa" | "incompleta" | "pendente" {
  const n = m.escalas?.length ?? 0;
  if (n >= m.vagas_minimas) return "completa";
  if (m.escala_incompleta) return "incompleta";
  return "pendente";
}

const STATUS_BADGE: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  completa:   { bg: "#F0FDF4", text: "#166534", dot: "#22C55E", label: "Completa" },
  pendente:   { bg: "#FFF7ED", text: "#9A3412", dot: "#F97316", label: "Pendente" },
  incompleta: { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Incompleta" },
};

// ─── Tipos de contestação ─────────────────────────────────────────────────────
interface Contestacao {
  id: string;
  status: string;
  mensagem: string | null;
  criado_em: string;
  escala_id: string;
  usuario_nome: string;
  usuario_email: string;
  data_hora: string;
  igreja_nome: string;
  funcao_nome: string | null;
}

// ─── Painel de contestações ───────────────────────────────────────────────────
function PainelContestacoes() {
  const [contestacoes, setContestacoes] = useState<Contestacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);

  async function carregar() {
    setLoading(true);
    try {
      const r = await fetch("/api/contestacoes");
      const d = await r.json();
      if (d.sucesso) setContestacoes(d.contestacoes ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  async function resolver(contestacaoId: string, acao: "aprovar" | "rejeitar") {
    setProcessando(contestacaoId);
    try {
      const r = await fetch("/api/contestacoes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contestacaoId, acao }),
      });
      if (r.ok) await carregar();
    } finally {
      setProcessando(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
      </div>
    );
  }

  if (contestacoes.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-14 text-center">
        <span className="material-symbols-outlined text-5xl text-slate-200" style={{ fontVariationSettings: "'FILL' 1" }}>
          task_alt
        </span>
        <p className="text-slate-400 mt-3 text-sm font-medium">Nenhuma contestação pendente</p>
        <p className="text-slate-300 text-xs mt-1">Quando um acólito contestar sua participação, aparecerá aqui</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {contestacoes.map(c => {
        const dt = new Date(c.data_hora);
        const emProcesso = processando === c.id;
        return (
          <div key={c.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            {/* Cabeçalho do card */}
            <div className="px-5 py-4 border-b border-slate-50 flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="font-bold text-slate-900">{c.usuario_nome}</p>
                <p className="text-xs text-slate-400 mt-0.5">{c.usuario_email}</p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                Pendente
              </span>
            </div>

            {/* Detalhes da missa */}
            <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-slate-50">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Celebração</p>
                <p className="text-sm font-semibold text-slate-800">{c.igreja_nome}</p>
                <p className="text-xs text-slate-500">
                  {dt.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })} · {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Função informada</p>
                <p className="text-sm text-slate-700">{c.funcao_nome ?? "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Data da contestação</p>
                <p className="text-xs text-slate-500">
                  {new Date(c.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}
                </p>
              </div>
            </div>

            {/* Observação do acólito */}
            {c.mensagem && (
              <div className="px-5 py-3 border-b border-slate-50 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Observação do acólito</p>
                <p className="text-sm text-slate-700 italic">&ldquo;{c.mensagem}&rdquo;</p>
              </div>
            )}

            {/* Ações */}
            <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="text-xs text-slate-400 sm:flex-1">
                Ao aprovar, a escala será marcada como <strong>Serviu</strong> e os pontos serão computados.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => resolver(c.id, "rejeitar")}
                  disabled={emProcesso}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition-all"
                >
                  {emProcesso ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    : <span className="material-symbols-outlined text-[16px]">close</span>}
                  Rejeitar
                </button>
                <button
                  onClick={() => resolver(c.id, "aprovar")}
                  disabled={emProcesso}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition-all"
                  style={{ backgroundColor: "#16A34A" }}
                >
                  {emProcesso ? <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    : <span className="material-symbols-outlined text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
                  Aprovar
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function AdminEscalasPage() {
  const [aba, setAba] = useState<"escalas" | "contestacoes">("escalas");
  const [qtdContestacoes, setQtdContestacoes] = useState(0);
  const [dataInicio, setDataInicio] = useState(primeiroDiaMes());
  const [dataFim, setDataFim] = useState(ultimoDiaMes());
  const [dataInicioInput, setDataInicioInput] = useState(primeiroDiaMes());
  const [dataFimInput, setDataFimInput] = useState(ultimoDiaMes());
  const [pickerAberto, setPickerAberto] = useState(false);
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [modalGerarAberto, setModalGerarAberto] = useState(false);
  const [modalExportarAberto, setModalExportarAberto] = useState(false);
  const [confirmarDesfazer, setConfirmarDesfazer] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [missaSelecionada, setMissaSelecionada] = useState<Missa | null>(null);
  const agora = new Date();

  // Busca contador de contestações pendentes para o badge
  useEffect(() => {
    fetch("/api/contestacoes")
      .then(r => r.json())
      .then(d => { if (d.sucesso) setQtdContestacoes(d.contestacoes?.length ?? 0); })
      .catch(() => {});
  }, []);

  const carregar = useCallback(async (force = false) => {
    const key = `admin_escalas_${dataInicio}_${dataFim}`;
    if (!force) {
      const cached = cacheGet<Missa[]>(key);
      if (cached) { setMissas(cached); return; }
    }
    setLoading(true);
    try {
      const r = await fetch(`/api/missas?dataInicio=${dataInicio}&dataFim=${dataFim}`);
      const d = await r.json();
      if (d.sucesso) { setMissas(d.missas); cacheSet(key, d.missas); }
    } finally {
      setLoading(false);
    }
  }, [dataInicio, dataFim]);

  useEffect(() => { carregar(); }, [carregar]);

  function aplicarFiltro() {
    setDataInicio(dataInicioInput);
    setDataFim(dataFimInput);
  }

  const missasVisiveis = missas.filter((m) => new Date(m.data_hora).getTime() >= agora.getTime());

  const missasFiltradas = missasVisiveis.filter((m) => {
    if (filtro === "todos") return true;
    if (filtro === "pendente") return statusMissa(m) === "pendente";
    if (filtro === "incompleta") return statusMissa(m) === "incompleta";
    return true;
  });

  const totalEscalados = missasVisiveis.reduce((acc, m) => acc + (m.escalas?.length ?? 0), 0);
  const qtdIncompletas = missasVisiveis.filter((m) => statusMissa(m) === "incompleta").length;
  const escalasExistentes = missasVisiveis.reduce((acc, m) => acc + (m.escalas?.length ?? 0), 0);

  async function confirmarGerar() {
    setGerando(true);
    try {
      const r = await fetch("/api/escalas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "gerar", dataInicio, dataFim }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setModalGerarAberto(false);
        cacheInvalidatePrefix("admin_escalas_");
        await carregar(true);
      }
    } finally {
      setGerando(false);
    }
  }

  async function desfazerEscala() {
    setDesfazendo(true);
    try {
      const r = await fetch(
        `/api/escalas?desfazer=1&dataInicio=${dataInicio}&dataFim=${dataFim}`,
        { method: "DELETE" }
      );
      const d = await r.json();
      if (d.sucesso) {
        setConfirmarDesfazer(false);
        cacheInvalidatePrefix("admin_escalas_");
        await carregar(true);
      }
    } finally {
      setDesfazendo(false);
    }
  }

  async function salvarAtribuicao(
    missaId: string,
    atribuicoes: Array<{ usuarioId: string; funcaoId: string | null }>
  ) {
    // Fetch current escalas to diff against
    const r = await fetch(`/api/escalas?missaId=${missaId}`);
    const d = await r.json();
    const escalasAtuais: EscalaItem[] = d.escalas ?? [];

    // Map usuario_id → escala_id for currently scheduled acolytes
    const escalaIdMap = new Map(escalasAtuais.map((e) => [e.usuario_id, e.id]));
    const idsNovos = new Set(atribuicoes.map((a) => a.usuarioId));

    // Remove acolytes no longer selected
    for (const e of escalasAtuais) {
      if (!idsNovos.has(e.usuario_id)) {
        await fetch(`/api/escalas?id=${e.id}`, { method: "DELETE" });
      }
    }

    // Create new escalas and apply function assignments for all selected
    for (const atrib of atribuicoes) {
      let escalaId = escalaIdMap.get(atrib.usuarioId);

      if (!escalaId) {
        const postR = await fetch("/api/escalas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ missaId, usuarioId: atrib.usuarioId }),
        });
        const postD = await postR.json();
        escalaId = postD.escala?.id as string | undefined;
      }

      if (escalaId) {
        await fetch("/api/escalas", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            escalaId,
            funcaoIds: atrib.funcaoId ? [atrib.funcaoId] : [],
          }),
        });
      }
    }

    cacheInvalidatePrefix("admin_escalas_");
    await carregar(true);
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between mb-4 gap-4">
          <div>
            <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
              Escalas
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">Gerencie e distribua os acólitos nas missas</p>
          </div>
          <div className="grid grid-cols-3 gap-2 lg:flex lg:flex-shrink-0">
            <button
              onClick={() => setModalExportarAberto(true)}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border"
              style={{ borderColor: `${GOLD}60`, color: GOLD, backgroundColor: `${GOLD}08` }}
            >
              <span className="material-symbols-outlined text-[16px] flex-shrink-0">share</span>
              Exportar
            </button>
            <button
              onClick={() => setConfirmarDesfazer(true)}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-red-200 text-red-600 hover:bg-red-50"
            >
              <span className="material-symbols-outlined text-[16px] flex-shrink-0">undo</span>
              Desfazer
            </button>
            <button
              onClick={() => setModalGerarAberto(true)}
              className="flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold"
              style={{ backgroundColor: WINE }}
            >
              <span className="material-symbols-outlined text-[16px] flex-shrink-0">auto_awesome</span>
              <span className="sm:hidden">Gerar</span>
              <span className="hidden sm:inline">Gerar Escala</span>
            </button>
          </div>
        </div>

        {/* Abas: Escalas | Contestações */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setAba("escalas")}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
            style={aba === "escalas"
              ? { backgroundColor: WINE, color: "#fff" }
              : { backgroundColor: "#f1f5f9", color: "#64748b" }}
          >
            <span className="material-symbols-outlined text-[16px]">event_note</span>
            Escalas
          </button>
          <button
            onClick={() => setAba("contestacoes")}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all relative"
            style={aba === "contestacoes"
              ? { backgroundColor: WINE, color: "#fff" }
              : { backgroundColor: "#f1f5f9", color: "#64748b" }}
          >
            <span className="material-symbols-outlined text-[16px]">flag</span>
            Contestações
            {qtdContestacoes > 0 && (
              <span
                className="text-[11px] font-black px-1.5 py-0.5 rounded-full min-w-[20px] text-center"
                style={aba === "contestacoes"
                  ? { backgroundColor: "rgba(255,255,255,0.25)", color: "#fff" }
                  : { backgroundColor: WINE, color: "#fff" }}
              >
                {qtdContestacoes}
              </span>
            )}
          </button>
        </div>

        {/* ── ABA: Contestações ────────────────────────────────────────── */}
        {aba === "contestacoes" && <PainelContestacoes />}

        {/* ── ABA: Escalas ─────────────────────────────────────────────── */}
        {aba === "escalas" && <>

        {/* Seletor de período + filtros */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 mb-6">
          {/* Botão que abre o calendário range picker */}
          <button
            onClick={() => setPickerAberto(true)}
            className="flex items-center gap-2.5 bg-white rounded-xl border border-slate-200 px-4 py-2.5 hover:border-slate-300 hover:shadow-sm transition-all text-left w-full sm:w-auto"
          >
            <span className="material-symbols-outlined text-[18px]" style={{ color: WINE }}>date_range</span>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Período</p>
              <p className="text-sm font-semibold text-slate-700">
                {dataInicio.split("-").reverse().join("/")} → {dataFim.split("-").reverse().join("/")}
              </p>
            </div>
            <span className="material-symbols-outlined text-[16px] text-slate-400">expand_more</span>
          </button>

          {/* Filtros de status */}
          <div className="flex gap-1 sm:ml-auto">
            {(["todos", "pendente", "incompleta"] as Filtro[]).map((f) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-semibold capitalize transition-all ${
                  filtro === f
                    ? "bg-gray-800 text-white"
                    : "bg-white border border-slate-200 text-gray-500 hover:border-gray-300"
                }`}
              >
                {f === "todos" ? "Todos" : f === "pendente" ? "Pendente" : "Incompleta"}
              </button>
            ))}
          </div>
        </div>

        {/* Cards de resumo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {[
            { label: "Total de Celebrações", value: missas.length, icon: "calendar_month", color: WINE },
            { label: "Acólitos escalados", value: totalEscalados, icon: "groups", color: "#16A34A" },
            { label: "Escalas incompletas", value: qtdIncompletas, icon: "warning", color: qtdIncompletas > 0 ? "#DC2626" : "#9CA3AF" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                style={{ backgroundColor: `${s.color}15` }}
              >
                <span
                  className="material-symbols-outlined text-[20px]"
                  style={{ color: s.color, fontVariationSettings: "'FILL' 1" }}
                >
                  {s.icon}
                </span>
              </div>
              <p className="text-xs text-gray-500 font-medium">{s.label}</p>
              <p className="text-3xl font-bold mt-0.5" style={{ color: s.color }}>
                {s.value < 10 ? String(s.value).padStart(2, "0") : s.value}
              </p>
            </div>
          ))}
        </div>

        {/* Lista de missas */}
        {loading ? (
          <div className="flex justify-center py-16">
            <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>
              progress_activity
            </span>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-50">
              <h2 className="font-bold text-gray-800 text-base">
                Agenda {dataInicio !== dataFim
                  ? `${dataInicio.split("-").reverse().join("/")} – ${dataFim.split("-").reverse().join("/")}`
                  : ""}
              </h2>
            </div>

            {missasFiltradas.length === 0 ? (
              <div className="flex flex-col items-center py-16 text-gray-400 gap-2">
                <span
                  className="material-symbols-outlined text-5xl"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  event_busy
                </span>
                <p className="text-sm">Nenhuma celebração futura no período</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {missasFiltradas.map((m) => {
                  const dt = new Date(m.data_hora);
                  const st = statusMissa(m);
                  const badge = STATUS_BADGE[st];
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMissaSelecionada(m)}
                      className="w-full flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors text-left"
                    >
                      {/* Data badge */}
                      <div className="flex-shrink-0 w-12 rounded-xl overflow-hidden border border-slate-100">
                        <div
                          className="text-white text-[10px] font-bold text-center py-0.5"
                          style={{ backgroundColor: WINE }}
                        >
                          {DIAS_ABR[dt.getDay()]}
                        </div>
                        <div className="text-center py-1">
                          <p className="text-lg font-bold text-gray-900 leading-none">{dt.getDate()}</p>
                          <p className="text-[10px] text-gray-400">{MESES_ABR[dt.getMonth()]}</p>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="material-symbols-outlined text-[14px] text-gray-400">schedule</span>
                          <span className="text-xs text-gray-500">
                            {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="text-gray-200">·</span>
                          <span className="text-sm font-bold text-gray-900 truncate">
                            {m.descricao ?? "Celebração"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-gray-400">
                          <span className="material-symbols-outlined text-[12px]">location_on</span>
                          {m.igreja_nome}
                        </div>
                      </div>

                      {/* Acólitos (avatars) — oculto em mobile */}
                      <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
                        {m.escalas && m.escalas.length > 0 ? (
                          <div className="flex -space-x-2">
                            {m.escalas.slice(0, 3).map((e) => (
                              <div
                                key={e.id}
                                title={e.usuario_nome ?? ""}
                                className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-white text-[10px] font-bold overflow-hidden"
                                style={{ backgroundColor: WINE }}
                              >
                                {e.foto_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={e.foto_url} alt={e.usuario_nome ?? ""} className="w-full h-full object-cover" />
                                ) : (
                                  (e.usuario_nome ?? "?").split(" ").map((n) => n[0]).slice(0, 1).join("")
                                )}
                              </div>
                            ))}
                            {m.escalas.length > 3 && (
                              <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">
                                +{m.escalas.length - 3}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded-lg">
                            + Vaga
                          </span>
                        )}
                      </div>

                      {/* Status badge */}
                      <div className="flex-shrink-0">
                        <span
                          className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full inline-block flex-shrink-0"
                            style={{ backgroundColor: badge.dot }}
                          />
                          {badge.label}
                        </span>
                      </div>

                      <span className="material-symbols-outlined text-gray-200 text-[20px] flex-shrink-0">
                        more_vert
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Fecha bloco da aba escalas */}
        </>}
      </div>

      {/* Modal Exportar */}
      {modalExportarAberto && (
        <ExportarEscalaModal
          dataInicioDefault={dataInicio}
          dataFimDefault={dataFim}
          onFechar={() => setModalExportarAberto(false)}
        />
      )}

      {/* Modal Gerar */}
      {modalGerarAberto && (
        <GerarEscalaModal
          dataInicio={dataInicio}
          dataFim={dataFim}
          escalasExistentes={escalasExistentes}
          gerando={gerando}
          onConfirmar={confirmarGerar}
          onCancelar={() => setModalGerarAberto(false)}
        />
      )}

      {/* Modal Desfazer */}
      {confirmarDesfazer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-7">
            <div className="flex justify-center mb-4">
              <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl text-red-600">undo</span>
              </div>
            </div>
            <h2 className="text-lg font-bold text-center text-gray-900 mb-2">Desfazer escala gerada?</h2>
            <p className="text-sm text-gray-500 text-center mb-6">
              Isso remove somente as escalas <strong>geradas automaticamente</strong> no período selecionado.
              Atribuições manuais são preservadas.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmarDesfazer(false)}
                disabled={desfazendo}
                className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={desfazerEscala}
                disabled={desfazendo}
                className="flex-1 py-3 rounded-xl bg-red-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {desfazendo ? "Desfazendo..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Painel lateral de atribuição manual */}
      {missaSelecionada && (
        <AtribuicaoManualPanel
          missa={missaSelecionada}
          dataInicio={dataInicio}
          dataFim={dataFim}
          onFechar={() => setMissaSelecionada(null)}
          onSalvar={salvarAtribuicao}
        />
      )}

      {/* Date Range Picker modal */}
      {pickerAberto && (
        <DateRangePicker
          dataInicio={dataInicioInput}
          dataFim={dataFimInput}
          onChange={(ini, fim) => { setDataInicioInput(ini); setDataFimInput(fim); }}
          onClose={() => setPickerAberto(false)}
          onConfirm={() => { setDataInicio(dataInicioInput); setDataFim(dataFimInput); }}
        />
      )}
    </AdminGuard>
  );
}

"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";
import { cacheGet, cacheSet, cacheInvalidatePrefix } from "@/lib/cache";
import MiniCalendario from "@/components/admin/missas/MiniCalendario";
import CriarMissaWizard from "@/components/admin/missas/CriarMissaWizard";
import MissaDetalheModal from "@/components/admin/missas/MissaDetalheModal";
import { useToast } from "@/components/Toast";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Escala  { id: string; usuario_id: string | null; usuario_nome: string | null; status: string; }
interface Missa   {
  id: string; data_hora: string; tipo: string; descricao: string | null;
  vagas_minimas: number; escala_incompleta: boolean;
  igreja_nome: string; igreja_id: string; frei_nome: string | null; frei_id: string | null;
  escalas: Escala[]; is_template?: boolean; template_id?: string;
}
interface Igreja  { id: string; nome: string }
interface Frei    { id: string; nome: string; perfil?: string }
interface AcolitoOption { id: string; nome: string; perfil?: string }

function toISO(d: Date) { return d.toISOString().split("T")[0]; }

function statusMissa(m: Missa): "sem-escalas" | "urgente" | "incompleta" | "substituicao" | "completa" | "template" {
  if (m.is_template) return "template";
  const n = m.escalas?.length ?? 0;
  const cheia = n >= m.vagas_minimas;
  const temSubstituicaoPendente = m.escalas.some(e => e.status === "PEDINDO_SUBSTITUICAO");
  const urgente = !cheia &&
    new Date(m.data_hora).getTime() - Date.now() < 3 * 86400000 &&
    new Date(m.data_hora) > new Date();

  if (n === 0) return "sem-escalas";
  // Completa tem prioridade máxima: vagas preenchidas = completa,
  // mesmo que algum acólito esteja pedindo substituição dentro das vagas
  if (cheia) return "completa";
  if (urgente) return "urgente";
  // Incompleta COM substituição em andamento (alguém saindo de vaga já escassa)
  if (temSubstituicaoPendente) return "substituicao";
  // Incompleta sem nenhuma movimentação
  return "incompleta";
}

const STATUS_BADGE = {
  "template":     { bg: "#FFF7ED", text: "#C2410C", dot: "#F97316", label: "Pendente" },
  "sem-escalas":  { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Sem escala" },
  "urgente":      { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Urgente!" },
  "substituicao": { bg: "#FEF3C7", text: "#92400E", dot: "#F59E0B", label: "Substituição" },
  "incompleta":   { bg: "#FFF7ED", text: "#9A3412", dot: "#F97316", label: "Incompleta" },
  "completa":     { bg: "#F0FDF4", text: "#166534", dot: "#22C55E", label: "Completa" },
};

const DIAS_ABR  = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const MESES_ABR = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function filtrarFreis(usuarios: Frei[]) {
  return usuarios.filter(usuario => usuario.perfil === "FREI");
}

function atualizarStatusEscalaNaLista(lista: Missa[], escalaId: string, novoStatus: string) {
  return lista.map((missa) => {
    if (!missa.escalas?.some((escala) => escala.id === escalaId)) return missa;
    return {
      ...missa,
      escalas: missa.escalas.map((escala) =>
        escala.id === escalaId ? { ...escala, status: novoStatus } : escala
      ),
    };
  });
}

function atualizarEscalaNaLista(lista: Missa[], escalaAtualizada: Escala) {
  return lista.map((missa) => {
    if (!missa.escalas?.some((escala) => escala.id === escalaAtualizada.id)) return missa;
    return {
      ...missa,
      escalas: missa.escalas.map((escala) =>
        escala.id === escalaAtualizada.id ? { ...escala, ...escalaAtualizada } : escala
      ),
    };
  });
}

export default function AdminMissasPage() {
  const hoje = new Date();
  const { showToast } = useToast();
  const [mes,  setMes]  = useState(hoje.getMonth() + 1);
  const [ano,  setAno]  = useState(hoje.getFullYear());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [proximas, setProximas] = useState<Missa[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [freis,   setFreis]   = useState<Frei[]>([]);
  const [acolitos, setAcolitos] = useState<AcolitoOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmandoTodas, setConfirmandoTodas] = useState(false);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(toISO(hoje));
  const [missaSelecionada, setMissaSelecionada] = useState<Missa | null>(null);
  const [wizardAberto, setWizardAberto] = useState(false);

  const carregar = useCallback(async (force = false) => {
    const key = `admin_missas_${ano}_${mes}`;
    if (!force) {
      const cached = cacheGet<Missa[]>(key);
      if (cached) { setMissas(cached); return; }
    }
    setLoading(true);
    try {
      const inicio = toISO(new Date(ano, mes - 1, 1));
      const fim    = toISO(new Date(ano, mes, 0));
      const r = await fetch(`/api/missas?dataInicio=${inicio}&dataFim=${fim}&comOcorrencias=1`);
      const d = await r.json();
      if (d.sucesso) { setMissas(d.missas); cacheSet(key, d.missas); }
    } finally { setLoading(false); }
  }, [mes, ano]);

  const carregarProximas = useCallback(async (force = false) => {
    const key = "admin_missas_proximas";
    if (!force) {
      const cached = cacheGet<Missa[]>(key);
      if (cached) { setProximas(cached); return; }
    }
    const ini = toISO(hoje);
    const fim56 = new Date(hoje); fim56.setDate(fim56.getDate() + 56);
    const fim = toISO(fim56);
    try {
      const r = await fetch(`/api/missas?dataInicio=${ini}&dataFim=${fim}&comOcorrencias=1`);
      const d = await r.json();
      if (d.sucesso) { setProximas(d.missas.slice(0, 5)); cacheSet(key, d.missas.slice(0, 5)); }
    } catch { /* silencia */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { carregarProximas(); }, [carregarProximas]);
  useEffect(() => {
    const igrejasCached = cacheGet<Igreja[]>("igrejas");
    const freisCached   = cacheGet<Frei[]>("freis");
    const acolitosCached = cacheGet<AcolitoOption[]>("acolitos_admin_missas");
    if (igrejasCached) setIgrejas(igrejasCached);
    if (freisCached)   setFreis(filtrarFreis(freisCached));
    if (acolitosCached) setAcolitos(acolitosCached);
    if (igrejasCached && freisCached && acolitosCached) return;

    Promise.all([
      igrejasCached ? Promise.resolve(null) : fetch("/api/igrejas").then(r => r.json()),
      freisCached   ? Promise.resolve(null) : fetch("/api/usuarios?perfil=FREI").then(r => r.json()),
      acolitosCached ? Promise.resolve(null) : fetch("/api/usuarios").then(r => r.json()),
    ]).then(([ig, fr, usuarios]) => {
      if (ig?.sucesso) { setIgrejas(ig.igrejas); cacheSet("igrejas", ig.igrejas); }
      if (fr?.sucesso) {
        const freisSomente = filtrarFreis(fr.usuarios);
        setFreis(freisSomente);
        cacheSet("freis", freisSomente);
      }
      if (usuarios?.sucesso) {
        const acolitosDisponiveis = (usuarios.usuarios as AcolitoOption[])
          .filter((usuario) => ["ACOLITO", "COORDENADOR", "COORDENADOR_VISITANTE", "ADMIN"].includes(usuario.perfil ?? ""))
          .map((usuario) => ({ id: usuario.id, nome: usuario.nome, perfil: usuario.perfil }));
        setAcolitos(acolitosDisponiveis);
        cacheSet("acolitos_admin_missas", acolitosDisponiveis);
      }
    });
  }, []);

  const diasComMissa    = new Set(missas.filter(m => !m.is_template).map(m => toISO(new Date(m.data_hora))));
  const diasComPendente = new Set(missas.filter(m =>  m.is_template).map(m => toISO(new Date(m.data_hora))));

  const missasDoDia = diaSelecionado
    ? missas.filter(m => toISO(new Date(m.data_hora)) === diaSelecionado)
    : [];
  const pendentesDoDia = missasDoDia.filter((m) => m.is_template);

  async function recarregarListas() {
    cacheInvalidatePrefix("admin_missas_");
    await Promise.all([carregar(true), carregarProximas(true)]);
  }

  async function confirmarTemplateSemReload(missa: Missa) {
    const r = await fetch("/api/missas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dataHora:     missa.data_hora,
        tipo:         "REGULAR",
        igrejaId:     missa.igreja_id,
        freiId:       missa.frei_id,
        vagasMinimas: missa.vagas_minimas,
        templateId:   missa.template_id,
      }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao confirmar");
  }

  async function criarMissa(data: {
    dataHora: string; tipo: "REGULAR"|"ESPECIAL"; igrejaId: string;
    freiId?: string; vagasMinimas: number; descricao?: string;
  }) {
    const r = await fetch("/api/missas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, vagasMinimas: data.vagasMinimas }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao criar missa");
    await recarregarListas();
  }

  async function criarIgreja(data: { nome: string; localizacao: string; foto_url: string }) {
    const r = await fetch("/api/igrejas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao cadastrar igreja");
    // Atualiza lista + cache de igrejas para refletir a nova imediatamente
    const novas = [...igrejas, d.igreja].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    setIgrejas(novas);
    cacheSet("igrejas", novas);
    return d.igreja as { id: string; nome: string };
  }

  async function confirmarTemplate(missa: Missa) {
    await confirmarTemplateSemReload(missa);
    await recarregarListas();
    setMissaSelecionada(null);
    showToast("Celebração confirmada com sucesso.", "success");
  }

  async function confirmarTodasDoDia() {
    if (pendentesDoDia.length === 0) {
      showToast("Não há celebrações pendentes neste dia.", "warning");
      return;
    }

    setConfirmandoTodas(true);
    try {
      const resultados = await Promise.allSettled(
        pendentesDoDia.map((missa) => confirmarTemplateSemReload(missa))
      );
      const confirmadas = resultados.filter((resultado) => resultado.status === "fulfilled").length;
      const falhas = resultados.filter((resultado) => resultado.status === "rejected");

      await recarregarListas();
      setMissaSelecionada(null);

      if (confirmadas > 0 && falhas.length === 0) {
        showToast(`${confirmadas} celebração(ões) confirmada(s) com sucesso.`, "success");
      } else if (confirmadas > 0) {
        showToast(
          `${confirmadas} celebração(ões) confirmada(s), mas ${falhas.length} falharam.`,
          "warning"
        );
      } else {
        const motivo = falhas[0]?.status === "rejected" && falhas[0].reason instanceof Error
          ? falhas[0].reason.message
          : "Não foi possível confirmar as celebrações.";
        showToast(motivo, "danger");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível confirmar as celebrações.";
      showToast(message, "danger");
    } finally {
      setConfirmandoTodas(false);
    }
  }

  async function salvarEdicao(id: string, data: {
    dataHora?: string; freiId?: string | null;
    vagasMinimas?: number; descricao?: string | null; igrejaId?: string;
  }) {
    const r = await fetch("/api/missas", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...data }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao editar");
    await recarregarListas();
  }

  async function excluirMissa(id: string) {
    const r = await fetch(`/api/missas?id=${id}`, { method: "DELETE" });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao excluir");
    await recarregarListas();
  }

  async function excluirMissaRapido(id: string) {
    if (!window.confirm("Excluir esta celebração?")) return;

    try {
      await excluirMissa(id);
      showToast("Celebração excluída com sucesso.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao excluir celebração.";
      showToast(message, "danger");
    }
  }

  async function atualizarStatusEscala(escalaId: string, novoStatus: string) {
    const r = await fetch("/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId, novoStatus }),
    });
    const d = await r.json();
    if (!r.ok || !d.sucesso) {
      throw new Error(d.erro ?? "Não foi possível atualizar o status da escala.");
    }

    setMissas((prev) => atualizarStatusEscalaNaLista(prev, escalaId, novoStatus));
    setProximas((prev) => atualizarStatusEscalaNaLista(prev, escalaId, novoStatus));
    setMissaSelecionada((prev) =>
      prev
        ? {
            ...prev,
            escalas: prev.escalas.map((escala) =>
              escala.id === escalaId ? { ...escala, status: novoStatus } : escala
            ),
          }
        : prev
    );
    cacheInvalidatePrefix("admin_missas_");
  }

  async function corrigirEscalaHistorica(escalaId: string, usuarioId: string) {
    const r = await fetch("/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId, usuarioId }),
    });
    const d = await r.json();
    if (!r.ok || !d.sucesso) {
      throw new Error(d.erro ?? "Não foi possível corrigir a escala histórica.");
    }

    const escalaAtualizada = d.escala as Escala;
    setMissas((prev) => atualizarEscalaNaLista(prev, escalaAtualizada));
    setProximas((prev) => atualizarEscalaNaLista(prev, escalaAtualizada));
    setMissaSelecionada((prev) =>
      prev
        ? {
            ...prev,
            escalas: prev.escalas.map((escala) =>
              escala.id === escalaAtualizada.id ? { ...escala, ...escalaAtualizada } : escala
            ),
          }
        : prev
    );
    cacheInvalidatePrefix("admin_missas_");
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-bold" style={{ fontFamily:"'Playfair Display',serif", color: WINE }}>
              Gestão de Celebrações
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">Gestão Litúrgica</p>
          </div>
          <button
            onClick={() => setWizardAberto(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Nova Celebração
          </button>
        </div>

        {/* Próximas Celebrações */}
        {proximas.length > 0 && (
          <section className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-800">Próximas Celebrações</h2>
              <span className="text-xs text-gray-400">próximas 8 semanas</span>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {proximas.map((m, idx) => {
                const dt  = new Date(m.data_hora);
                const st  = statusMissa(m);
                const bd  = STATUS_BADGE[st];
                const n   = m.escalas?.length ?? 0;
                const diasAte = Math.ceil((dt.getTime() - Date.now()) / 86400000);
                const tag = diasAte === 0 ? "Hoje" : diasAte === 1 ? "Amanhã" : `Em ${diasAte}d`;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMissaSelecionada(m)}
                    className="flex-shrink-0 w-64 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 text-left hover:shadow-md transition-shadow"
                    style={idx === 0 ? { borderLeft: `3px solid ${WINE}` } : {}}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                        {DIAS_ABR[dt.getDay()]} {dt.getDate()} {MESES_ABR[dt.getMonth()].toUpperCase()}
                      </span>
                      {idx === 0 && <span className="material-symbols-outlined text-[18px]" style={{ color: GOLD, fontVariationSettings:"'FILL' 1" }}>star</span>}
                    </div>
                    <p className="font-bold text-gray-900 text-base mb-1 truncate">
                            {m.descricao ?? "Celebração"}
                    </p>
                    <p className="text-xs text-gray-400 mb-3 truncate">
                      {dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} — {m.igreja_nome}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-xs px-2 py-1 rounded-full font-semibold"
                            style={{ backgroundColor: bd.bg, color: bd.text }}>
                        <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: bd.dot }} />
                        {bd.label}
                      </span>
                      <span className="text-xs text-gray-400">{tag}</span>
                    </div>
                    {!m.is_template && (
                      <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-gray-400 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">groups</span>
                        {n}/{m.vagas_minimas} acólitos
                        {m.frei_nome && <> · <span className="material-symbols-outlined text-[12px]">person</span>{m.frei_nome}</>}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Layout principal: calendário + painel do dia */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">

          {/* Calendário mini */}
          <div className="space-y-4">
            <MiniCalendario
              mes={mes} ano={ano}
              diasComMissa={diasComMissa}
              diasComPendente={diasComPendente}
              diaSelecionado={diaSelecionado}
              onDiaSelecionado={setDiaSelecionado}
              onNavMes={delta => {
                let m = mes + delta, a = ano;
                if (m > 12) { m = 1; a++; }
                if (m < 1) { m = 12; a--; }
                setMes(m); setAno(a);
              }}
            />

            {/* Resumo do mês */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3">Resumo do mês</p>
              <div className="space-y-2 text-sm">
                {[
                  ["Total de Celebrações", missas.filter(m => !m.is_template).length],
                  ["Templates pendentes", missas.filter(m => m.is_template).length],
                  ["Com escala completa", missas.filter(m => !m.is_template && statusMissa(m) === "completa").length],
                  ["Sem acólito",         missas.filter(m => !m.is_template && statusMissa(m) === "sem-escalas").length],
                  ["Urgentes (< 3 dias)", missas.filter(m => !m.is_template && statusMissa(m) === "urgente").length],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-bold text-gray-800">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Painel do dia selecionado */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-gray-800">
                  {diaSelecionado
                    ? `Programação — ${new Date(diaSelecionado + "T12:00:00").toLocaleDateString("pt-BR", { weekday:"long", day:"numeric", month:"long" })}`
                    : "Selecione um dia"}
                </h2>
                {diaSelecionado && (
                  <span className="text-xs text-gray-400">{missasDoDia.length} missa(s)</span>
                )}
              </div>
              {pendentesDoDia.length > 0 && (
                <button
                  onClick={confirmarTodasDoDia}
                  disabled={confirmandoTodas}
                  className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                  style={{ backgroundColor: WINE }}
                >
                  <span className={`material-symbols-outlined text-[16px] ${confirmandoTodas ? "animate-spin" : ""}`}>
                    {confirmandoTodas ? "progress_activity" : "done_all"}
                  </span>
                  {confirmandoTodas ? "Confirmando..." : `Confirmar pendentes (${pendentesDoDia.length})`}
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
              </div>
            ) : !diaSelecionado ? (
              <div className="flex flex-col items-center py-12 text-gray-400 gap-2">
                <span className="material-symbols-outlined text-4xl">calendar_today</span>
                <p className="text-sm">Clique em um dia no calendário</p>
              </div>
            ) : missasDoDia.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-gray-400 gap-2">
                <span className="material-symbols-outlined text-4xl" style={{ fontVariationSettings:"'FILL' 1" }}>event_busy</span>
                <p className="text-sm">Nenhuma celebração neste dia</p>
                <button
                  onClick={() => setWizardAberto(true)}
                  className="mt-2 text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                  style={{ color: WINE }}
                >
                  + Criar missa para este dia
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {missasDoDia.map(m => {
                  const dt = new Date(m.data_hora);
                  const st = statusMissa(m);
                  const bd = STATUS_BADGE[st];
                  const passada = dt < hoje;
                  return (
                    <div
                      key={m.id}
                      className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors text-left"
                    >
                      <button
                        onClick={() => setMissaSelecionada(m)}
                        className="flex flex-1 items-center gap-4 text-left min-w-0"
                      >
                        {/* Data badge */}
                        <div className={`flex-shrink-0 w-12 rounded-xl overflow-hidden border border-slate-100 ${passada ? "opacity-50" : ""}`}>
                          <div className="text-white text-[10px] font-bold text-center py-0.5" style={{ backgroundColor: m.is_template ? "#F59E0B" : WINE }}>
                            {DIAS_ABR[dt.getDay()]}
                          </div>
                          <div className="text-center py-1">
                            <p className="text-lg font-bold text-gray-900 leading-none">{dt.getDate()}</p>
                            <p className="text-[10px] text-gray-400">{MESES_ABR[dt.getMonth()]}</p>
                          </div>
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">
                            {m.descricao ?? "Celebração"}
                            {m.is_template && <span className="ml-1.5 text-[10px] text-amber-600 font-bold">(template)</span>}
                          </p>
                          <p className="text-xs text-gray-400 flex items-center gap-2 mt-0.5 flex-wrap">
                            <span>{dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</span>
                            <span>·</span>
                            <span>{m.igreja_nome}</span>
                            {m.frei_nome && <><span>·</span><span>{m.frei_nome}</span></>}
                          </p>
                        </div>

                        {/* Status */}
                        <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
                          <span className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full"
                                style={{ backgroundColor: bd.bg, color: bd.text }}>
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: bd.dot }} />
                            {bd.label}
                          </span>
                          {!m.is_template && (
                            <span className="text-[10px] text-gray-400">
                              {(m.escalas?.length ?? 0)}/{m.vagas_minimas} acólitos
                            </span>
                          )}
                        </div>

                        <span className="material-symbols-outlined text-gray-200 text-[18px] flex-shrink-0">chevron_right</span>
                      </button>

                      {!m.is_template && (
                        <button
                          onClick={() => excluirMissaRapido(m.id)}
                          className="ml-2 flex-shrink-0 inline-flex items-center gap-1 rounded-xl border border-red-100 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                          title="Excluir celebração"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                          Excluir
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Wizard criar missa */}
      {wizardAberto && (
        <CriarMissaWizard
          igrejas={igrejas}
          freis={freis}
          onSalvar={criarMissa}
          onCriarIgreja={criarIgreja}
          onFechar={() => setWizardAberto(false)}
        />
      )}

      {/* Modal detalhe da missa */}
      {missaSelecionada && (
        <MissaDetalheModal
          missa={missaSelecionada}
          igrejas={igrejas}
          freis={freis}
          acolitos={acolitos}
          podeEditar={new Date(missaSelecionada.data_hora) > hoje}
          onFechar={() => setMissaSelecionada(null)}
          onAtualizarEscalaStatus={atualizarStatusEscala}
          onCorrigirEscalaHistorica={corrigirEscalaHistorica}
          onSalvarEdicao={salvarEdicao}
          onExcluir={excluirMissa}
          onConfirmarTemplate={confirmarTemplate}
        />
      )}
    </AdminGuard>
  );
}

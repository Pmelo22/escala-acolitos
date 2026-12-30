"use client";

import { useEffect, useState, useCallback } from "react";
import { cacheGet, cacheSet, cacheInvalidate } from "@/lib/cache";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const MESES = [
  "Janeiro","Fevereiro","Março","Abril","Maio","Junho",
  "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro",
];
const DIAS_HEADER = ["DOM","SEG","TER","QUA","QUI","SEX","SAB"];

interface Restricao { id: string; tipo_restricao: string; valor: string; turno?: string | null }
interface Igreja { id: string; nome: string; foto_url?: string | null }
interface Preferencia { igreja_id: string; nivel_preferencia: number }

function pad(n: number) { return String(n).padStart(2, "0"); }

const TURNO_ABREV: Record<string, string> = { MANHA: "M", TARDE: "T", NOITE: "N" };
const TURNO_OPTIONS = [
  { turno: null,    label: "Dia todo",  icon: "calendar_today",    sub: "o dia inteiro"  },
  { turno: "MANHA", label: "Manhã",     icon: "wb_sunny",          sub: "antes das 12h"  },
  { turno: "TARDE", label: "Tarde",     icon: "partly_cloudy_day", sub: "12h às 18h"     },
  { turno: "NOITE", label: "Noite",     icon: "nights_stay",       sub: "após as 18h"    },
];

function formatPickerDate(dateStr: string) {
  const [, mes, dia] = dateStr.split("-");
  const MESES_ABR_CAL = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${Number(dia)} ${MESES_ABR_CAL[Number(mes) - 1]}`;
}

/* ─── Calendário ──────────────────────────────────────────── */
function Calendario({
  restricoes,
  onToggle,
}: {
  restricoes: Restricao[];
  onToggle: (dateStr: string, turno: string | null, restricaoId?: string) => void;
}) {
  const hoje = new Date();
  const [view, setView] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [pickerDia, setPickerDia] = useState<string | null>(null);

  const year = view.getFullYear();
  const month = view.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function getDateStr(day: number) {
    return `${year}-${pad(month + 1)}-${pad(day)}`;
  }

  function findRestricao(day: number) {
    const ds = getDateStr(day);
    return restricoes.find((r) => r.tipo_restricao === "DATA_ESPECIFICA" && r.valor === ds);
  }

  function isToday(day: number) {
    return day === hoje.getDate() && month === hoje.getMonth() && year === hoje.getFullYear();
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm p-6 border border-slate-100">
      {/* Título */}
      <h2
        className="text-2xl font-bold text-slate-900 mb-1"
        style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
      >
        Calendário Mensal
      </h2>
      <p className="text-sm text-slate-500 mb-6 leading-snug">
        Toque em qualquer dia para marcar como{" "}
        <span className="font-semibold" style={{ color: WINE }}>indisponível</span>.
        Você pode bloquear o dia todo ou apenas um turno.
      </p>

      {/* Navegação */}
      <div className="flex items-center justify-between mb-5">
        <button
          onClick={() => { setView(new Date(year, month - 1, 1)); setPickerDia(null); }}
          className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors text-slate-400"
        >
          <span className="material-symbols-outlined text-[20px]">chevron_left</span>
        </button>
        <span className="text-sm font-bold text-slate-800">
          {MESES[month]} {year}
        </span>
        <button
          onClick={() => { setView(new Date(year, month + 1, 1)); setPickerDia(null); }}
          className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors text-slate-400"
        >
          <span className="material-symbols-outlined text-[20px]">chevron_right</span>
        </button>
      </div>

      {/* Headers */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {DIAS_HEADER.map((d) => (
          <div key={d} className="text-[10px] font-bold text-slate-400 text-center py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Dias */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, idx) => {
          if (day === null) return <div key={`e-${idx}`} />;

          const restricao = findRestricao(day);
          const indisponivel = !!restricao;
          const today = isToday(day);
          const isPicker = pickerDia === getDateStr(day);

          return (
            <button
              key={day}
              onClick={() => {
                if (indisponivel) {
                  setPickerDia(null);
                  onToggle(getDateStr(day), null, restricao?.id);
                } else {
                  setPickerDia(isPicker ? null : getDateStr(day));
                }
              }}
              className="h-9 w-full flex flex-col items-center justify-center rounded-xl transition-all active:scale-95"
              style={
                indisponivel
                  ? {
                      backgroundColor: WINE,
                      color: "#fff",
                      boxShadow: today ? `0 0 0 2px ${GOLD}` : undefined,
                    }
                  : isPicker
                  ? {
                      backgroundColor: `${WINE}18`,
                      color: WINE,
                      outline: `2px solid ${WINE}`,
                      outlineOffset: "-2px",
                      boxShadow: today ? `0 0 0 2px ${GOLD}` : undefined,
                    }
                  : {
                      border: `1.5px dashed ${WINE}40`,
                      color: WINE,
                      backgroundColor: `${WINE}06`,
                      boxShadow: today ? `0 0 0 2px ${GOLD}` : undefined,
                    }
              }
            >
              <span className="text-sm font-semibold leading-none">{day}</span>
              {restricao?.turno && (
                <span className="text-[8px] font-bold leading-none mt-0.5 opacity-90">
                  {TURNO_ABREV[restricao.turno]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Picker de turno */}
      {pickerDia && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-500 mb-3">
            Indisponível em <span style={{ color: WINE }}>{formatPickerDate(pickerDia)}</span> — qual turno?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {TURNO_OPTIONS.map(({ turno, label, icon, sub }) => (
              <button
                key={label}
                onClick={() => { onToggle(pickerDia, turno); setPickerDia(null); }}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:shadow-sm text-left transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-[18px] flex-shrink-0" style={{ color: WINE }}>
                  {icon}
                </span>
                <div>
                  <p className="text-xs font-bold text-slate-800">{label}</p>
                  <p className="text-[10px] text-slate-400">{sub}</p>
                </div>
              </button>
            ))}
          </div>
          <button
            onClick={() => setPickerDia(null)}
            className="w-full text-xs text-slate-400 hover:text-slate-600 mt-2 py-1.5 transition-colors"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Legenda */}
      <div className="flex flex-wrap gap-4 mt-6 pt-5 border-t border-slate-100 text-xs font-medium text-slate-600">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: WINE }} />
          Indisponível
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-sm border border-dashed" style={{ borderColor: `${WINE}60` }} />
          Disponível
        </div>
        <div className="flex items-center gap-2 text-slate-400">
          M / T / N = turno
        </div>
      </div>
    </div>
  );
}

/* ─── Card de Igreja ──────────────────────────────────────── */
const CHURCH_GRADIENTS = [
  "linear-gradient(135deg, #2d1b1b 0%, #8B2635 100%)",
  "linear-gradient(135deg, #1a2744 0%, #2d4a7a 100%)",
  "linear-gradient(135deg, #1a3320 0%, #2d6b45 100%)",
  "linear-gradient(135deg, #2d2419 0%, #7a5c35 100%)",
  "linear-gradient(135deg, #1e1a2d 0%, #4a3d7a 100%)",
  "linear-gradient(135deg, #2d1a1a 0%, #6b2d2d 100%)",
];

const CHURCH_IMAGE_MAP: { keywords: string[]; file: string }[] = [
  { keywords: ["conceição", "conceicao"], file: "conceicao.png" },
  { keywords: ["galvão", "galvao", "frei galvão"], file: "frei-galvao.png" },
  { keywords: ["perpétuo", "perpetuo", "socorro"], file: "perpetuo-socorro.png" },
  { keywords: ["trindade", "santíssima", "santissima"], file: "santissima-trindade.png" },
  { keywords: ["santo antônio", "santo antonio", "matriz"], file: "santo-antonio-matriz.png" },
  { keywords: ["paz", "senhora"], file: "senhora-paz.png" },
];

function getChurchImage(nome: string): string | null {
  const lower = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const entry of CHURCH_IMAGE_MAP) {
    if (entry.keywords.some((kw) => lower.includes(kw.normalize("NFD").replace(/[\u0300-\u036f]/g, "")))) {
      return `/assets/igrejas/${entry.file}`;
    }
  }
  return null;
}

const PREF_OPTIONS = [
  { nivel: 3, label: "Prefiro\nMuito", icon: "favorite" },
  { nivel: 2, label: "Tanto\nFaz", icon: "thumbs_up_down" },
  { nivel: 1, label: "Não\nPrefiro", icon: "block" },
];

function IgrejaCard({
  igreja,
  nivel,
  gradientIdx,
  onSelect,
}: {
  igreja: Igreja;
  nivel: number | null;
  gradientIdx: number;
  onSelect: (n: number) => void;
}) {
  const imgSrc = igreja.foto_url || getChurchImage(igreja.nome);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      {/* Imagem/cabeçalho */}
      <div
        className="h-28 relative flex items-end"
        style={imgSrc ? undefined : { background: CHURCH_GRADIENTS[gradientIdx % CHURCH_GRADIENTS.length] }}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={igreja.nome}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          /* Ícone decorativo (fallback sem foto) */
          <span
            className="material-symbols-outlined absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[52px] text-white/20 select-none"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            church
          </span>
        )}
        {/* Gradiente inferior */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <p className="relative z-10 px-4 pb-3 text-white font-bold text-sm leading-tight drop-shadow">
          {igreja.nome}
        </p>
      </div>

      {/* Preferência */}
      <div className="p-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">
          Nível de Preferência
        </p>
        <div className="grid grid-cols-3 gap-2">
          {PREF_OPTIONS.map(({ nivel: n, label, icon }) => {
            const ativo = nivel === n;
            return (
              <button
                key={n}
                onClick={() => onSelect(n)}
                className="flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-xl border-2 transition-all active:scale-95"
                style={
                  ativo
                    ? { borderColor: WINE, backgroundColor: `${WINE}08`, color: WINE }
                    : { borderColor: "#e2e8f0", color: "#94a3b8" }
                }
              >
                <span
                  className="material-symbols-outlined text-[20px]"
                  style={ativo ? { fontVariationSettings: "'FILL' 1" } : {}}
                >
                  {icon}
                </span>
                <span className="text-[9px] font-bold text-center leading-tight whitespace-pre-line">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ─── Página principal ────────────────────────────────────── */
export default function DisponibilidadePage() {
  const [restricoes, setRestricoes] = useState<Restricao[]>([]);
  const [preferencias, setPreferencias] = useState<Preferencia[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tipo: "ok" | "erro" } | null>(null);

  const showToast = useCallback((msg: string, tipo: "ok" | "erro" = "ok") => {
    setToast({ msg, tipo });
    setTimeout(() => setToast(null), 3000);
  }, []);

  async function reloadDisp(force = false) {
    if (!force) {
      const cached = cacheGet<{ restricoes: Restricao[]; preferencias: Preferencia[] }>("disponibilidade");
      if (cached) { setRestricoes(cached.restricoes); setPreferencias(cached.preferencias); return; }
    }
    const r = await fetch("/api/disponibilidade");
    if (!r.ok) throw new Error();
    const d = await r.json();
    if (d.sucesso) {
      setRestricoes(d.restricoes ?? []);
      setPreferencias(d.preferencias ?? []);
      cacheSet("disponibilidade", { restricoes: d.restricoes ?? [], preferencias: d.preferencias ?? [] });
    }
  }

  useEffect(() => {
    const igrejasCached = cacheGet<Igreja[]>("igrejas");
    if (igrejasCached) setIgrejas(igrejasCached);

    Promise.all([
      reloadDisp(),
      igrejasCached
        ? Promise.resolve()
        : fetch("/api/igrejas").then((r) => r.json()).then((d) => {
            if (d.sucesso) { setIgrejas(d.igrejas); cacheSet("igrejas", d.igrejas); }
          }),
    ])
      .catch(() => showToast("Erro ao carregar dados.", "erro"))
      .finally(() => setLoading(false));
  }, [showToast]);

  async function toggleDia(dateStr: string, turno: string | null, restricaoId?: string) {
    // ── Atualização otimista: muda o estado imediatamente ──────────────
    if (restricaoId) {
      // Remove restrição localmente antes da confirmação do servidor
      setRestricoes((prev) => prev.filter((r) => r.id !== restricaoId));
    } else {
      // Adiciona restrição temporária para feedback visual imediato
      setRestricoes((prev) => [
        ...prev,
        { id: `__opt_${dateStr}`, tipo_restricao: "DATA_ESPECIFICA", valor: dateStr, turno },
      ]);
    }

    try {
      let res: Response;
      if (restricaoId) {
        res = await fetch(
          `/api/disponibilidade?acao=restricao&id=${restricaoId}`,
          { method: "DELETE" }
        );
      } else {
        res = await fetch("/api/disponibilidade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "restricao", tipo: "DATA_ESPECIFICA", valor: dateStr, turno }),
        });
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // Sincroniza com o servidor (substitui IDs temporários pelos reais)
      cacheInvalidate("disponibilidade");
      await reloadDisp(true);
    } catch {
      // Reverte atualização otimista em caso de erro
      cacheInvalidate("disponibilidade");
      await reloadDisp(true);
      showToast("Não foi possível salvar.", "erro");
    }
  }

  async function salvarPreferencia(igrejaId: string, nivel: number) {
    try {
      await fetch("/api/disponibilidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "preferencia", igrejaId, nivelPreferencia: nivel }),
      });
      cacheInvalidate("disponibilidade");
      await reloadDisp(true);
    } catch {
      showToast("Não foi possível salvar.", "erro");
    }
  }

  async function handleSalvar() {
    setSalvando(true);
    // Restrições e preferências já são salvas automaticamente a cada interação.
    // Este botão força uma sincronização final com o servidor.
    try {
      cacheInvalidate("disponibilidade");
      await reloadDisp(true);
      showToast("Configurações sincronizadas com sucesso!");
    } catch {
      showToast("Erro ao sincronizar. Tente novamente.", "erro");
    } finally {
      setSalvando(false);
    }
  }

  function getNivel(igrejaId: string) {
    return preferencias.find((p) => p.igreja_id === igrejaId)?.nivel_preferencia ?? null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-slate-400 text-sm">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="px-5 py-6 lg:px-10 lg:py-8 pb-28 lg:pb-10 max-w-5xl mx-auto w-full">

      {/* Toast */}
      {toast && (
        <div
          className="fixed top-4 right-4 z-50 px-5 py-3 rounded-xl text-sm font-semibold text-white shadow-lg"
          style={{ backgroundColor: toast.tipo === "ok" ? WINE : "#dc2626" }}
        >
          {toast.msg}
        </div>
      )}

      {/* Cabeçalho */}
      <header className="mb-8">
        <h1
          className="text-3xl lg:text-4xl font-bold mb-1"
          style={{ color: WINE, fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Disponibilidade
        </h1>
        <p className="text-slate-500 text-sm">
          Gerencie seus dias de serviço e preferências de local.
        </p>
      </header>

      {/* Grid principal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-10">

        {/* Calendário */}
        <div className="lg:col-span-5">
          <Calendario restricoes={restricoes} onToggle={toggleDia} />
        </div>

        {/* Preferência de igrejas */}
        <div className="lg:col-span-7">
          <h2
            className="text-2xl font-bold text-slate-900 mb-5"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Preferência de Igreja
          </h2>

          {igrejas.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
              <span className="material-symbols-outlined text-4xl text-slate-200">church</span>
              <p className="text-slate-400 text-sm mt-2">Nenhuma igreja cadastrada.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {igrejas.map((ig, idx) => (
                <IgrejaCard
                  key={ig.id}
                  igreja={ig}
                  nivel={getNivel(ig.id)}
                  gradientIdx={idx}
                  onSelect={(n) => salvarPreferencia(ig.id, n)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Rodapé de ações */}
      <div
        className="flex flex-col sm:flex-row sm:justify-end gap-3 pt-6 border-t"
        style={{ borderColor: `${WINE}18` }}
      >
        <button
          onClick={() => reloadDisp()}
          className="w-full sm:w-auto px-6 py-3 rounded-xl text-sm font-bold border-2 transition-all hover:bg-slate-50"
          style={{ color: WINE, borderColor: `${WINE}30` }}
        >
          Descartar Alterações
        </button>
        <button
          onClick={handleSalvar}
          disabled={salvando}
          className="w-full sm:w-auto px-8 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 shadow-sm"
          style={{ backgroundColor: WINE }}
        >
          Salvar Configurações
        </button>
      </div>
    </div>
  );
}

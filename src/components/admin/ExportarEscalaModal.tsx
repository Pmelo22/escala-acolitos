"use client";

import { useEffect, useRef, useState } from "react";
import { DateRangePicker } from "@/components/ui/DateRangePicker";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

interface EscalaItem {
  id: string;
  status: string;
  usuario_nome: string | null;
  usuario_id: string;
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

interface Props {
  dataInicioDefault: string;
  dataFimDefault: string;
  onFechar: () => void;
}

function toISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatarHora(dataHora: string) {
  const d = new Date(dataHora);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatarDataCurta(dataHora: string) {
  const d = new Date(dataHora);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function nomesAcolitos(escalas: EscalaItem[]) {
  return escalas
    .filter(e => e.usuario_nome)
    .map(e => e.usuario_nome!)
    .join(", ");
}

/** Cartão capturado pelo html2canvas */
function CartaoExport({ missas }: { missas: Missa[] }) {
  const grupos: Record<string, Missa[]> = {};
  for (const m of missas) {
    const chave = new Date(m.data_hora).toDateString();
    if (!grupos[chave]) grupos[chave] = [];
    grupos[chave].push(m);
  }
  const diasOrdenados = Object.keys(grupos).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime()
  );

  const primeiraData = new Date(missas[0].data_hora);
  const ultimaData   = new Date(missas[missas.length - 1].data_hora);
  const mesAno = primeiraData.getMonth() === ultimaData.getMonth()
    ? `${MESES[primeiraData.getMonth()]} de ${primeiraData.getFullYear()}`
    : `${MESES[primeiraData.getMonth()]}/${MESES[ultimaData.getMonth()]} de ${ultimaData.getFullYear()}`;

  return (
    <div style={{
      fontFamily: "'Segoe UI', Arial, sans-serif",
      backgroundColor: "#FAFAFA",
      padding: "32px",
      width: "680px",
      minHeight: "400px",
      boxSizing: "border-box",
    }}>
      {/* Cabeçalho */}
      <div style={{ textAlign: "center", marginBottom: "28px" }}>
        <p style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "3px", color: GOLD, textTransform: "uppercase", marginBottom: "4px" }}>
          Grupo Angele Dei
        </p>
        <h1 style={{ fontSize: "22px", fontWeight: 800, color: WINE, margin: 0 }}>
          Escala de Acólitos
        </h1>
        <p style={{ fontSize: "13px", color: "#64748B", marginTop: "4px" }}>{mesAno}</p>
        <div style={{ height: "2px", background: `linear-gradient(to right, transparent, ${GOLD}, transparent)`, marginTop: "16px" }} />
      </div>

      {/* Grupos por dia */}
      {diasOrdenados.map((chave) => {
        const missasDia = grupos[chave];
        const dt = new Date(chave);
        return (
          <div key={chave} style={{ marginBottom: "24px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
              <div style={{
                backgroundColor: WINE, color: "#fff",
                fontSize: "11px", fontWeight: 700,
                padding: "3px 12px", borderRadius: "99px",
                letterSpacing: "0.5px",
              }}>
                {DIAS_SEMANA[dt.getDay()].toUpperCase()} · {formatarDataCurta(chave)}
              </div>
              <div style={{ flex: 1, height: "1px", backgroundColor: "#E2E8F0" }} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {missasDia.map((m) => {
                const acolitos = nomesAcolitos(m.escalas);
                return (
                  <div key={m.id} style={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: "12px",
                    padding: "14px 18px",
                    borderLeft: `4px solid ${WINE}`,
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                      <span style={{ fontSize: "16px", fontWeight: 800, color: WINE, minWidth: "52px" }}>
                        {formatarHora(m.data_hora)}
                      </span>
                      <span style={{ fontSize: "14px", fontWeight: 700, color: "#1E293B" }}>
                        {m.igreja_nome}
                      </span>
                      {m.tipo === "ESPECIAL" && (
                        <span style={{ fontSize: "10px", fontWeight: 700, color: GOLD, border: `1px solid ${GOLD}`, padding: "1px 6px", borderRadius: "99px" }}>
                          ESPECIAL
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", paddingLeft: "64px" }}>
                      {m.frei_nome && (
                        <div style={{ fontSize: "12px", color: "#475569" }}>
                          <span style={{ fontWeight: 600 }}>Celebrante:</span> {m.frei_nome}
                        </div>
                      )}
                      <div style={{ fontSize: "12px", color: "#475569" }}>
                        <span style={{ fontWeight: 600 }}>Acólitos:</span>{" "}
                        {acolitos || <span style={{ color: "#94A3B8", fontStyle: "italic" }}>Não escalado</span>}
                      </div>
                      {m.descricao && (
                        <div style={{ fontSize: "12px", color: "#64748B", fontStyle: "italic" }}>
                          <span style={{ fontWeight: 600, fontStyle: "normal" }}>Obs:</span> {m.descricao}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Rodapé */}
      <div style={{ marginTop: "28px", textAlign: "center" }}>
        <div style={{ height: "1px", backgroundColor: "#E2E8F0", marginBottom: "12px" }} />
        <p style={{ fontSize: "10px", color: "#94A3B8" }}>Gerado pelo Sistema Angele Dei</p>
      </div>
    </div>
  );
}

export default function ExportarEscalaModal({ dataInicioDefault, dataFimDefault, onFechar }: Props) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [exportando, setExportando] = useState<"imagem" | "pdf" | null>(null);
  const [pickerAberto, setPickerAberto] = useState(false);

  const [dataInicio, setDataInicio] = useState(dataInicioDefault);
  const [dataFim, setDataFim]       = useState(dataFimDefault);
  const [missas, setMissas]         = useState<Missa[]>([]);
  const [carregando, setCarregando] = useState(false);

  async function buscarMissas(ini: string, fim: string) {
    setCarregando(true);
    try {
      const r = await fetch(`/api/missas?dataInicio=${ini}&dataFim=${fim}`);
      const d = await r.json();
      if (d.sucesso) setMissas(d.missas ?? []);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    buscarMissas(dataInicio, dataFim);
  }, [dataInicio, dataFim]);

  // Ordena por data
  const missasOrdenadas = [...missas].sort(
    (a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime()
  );

  async function exportarImagem() {
    if (!previewRef.current) return;
    setExportando("imagem");
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(previewRef.current, { scale: 2, backgroundColor: "#FAFAFA", useCORS: true });
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `escala-${dataInicio}-${dataFim}.png`;
      a.click();
    } finally { setExportando(null); }
  }

  async function exportarPDF() {
    if (!previewRef.current) return;
    setExportando("pdf");
    try {
      const { default: html2canvas } = await import("html2canvas");
      const { jsPDF } = await import("jspdf");
      const canvas = await html2canvas(previewRef.current, { scale: 2, backgroundColor: "#FAFAFA", useCORS: true });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pdfW = pdf.internal.pageSize.getWidth();
      const ratio = pdfW / (canvas.width / 2);
      pdf.addImage(imgData, "PNG", 0, 0, pdfW, (canvas.height / 2) * ratio);
      pdf.save(`escala-${dataInicio}-${dataFim}.pdf`);
    } finally { setExportando(null); }
  }

  function exportarTexto() {
    const grupos: Record<string, Missa[]> = {};
    for (const m of missasOrdenadas) {
      const chave = new Date(m.data_hora).toDateString();
      if (!grupos[chave]) grupos[chave] = [];
      grupos[chave].push(m);
    }

    const linhas: string[] = ["*ESCALA DE ACÓLITOS*", "_Grupo Angele Dei_", ""];
    for (const chave of Object.keys(grupos).sort((a, b) => new Date(a).getTime() - new Date(b).getTime())) {
      const dt = new Date(chave);
      linhas.push(`━━━━━━━━━━━━━━━━━━━━`);
      linhas.push(`📅 *${DIAS_SEMANA[dt.getDay()].toUpperCase()}, ${formatarDataCurta(chave)}*`);
      linhas.push(`━━━━━━━━━━━━━━━━━━━━`);
      linhas.push("");
      for (const m of grupos[chave]) {
        linhas.push(`⛪ *${formatarHora(m.data_hora)} — ${m.igreja_nome}*`);
        if (m.frei_nome) linhas.push(`   Celebrante: ${m.frei_nome}`);
        linhas.push(`   Acólitos: ${nomesAcolitos(m.escalas) || "Não escalado"}`);
        if (m.descricao) linhas.push(`   Obs: ${m.descricao}`);
        linhas.push("");
      }
    }

    const blob = new Blob([linhas.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `escala-${dataInicio}-${dataFim}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Exportar Escala</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {missasOrdenadas.length} celebração{missasOrdenadas.length !== 1 ? "ões" : ""} no período
              </p>
            </div>
            <button onClick={onFechar} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-400 transition-colors">
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Seletor de período */}
          <div className="px-6 py-4 border-b border-slate-50 flex-shrink-0">
            <p className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-widest">Período da exportação</p>
            <button
              onClick={() => setPickerAberto(true)}
              className="flex items-center gap-3 bg-slate-50 rounded-xl border border-slate-200 px-4 py-3 hover:border-slate-300 hover:shadow-sm transition-all text-left w-full sm:w-auto"
            >
              <span className="material-symbols-outlined text-[20px]" style={{ color: WINE }}>date_range</span>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  {dataInicio.split("-").reverse().join("/")} → {dataFim.split("-").reverse().join("/")}
                </p>
                <p className="text-[11px] text-slate-400">Clique para alterar</p>
              </div>
              <span className="material-symbols-outlined text-[16px] text-slate-400 ml-auto">edit_calendar</span>
            </button>
          </div>

          {/* Preview scrollável */}
          <div className="flex-1 overflow-auto bg-slate-100 p-6">
            {carregando ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-2">
                <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
                <p className="text-sm">Carregando celebrações...</p>
              </div>
            ) : missasOrdenadas.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-2">
                <span className="material-symbols-outlined text-4xl">event_busy</span>
                <p className="text-sm">Nenhuma celebração no período selecionado</p>
              </div>
            ) : (
              <div className="flex justify-center">
                <div ref={previewRef} className="shadow-lg rounded-xl overflow-hidden">
                  <CartaoExport missas={missasOrdenadas} />
                </div>
              </div>
            )}
          </div>

          {/* Botões de exportação */}
          {missasOrdenadas.length > 0 && !carregando && (
            <div className="flex items-center gap-3 px-6 py-4 border-t border-slate-100 flex-shrink-0 flex-wrap">
              <p className="text-xs text-slate-400 mr-auto">Exportar como:</p>

              <button
                onClick={exportarTexto}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">text_snippet</span>
                Texto
              </button>

              <button
                onClick={exportarPDF}
                disabled={exportando === "pdf"}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-60"
                style={{ borderColor: `${WINE}40`, color: WINE, backgroundColor: `${WINE}08` }}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {exportando === "pdf" ? "progress_activity" : "picture_as_pdf"}
                </span>
                {exportando === "pdf" ? "Gerando…" : "PDF"}
              </button>

              <button
                onClick={exportarImagem}
                disabled={exportando === "imagem"}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-colors disabled:opacity-60"
                style={{ backgroundColor: WINE }}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {exportando === "imagem" ? "progress_activity" : "image"}
                </span>
                {exportando === "imagem" ? "Gerando…" : "Imagem"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Date Range Picker sobreposto */}
      {pickerAberto && (
        <DateRangePicker
          dataInicio={dataInicio}
          dataFim={dataFim}
          onChange={(ini, fim) => { setDataInicio(ini); setDataFim(fim); }}
          onClose={() => setPickerAberto(false)}
          onConfirm={() => {}}
        />
      )}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { DayPicker, DateRange } from "react-day-picker";
import { ptBR } from "date-fns/locale";
import "react-day-picker/style.css";

const WINE = "#8B2635";
const GOLD = "#C9973A";

function toISO(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

interface Props {
  dataInicio: string;
  dataFim: string;
  onChange: (inicio: string, fim: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function DateRangePicker({ dataInicio, dataFim, onChange, onClose, onConfirm }: Props) {
  const [range, setRange] = useState<DateRange>({
    from: fromISO(dataInicio),
    to:   fromISO(dataFim),
  });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  function handleSelect(r: DateRange | undefined) {
    if (!r) return;
    setRange(r);
    if (r.from && r.to) onChange(toISO(r.from), toISO(r.to));
  }

  function formatarPeriodo() {
    if (!range.from || !range.to) return "Selecione o período";
    const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" };
    return `${range.from.toLocaleDateString("pt-BR", opts)} → ${range.to.toLocaleDateString("pt-BR", opts)}`;
  }

  const atalhos = [
    { label: "Este mês",  fn: () => { const h = new Date(); const ini = new Date(h.getFullYear(), h.getMonth(), 1); const fim = new Date(h.getFullYear(), h.getMonth() + 1, 0); setRange({ from: ini, to: fim }); onChange(toISO(ini), toISO(fim)); } },
    { label: "Próx. mês", fn: () => { const h = new Date(); const ini = new Date(h.getFullYear(), h.getMonth() + 1, 1); const fim = new Date(h.getFullYear(), h.getMonth() + 2, 0); setRange({ from: ini, to: fim }); onChange(toISO(ini), toISO(fim)); } },
    { label: "30 dias",   fn: () => { const ini = new Date(); const fim = new Date(); fim.setDate(fim.getDate() + 30); setRange({ from: ini, to: fim }); onChange(toISO(ini), toISO(fim)); } },
    { label: "60 dias",   fn: () => { const ini = new Date(); const fim = new Date(); fim.setDate(fim.getDate() + 60); setRange({ from: ini, to: fim }); onChange(toISO(ini), toISO(fim)); } },
  ];

  const daySize = isMobile ? 36 : 38;

  return (
    <div
      className={`fixed inset-0 z-[60] bg-black/40 flex ${isMobile ? "items-end" : "items-center justify-center px-4"}`}
      onClick={onClose}
    >
      <div
        className={`bg-white shadow-2xl overflow-hidden w-full ${
          isMobile
            ? "rounded-t-2xl max-h-[92dvh] flex flex-col"
            : "rounded-2xl max-w-[700px]"
        }`}
        onClick={e => e.stopPropagation()}
      >
        {/* Handle (mobile only) */}
        {isMobile && (
          <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
            <div className="w-10 h-1 rounded-full bg-slate-200" />
          </div>
        )}

        {/* Cabeçalho */}
        <div
          className="px-5 py-3 border-b border-slate-100 flex items-center justify-between flex-shrink-0"
          style={{ backgroundColor: `${WINE}06` }}
        >
          <div>
            <h3 className="font-bold text-slate-800 text-sm" style={{ fontFamily: "'Playfair Display', serif" }}>
              Selecionar Período
            </h3>
            <p className="text-xs font-semibold mt-0.5" style={{ color: WINE }}>
              {formatarPeriodo()}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors text-slate-400">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Calendário */}
        <div className={`${isMobile ? "overflow-y-auto flex-1" : ""} flex justify-center`}>
          <style>{`
            .rdp-root {
              --rdp-accent-color: ${WINE};
              --rdp-accent-background-color: ${WINE}15;
              --rdp-range-middle-background-color: ${WINE}10;
              --rdp-day-height: ${daySize}px;
              --rdp-day-width: ${daySize}px;
              font-family: inherit;
            }
            .rdp-selected .rdp-day_button {
              background-color: ${WINE} !important;
              color: white !important;
              font-weight: 700;
            }
            .rdp-range_start .rdp-day_button,
            .rdp-range_end .rdp-day_button {
              background-color: ${WINE} !important;
              color: white !important;
            }
            .rdp-range_middle .rdp-day_button {
              background-color: ${WINE}18 !important;
              color: ${WINE} !important;
              border-radius: 0 !important;
            }
            .rdp-day_button:hover {
              background-color: ${WINE}20 !important;
            }
            .rdp-caption_label {
              font-weight: 700;
              color: #1e293b;
              text-transform: capitalize;
              font-size: ${isMobile ? "14px" : "15px"};
            }
            .rdp-nav button { color: ${WINE}; }
            .rdp-weekday {
              font-size: 10px;
              font-weight: 700;
              color: #94a3b8;
              text-transform: uppercase;
            }
            .rdp-month_caption { padding-bottom: 6px; }
            .rdp-months { gap: ${isMobile ? "0" : "16px"}; flex-direction: ${isMobile ? "column" : "row"}; }
            .rdp-root { padding: ${isMobile ? "12px 16px" : "12px 16px"}; }
          `}</style>

          <DayPicker
            locale={ptBR}
            mode="range"
            numberOfMonths={isMobile ? 1 : 2}
            selected={range}
            onSelect={handleSelect}
            showOutsideDays={!isMobile}
          />
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 border-t border-slate-100 flex-shrink-0 space-y-3">
          {/* Atalhos */}
          <div className="flex gap-2 flex-wrap">
            {atalhos.map(({ label, fn }) => (
              <button
                key={label}
                onClick={fn}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border hover:shadow-sm flex-1 sm:flex-none text-center"
                style={{ borderColor: `${GOLD}50`, color: GOLD, backgroundColor: `${GOLD}08` }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Confirmar */}
          <button
            onClick={() => { if (range.from && range.to) { onConfirm(); onClose(); } }}
            disabled={!range.from || !range.to}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40 transition-all"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[16px]">check</span>
            Confirmar período
          </button>
        </div>
      </div>
    </div>
  );
}

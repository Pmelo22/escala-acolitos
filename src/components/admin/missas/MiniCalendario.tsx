"use client";

interface Props {
  mes: number;        // 1-12
  ano: number;
  diasComMissa: Set<string>;      // "YYYY-MM-DD" com missa real
  diasComPendente: Set<string>;   // "YYYY-MM-DD" com template não confirmado
  diaSelecionado: string | null;  // "YYYY-MM-DD"
  onDiaSelecionado: (dia: string) => void;
  onNavMes: (delta: number) => void;
}

const WINE = "#8B2635";
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
               "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const DIAS_HDR = ["D","S","T","Q","Q","S","S"];

interface Cell {
  day: number;
  iso: string;
  type: "current" | "prev" | "next";
}

function buildCells(mes: number, ano: number): Cell[] {
  const firstDow   = new Date(ano, mes - 1, 1).getDay();
  const lastDay    = new Date(ano, mes, 0).getDate();
  const prevLastDay = new Date(ano, mes - 1, 0).getDate();
  const prevMes    = mes === 1  ? 12 : mes - 1;
  const prevAno    = mes === 1  ? ano - 1 : ano;
  const nextMes    = mes === 12 ? 1  : mes + 1;
  const nextAno    = mes === 12 ? ano + 1 : ano;
  const pad = (n: number) => String(n).padStart(2, "0");

  const cells: Cell[] = [];

  for (let i = firstDow - 1; i >= 0; i--) {
    const d = prevLastDay - i;
    cells.push({ day: d, iso: `${prevAno}-${pad(prevMes)}-${pad(d)}`, type: "prev" });
  }
  for (let d = 1; d <= lastDay; d++) {
    cells.push({ day: d, iso: `${ano}-${pad(mes)}-${pad(d)}`, type: "current" });
  }
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ day: nextDay, iso: `${nextAno}-${pad(nextMes)}-${pad(nextDay)}`, type: "next" });
    nextDay++;
  }

  return cells;
}

export default function MiniCalendario({
  mes, ano, diasComMissa, diasComPendente, diaSelecionado, onDiaSelecionado, onNavMes,
}: Props) {
  const hoje = (() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  })();

  const cells = buildCells(mes, ano);

  function handleClick(cell: Cell) {
    if (cell.type === "prev")  { onNavMes(-1); onDiaSelecionado(cell.iso); }
    if (cell.type === "next")  { onNavMes(+1); onDiaSelecionado(cell.iso); }
    if (cell.type === "current") onDiaSelecionado(cell.iso);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 select-none">

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={() => onNavMes(-1)}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
        >
          <span className="material-symbols-outlined text-gray-400 text-[18px]">chevron_left</span>
        </button>
        <p className="text-sm font-semibold text-gray-800 tracking-tight">
          {MESES[mes - 1]}{" "}
          <span className="text-gray-400 font-normal">{ano}</span>
        </p>
        <button
          onClick={() => onNavMes(1)}
          className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
        >
          <span className="material-symbols-outlined text-gray-400 text-[18px]">chevron_right</span>
        </button>
      </div>

      {/* Cabeçalho dos dias da semana */}
      <div className="grid grid-cols-7 mb-0.5">
        {DIAS_HDR.map((d, i) => (
          <div key={i} className="text-center text-[10px] font-bold text-gray-400 pb-1">{d}</div>
        ))}
      </div>

      {/* Grade de dias */}
      <div className="grid grid-cols-7">
        {cells.map((cell, i) => {
          const isHoje    = cell.iso === hoje;
          const isSel     = cell.iso === diaSelecionado;
          const isCurrent = cell.type === "current";
          const isNext    = cell.type === "next";
          const isPrev    = cell.type === "prev";
          const isPast    = (isCurrent || isPrev) && cell.iso < hoje;

          const temReal   = diasComMissa.has(cell.iso);
          const temPend   = diasComPendente.has(cell.iso);

          // cor e peso do número
          let numCls: string;
          if (isSel || isHoje)    numCls = "text-white font-bold";
          else if (isPrev)        numCls = "text-gray-300 font-normal";
          else if (isPast)        numCls = "text-gray-400 font-bold";
          else if (isNext)        numCls = "text-gray-400 font-bold";
          else                    numCls = "text-gray-800 font-bold";

          const circleBg = (isSel || isHoje) ? WINE : "transparent";
          const showDots = (temReal || temPend) && !isSel && !isPrev;

          return (
            <div key={i} className="flex flex-col items-center py-0.5">
              <button
                onClick={() => handleClick(cell)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-all
                  ${!isSel && !isHoje ? "hover:bg-slate-100" : ""}
                `}
                style={{ backgroundColor: circleBg }}
              >
                <span className={`text-xs leading-none ${numCls}`}>
                  {cell.day}
                </span>
              </button>

              {/* Indicadores de missa */}
              <div className="h-1.5 flex items-center gap-0.5 mt-0.5">
                {showDots && temReal && (
                  <span className="w-1 h-1 rounded-full bg-green-500 block" />
                )}
                {showDots && temPend && (
                  <span className="w-1 h-1 rounded-full bg-amber-400 block" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legenda */}
      <div className="flex items-center gap-3 mt-2 pt-3 border-t border-slate-100">
        <span className="flex items-center gap-1.5 text-[10px] text-gray-400">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" /> Missa confirmada
        </span>
        <span className="flex items-center gap-1.5 text-[10px] text-gray-400">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" /> Pendente
        </span>
      </div>
    </div>
  );
}

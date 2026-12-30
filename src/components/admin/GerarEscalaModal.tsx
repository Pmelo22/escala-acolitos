"use client";

interface Props {
  dataInicio: string;
  dataFim: string;
  escalasExistentes: number;
  gerando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

const WINE = "#8B2635";

function formatarData(iso: string) {
  const [ano, mes, dia] = iso.split("-");
  const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${dia} ${meses[Number(mes) - 1]} ${ano}`;
}

export default function GerarEscalaModal({
  dataInicio, dataFim, escalasExistentes, gerando, onConfirmar, onCancelar,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
        {/* Ícone */}
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${WINE}15` }}>
            <span className="material-symbols-outlined text-3xl" style={{ color: WINE }}>auto_awesome</span>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-center mb-1" style={{ color: WINE, fontFamily: "'Playfair Display', serif" }}>
          Gerar Escala Automaticamente
        </h2>
        <p className="text-sm text-gray-500 text-center mb-6">Confira os parâmetros antes de gerar</p>

        {/* Período */}
        <div className="bg-gray-50 rounded-xl px-6 py-4 flex items-center justify-between mb-6">
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Data Inicial</p>
            <p className="text-base font-bold text-gray-800 mt-0.5">{formatarData(dataInicio)}</p>
          </div>
          <span className="material-symbols-outlined text-gray-300">arrow_forward</span>
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Data Final</p>
            <p className="text-base font-bold text-gray-800 mt-0.5">{formatarData(dataFim)}</p>
          </div>
        </div>

        {/* Regras */}
        <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-3">Regras de Otimização</p>
        <ul className="space-y-2 mb-5">
          {[
            <>Cada acólito será escalado no máximo <strong>2× no período</strong>.</>,
            <>Afinidade com a <strong>igreja</strong> será priorizada na distribuição.</>,
            <>Disponibilidade, turnos e <strong>restrições</strong> serão respeitados.</>,
            <>Acólitos marcados como <strong>excluídos da geração</strong> são ignorados.</>,
          ].map((rule, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
              <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5" style={{ color: "#C9973A", fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        {/* Aviso escalas existentes */}
        {escalasExistentes > 0 && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-5 text-sm text-amber-800">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5">warning</span>
            <span>Existem <strong>{escalasExistentes}</strong> escala(s) já criadas neste período. Elas serão mantidas.</span>
          </div>
        )}

        {/* Botões */}
        <div className="flex gap-3">
          <button
            onClick={onCancelar}
            disabled={gerando}
            className="flex-1 py-3 text-sm font-semibold text-gray-500 hover:text-gray-700 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirmar}
            disabled={gerando}
            className="flex-1 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[18px]">bolt</span>
            {gerando ? "Gerando..." : "Gerar"}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const MESES = [
  "Janeiro","Fevereiro","Março","Abril","Maio","Junho",
  "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro",
];
const DIAS_SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

interface ProximaEscalaCardProps {
  status: string;
  dataHora: Date;
  igreja: string;
  celebrante?: string;
  funcao?: string;
  equipe?: string;
  onConfirmar?: () => void;
  onInformarAusencia?: () => void;
  onAbrirNoPool?: () => void;
  onTrocaDireta?: () => void;
  onCancelarSubstituicao?: () => void;
  variant?: "featured" | "compact";
}

const STATUS_LABEL: Record<string, string> = {
  CONFIRMADO: "Escalado",
  PRESENTE: "Serviço confirmado",
  PEDINDO_SUBSTITUICAO: "Substituição pedida",
  SUBSTITUIDO: "Substituído",
  FALTOU: "Ausência informada",
  PENDENTE: "Pendente",
};

export function ProximaEscalaCard({
  status,
  dataHora,
  igreja,
  celebrante,
  funcao,
  equipe,
  onConfirmar,
  onInformarAusencia,
  onAbrirNoPool,
  onTrocaDireta,
  onCancelarSubstituicao,
  variant = "featured",
}: ProximaEscalaCardProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const agora = new Date();
  const dia = dataHora.getDate();
  const mes = MESES[dataHora.getMonth()];
  const diaSemana = DIAS_SEMANA[dataHora.getDay()];
  const hora = dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const statusLabel = STATUS_LABEL[status] ?? status;
  const isCompact = variant === "compact";
  const tempoAteEscala = dataHora.getTime() - agora.getTime();
  const missaJaAconteceu = tempoAteEscala < 0;
  const podeConfirmarServico = Boolean(["CONFIRMADO", "PEDINDO_SUBSTITUICAO"].includes(status) && missaJaAconteceu && onConfirmar);
  const podeInformarAusencia = Boolean(["CONFIRMADO", "PEDINDO_SUBSTITUICAO"].includes(status) && missaJaAconteceu && onInformarAusencia);
  const escalaAtribuida = status === "CONFIRMADO" && !missaJaAconteceu;
  const presencaJaConfirmada = status === "PRESENTE";
  const ausenciaInformada = status === "FALTOU";
  const podeSolicitarTroca = status === "CONFIRMADO" && !missaJaAconteceu && onAbrirNoPool && onTrocaDireta;
  const substituicaoEmAberto = status === "PEDINDO_SUBSTITUICAO";

  const styles = isCompact
    ? {
        wrapper: "bg-white rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row border border-slate-100",
        sidebar: "md:w-44 flex-shrink-0 p-4 md:p-5 flex flex-col justify-between relative overflow-hidden",
        badge: "self-start text-[10px] font-bold uppercase tracking-[0.24em] px-2.5 py-1 rounded-full border",
        content: "flex-1 p-4 md:p-5 flex flex-col justify-between",
        grid: "grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3",
        day: "text-5xl font-black text-white leading-none",
        month: "text-lg font-semibold text-white/80 mt-1",
        meta: "text-xs text-white/70 mt-0.5",
        icon: "material-symbols-outlined absolute -bottom-2 -right-2 text-[84px] opacity-10 text-white select-none",
        actions: "mt-5 flex flex-wrap gap-2.5",
        actionButton: "flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-opacity hover:opacity-90",
        secondaryButton: "flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-bold border-2 transition-colors hover:bg-slate-50",
      }
    : {
        wrapper: "bg-white rounded-[1.75rem] shadow-sm overflow-hidden flex flex-col md:flex-row border border-slate-100",
        sidebar: "md:w-52 flex-shrink-0 p-5 md:p-6 flex flex-col justify-between relative overflow-hidden",
        badge: "self-start text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border",
        content: "flex-1 p-5 md:p-6 flex flex-col justify-between",
        grid: "grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4",
        day: "text-5xl lg:text-[3.35rem] font-black text-white leading-none",
        month: "text-xl font-semibold text-white/80 mt-1",
        meta: "text-sm text-white/60 mt-0.5",
        icon: "material-symbols-outlined absolute -bottom-3 -right-3 text-[96px] opacity-10 text-white select-none",
        actions: "mt-7 flex flex-wrap gap-3",
        actionButton: "flex-1 sm:flex-none px-5 py-3 rounded-xl text-sm font-bold shadow-sm transition-opacity hover:opacity-90",
        secondaryButton: "flex-1 sm:flex-none px-5 py-3 rounded-xl text-sm font-bold border-2 transition-colors hover:bg-slate-50",
      };

  return (
    <div className={styles.wrapper}>
      {/* Painel esquerdo — data */}
      <div
        className={styles.sidebar}
        style={{ backgroundColor: WINE }}
      >
        {/* Badge de status */}
        <span
          className={styles.badge}
          style={{ color: GOLD, borderColor: `${GOLD}55`, backgroundColor: `${GOLD}22` }}
        >
          {statusLabel}
        </span>

        {/* Dia / Mês / Horário */}
        <div className={isCompact ? "mt-4" : "mt-5"}>
          <p className={styles.day}>{dia}</p>
          <p className={styles.month}>{mes}</p>
          <p className={styles.meta}>
            {diaSemana}, {hora}
          </p>
        </div>

        {/* Ícone decorativo */}
        <span
          className={styles.icon}
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          celebration
        </span>
      </div>

      {/* Painel direito — detalhes */}
      <div className={styles.content}>
        <div className={styles.grid}>
          {/* Igreja */}
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[20px] mt-0.5" style={{ color: GOLD }}>
              location_on
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Igreja</p>
              <p className="text-sm font-bold text-slate-800 mt-0.5">{igreja}</p>
            </div>
          </div>

          {/* Função */}
          {funcao && (
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] mt-0.5" style={{ color: GOLD }}>
                settings_accessibility
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Função</p>
                <p className="text-sm font-bold mt-0.5" style={{ color: WINE }}>{funcao}</p>
              </div>
            </div>
          )}

          {/* Celebrante */}
          {celebrante && (
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] mt-0.5" style={{ color: GOLD }}>
                person
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Celebrante</p>
                <p className="text-sm font-bold text-slate-800 mt-0.5">{celebrante}</p>
              </div>
            </div>
          )}

          {/* Equipe */}
          {equipe && (
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] mt-0.5" style={{ color: GOLD }}>
                groups
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Equipe</p>
                <p className="text-sm font-bold text-slate-800 mt-0.5">{equipe}</p>
              </div>
            </div>
          )}
        </div>

        {/* Botões */}
        <div className={styles.actions}>
          {podeConfirmarServico && (
            <button
              onClick={onConfirmar}
              className={`${styles.actionButton} text-white`}
              style={{ backgroundColor: "#15803D" }}
            >
              Confirmar que servi
            </button>
          )}
          {podeInformarAusencia && (
            <button
              onClick={onInformarAusencia}
              className={styles.secondaryButton}
              style={{ color: "#B91C1C", borderColor: "#FCA5A5" }}
            >
              Não estive presente
            </button>
          )}
          {escalaAtribuida && (
            <button
              disabled
              className={`${styles.actionButton} text-white opacity-75 cursor-default`}
              style={{ backgroundColor: `${WINE}80` }}
            >
              Escalado
            </button>
          )}
          {presencaJaConfirmada && (
            <button
              disabled
              className={`${styles.actionButton} text-white opacity-60 cursor-default`}
              style={{ backgroundColor: "#15803D" }}
            >
              {status === "PRESENTE" ? "✓ Serviço confirmado" : "✓ Presença Confirmada"}
            </button>
          )}
          {ausenciaInformada && (
            <button
              disabled
              className={`${styles.actionButton} text-white opacity-70 cursor-default`}
              style={{ backgroundColor: "#B91C1C" }}
            >
              Ausência informada
            </button>
          )}
          {substituicaoEmAberto && onCancelarSubstituicao && !missaJaAconteceu && (
            <>
              <button
                disabled
                className={`${styles.actionButton} text-white opacity-75 cursor-default`}
                style={{ backgroundColor: "#CA8A04" }}
              >
                Substituição pedida
              </button>
              <button
                onClick={onCancelarSubstituicao}
                className={styles.secondaryButton}
                style={{ color: WINE, borderColor: `${WINE}40` }}
              >
                Cancelar pedido
              </button>
            </>
          )}
          {podeSolicitarTroca && (
            !menuAberto ? (
              <button
                onClick={() => setMenuAberto(true)}
                className={styles.secondaryButton}
                style={{ color: WINE, borderColor: `${WINE}40` }}
              >
                Não poderei ir
              </button>
            ) : (
              <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-500 mb-1">Como deseja resolver?</p>

                <button
                  onClick={() => {
                    setMenuAberto(false);
                    onAbrirNoPool();
                  }}
                  className="w-full flex items-start gap-3 text-left px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all"
                >
                  <span
                    className="material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0"
                    style={{ color: GOLD }}
                  >
                    group_add
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-800">Abrir no pool</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Qualquer acólito disponível pode assumir a vaga
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setMenuAberto(false);
                    onTrocaDireta();
                  }}
                  className="w-full flex items-start gap-3 text-left px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all"
                >
                  <span
                    className="material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0"
                    style={{ color: WINE }}
                  >
                    swap_horiz
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-800">Pedir troca direta</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Escolha um acólito específico para substituir você
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => setMenuAberto(false)}
                  className="w-full text-xs text-slate-400 hover:text-slate-600 py-1 transition-colors"
                >
                  Cancelar
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

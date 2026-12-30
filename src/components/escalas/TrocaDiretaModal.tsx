"use client";

import { useEffect, useState } from "react";

const WINE = "#8B2635";
const DIAS_ABR = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES_ABR = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

interface Acolito {
  id: string;
  nome: string;
}

interface TrocaDiretaModalProps {
  escalaId: string;
  igrejaNome: string;
  dataHora: Date;
  onClose: () => void;
  onSucesso: () => void;
}

export function TrocaDiretaModal({
  escalaId,
  igrejaNome,
  dataHora,
  onClose,
  onSucesso,
}: TrocaDiretaModalProps) {
  const [acolitos, setAcolitos] = useState<Acolito[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<Acolito | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/usuarios?tipo=acolitos")
      .then((r) => r.json())
      .then((d) => { if (d.sucesso) setAcolitos(d.usuarios); })
      .catch(() => setErro("Não foi possível carregar os acólitos."))
      .finally(() => setCarregando(false));
  }, []);

  const filtrados = acolitos.filter((a) =>
    a.nome.toLowerCase().includes(busca.toLowerCase())
  );

  async function confirmar() {
    if (!selecionado) return;
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "troca-direta",
          escalaOrigemId: escalaId,
          usuarioSubstitutoId: selecionado.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.erro ?? "Erro ao enviar pedido");
      onSucesso();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao enviar pedido.");
      setEnviando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden"
        style={{ maxHeight: "85dvh" }}>

        {/* Cabeçalho */}
        <div className="p-5 border-b border-slate-100 flex-shrink-0">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pedir troca direta</h2>
              <p className="text-xs text-slate-400 mt-0.5">Escolha quem deve substituir você</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
            >
              <span className="material-symbols-outlined text-[20px] text-slate-400">close</span>
            </button>
          </div>

          {/* Badge da missa */}
          <div className="flex items-center gap-3 bg-slate-50 rounded-xl p-3">
            <div className="w-11 rounded-xl overflow-hidden border border-slate-200 flex-shrink-0 text-center">
              <div
                className="text-white text-[9px] font-bold py-0.5"
                style={{ backgroundColor: WINE }}
              >
                {DIAS_ABR[dataHora.getDay()]}
              </div>
              <div className="py-1">
                <p className="text-base font-bold text-slate-900 leading-none">{dataHora.getDate()}</p>
                <p className="text-[9px] text-slate-400">{MESES_ABR[dataHora.getMonth()]}</p>
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-800 truncate">{igrejaNome}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
          </div>
        </div>

        {/* Conteúdo: seleção ou confirmação */}
        {!selecionado ? (
          <>
            {/* Busca */}
            <div className="px-5 pt-4 pb-2 flex-shrink-0">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Buscar acólito..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  autoFocus
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-transparent focus:ring-2"
                  style={{ "--tw-ring-color": `${WINE}55` } as React.CSSProperties}
                />
              </div>
            </div>

            {/* Lista */}
            <div className="overflow-y-auto flex-1 px-5 pb-5">
              {carregando ? (
                <div className="py-10 flex justify-center">
                  <span className="material-symbols-outlined animate-spin text-3xl" style={{ color: WINE }}>
                    progress_activity
                  </span>
                </div>
              ) : erro ? (
                <p className="text-sm text-red-600 text-center py-6">{erro}</p>
              ) : filtrados.length === 0 ? (
                <div className="py-10 text-center">
                  <span className="material-symbols-outlined text-4xl text-slate-200">person_search</span>
                  <p className="text-sm text-slate-400 mt-2">Nenhum acólito encontrado</p>
                </div>
              ) : (
                <div className="space-y-1 mt-2">
                  {filtrados.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setSelecionado(a)}
                      className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
                    >
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                        style={{ backgroundColor: WINE }}
                      >
                        {a.nome.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm font-medium text-slate-800 flex-1 truncate">{a.nome}</span>
                      <span className="material-symbols-outlined text-[18px] text-slate-300">chevron_right</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Confirmação */
          <div className="p-5 flex flex-col gap-4 flex-shrink-0">
            {/* Acólito selecionado */}
            <div className="flex items-center gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0"
                style={{ backgroundColor: WINE }}
              >
                {selecionado.nome.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Acólito escolhido</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{selecionado.nome}</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Um pedido será enviado para <strong>{selecionado.nome}</strong>. Ele(a) verá
              o pedido na página de Vagas e poderá aceitar ou recusar.
            </p>

            {erro && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {erro}
              </div>
            )}

            <div className="flex gap-3 mt-1">
              <button
                onClick={confirmar}
                disabled={enviando}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition-opacity hover:opacity-90"
                style={{ backgroundColor: WINE }}
              >
                {enviando
                  ? <span className="flex items-center justify-center gap-2">
                      <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                      Enviando...
                    </span>
                  : "Confirmar pedido"}
              </button>
              <button
                onClick={() => setSelecionado(null)}
                disabled={enviando}
                className="flex-1 py-3 rounded-xl text-sm font-bold border-2 transition-colors hover:bg-slate-50 disabled:opacity-50"
                style={{ color: WINE, borderColor: `${WINE}40` }}
              >
                Voltar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

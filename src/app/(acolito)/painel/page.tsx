"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { cacheGet, cacheSet, cacheInvalidate } from "@/lib/cache";
import { StatCard } from "@/components/painel/StatCard";
import { ProximaEscalaCard } from "@/components/painel/ProximaEscalaCard";
import { TrocaDiretaModal } from "@/components/escalas/TrocaDiretaModal";
import { useToast } from "@/components/Toast";
import { getApiErrorMessage } from "@/lib/api-error";

const WINE = "#8B2635";
const GOLD = "#C9973A";

function LiveClock() {
  const [hora, setHora] = useState("");

  useEffect(() => {
    function tick() {
      setHora(
        new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (!hora) return null;

  return (
    <span
      className="hidden lg:block tabular-nums font-black text-slate-900 select-none"
      style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2.6rem", lineHeight: 1 }}
    >
      {hora}
    </span>
  );
}

interface Escala {
  id: string;
  status: string;
  missa: {
    id: string;
    data_hora: string;
    vagas_minimas: number;
    igreja: { nome: string; localizacao: string | null };
    instrucoes: Array<{ conteudo: string; frei: { nome: string } }>;
  };
  funcoes: Array<{ funcao: { nome: string } }>;
}

interface Substituicao {
  id: string;
  status: string;
  escala_origem: { id: string };
}

export default function PainelPage() {
  const { data: session } = useSession();
  const { showToast } = useToast();
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [substituicoes, setSubstituicoes] = useState<Substituicao[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataLabel, setDataLabel] = useState("");
  const [trocaModal, setTrocaModal] = useState<Escala | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const usuarioId = session?.user?.id;
  const primeiroNome = session?.user?.name?.split(" ")[0] ?? "Acólito";
  const agora = new Date();

  useEffect(() => {
    const hoje = new Date();
    const fmt = hoje.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    setDataLabel(fmt.charAt(0).toUpperCase() + fmt.slice(1));
  }, []);

  async function carregarEscalas(force = false) {
    if (!usuarioId) return;
    const key = `escalas_${usuarioId}`;
    if (!force) {
      const cached = cacheGet<Escala[]>(key);
      if (cached) { setEscalas(cached); setLoading(false); return; }
    }
    const r = await fetch("/api/escalas?tipo=minhas");
    if (!r.ok) throw new Error("Erro ao carregar escalas");
    const d = await r.json();
    if (d.sucesso) { setEscalas(d.escalas); cacheSet(key, d.escalas); }
  }

  async function carregarSubstituicoes(force = false) {
    if (!usuarioId) return;
    const key = `substituicoes_${usuarioId}`;
    if (!force) {
      const cached = cacheGet<Substituicao[]>(key);
      if (cached) { setSubstituicoes(cached); return; }
    }
    const r = await fetch("/api/substituicoes");
    if (!r.ok) throw new Error("Erro ao carregar substituições");
    const d = await r.json();
    if (d.sucesso) {
      const ativas = (d.substituicoes as Substituicao[]).filter((sub) => !["CONCLUIDA", "CANCELADA"].includes(sub.status));
      setSubstituicoes(ativas);
      cacheSet(key, ativas);
    }
  }

  useEffect(() => {
    if (!usuarioId) {
      // Sessão carregada mas sem id válido — token JWT corrompido/legado
      if (session && session.user && !usuarioId) {
        setError("__SESSION_INVALID__");
        setLoading(false);
      }
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    Promise.all([carregarEscalas(), carregarSubstituicoes()])
      .catch(() => setError("Não foi possível carregar as escalas."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioId, session]);

  const substituicoesPorEscala = new Map(substituicoes.map((sub) => [sub.escala_origem.id, sub]));

  const escalasPendentesServico = escalas
    .filter((e) =>
      ["CONFIRMADO", "PEDINDO_SUBSTITUICAO"].includes(e.status) &&
      new Date(e.missa.data_hora).getTime() < agora.getTime()
    )
    .sort((a, b) => new Date(b.missa.data_hora).getTime() - new Date(a.missa.data_hora).getTime());

  // Todas as futuras, incluindo pedidos de substituição (visibilidade completa)
  const todasFuturas = escalas
    .filter((e) => new Date(e.missa.data_hora).getTime() >= agora.getTime())
    .sort((a, b) => new Date(a.missa.data_hora).getTime() - new Date(b.missa.data_hora).getTime());

  const escalasVisiveis = [...escalasPendentesServico, ...todasFuturas];
  const escalaEmDestaque = escalasVisiveis[0] ?? null;
  const outrasEscalas = escalasVisiveis.filter((e) => e.id !== escalaEmDestaque?.id);

  const totalMes = escalas.length;
  const confirmadas = escalas.filter((e) => e.status === "PRESENTE").length;
  const totalSubstituicoesPendentes = escalas.filter((e) => e.status === "PEDINDO_SUBSTITUICAO").length;

  function exibirMensagem(msg: string) {
    setMensagem(msg);
    setTimeout(() => setMensagem(null), 5000);
  }

  async function handleConfirmar(escalaId: string) {
    if (!usuarioId) return;
    try {
      const res = await fetch("/api/escalas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ escalaId, novoStatus: "PRESENTE" }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível confirmar a presença."));
      }
      cacheInvalidate(`escalas_${usuarioId}`);
      await Promise.all([carregarEscalas(true), carregarSubstituicoes(true)]);
      showToast("Serviço confirmado com sucesso!", "success");
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível confirmar que você serviu.";
      showToast(mensagemErro, "danger");
    }
  }

  async function handleAbrirNoPool(escalaId: string) {
    if (!usuarioId) return;
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "solicitar", escalaOrigemId: escalaId }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível abrir a vaga no pool."));
      }
      cacheInvalidate(`escalas_${usuarioId}`);
      cacheInvalidate(`substituicoes_${usuarioId}`);
      await Promise.all([carregarEscalas(true), carregarSubstituicoes(true)]);
      exibirMensagem("Vaga aberta no pool! Outros acólitos poderão assumir.");
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível abrir a vaga no pool.";
      showToast(mensagemErro, "danger");
    }
  }

  function handleTrocaSucesso() {
    setTrocaModal(null);
    if (usuarioId) {
      cacheInvalidate(`escalas_${usuarioId}`);
      cacheInvalidate(`substituicoes_${usuarioId}`);
      Promise.all([carregarEscalas(true), carregarSubstituicoes(true)]);
    }
    exibirMensagem("Pedido de troca enviado! Aguardando resposta do acólito.");
    showToast("Pedido de troca enviado! Aguardando resposta do acólito.", "success");
  }

  async function handleCancelarSubstituicao(substituicaoId: string) {
    if (!usuarioId) return;
    try {
      const res = await fetch("/api/substituicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "cancelar", substituicaoId }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível cancelar o pedido de substituição."));
      }
      cacheInvalidate(`escalas_${usuarioId}`);
      cacheInvalidate(`substituicoes_${usuarioId}`);
      await Promise.all([carregarEscalas(true), carregarSubstituicoes(true)]);
      showToast("Pedido de substituição cancelado. A escala voltou para você.", "success");
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível cancelar o pedido de substituição.";
      showToast(mensagemErro, "danger");
    }
  }

  async function handleInformarAusencia(escalaId: string) {
    if (!usuarioId) return;
    try {
      const res = await fetch("/api/escalas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ escalaId, novoStatus: "FALTOU" }),
      });
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, "Não foi possível registrar sua ausência."));
      }
      cacheInvalidate(`escalas_${usuarioId}`);
      await Promise.all([carregarEscalas(true), carregarSubstituicoes(true)]);
      showToast("Ausência informada. O coordenador poderá revisar isso no histórico.", "success");
    } catch (error) {
      const mensagemErro = error instanceof Error ? error.message : "Não foi possível registrar sua ausência.";
      showToast(mensagemErro, "danger");
    }
  }

  return (
    <div className="px-5 py-6 lg:px-10 lg:py-8 pb-24 lg:pb-10 max-w-5xl mx-auto w-full">

      {/* Cabeçalho */}
      <header className="flex items-start justify-between mb-8">
        <div>
          <h1
            className="text-3xl lg:text-4xl font-black text-slate-900"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Olá, {primeiroNome}!
          </h1>
          {dataLabel && (
            <p className="text-sm font-medium mt-1" style={{ color: WINE }}>
              {dataLabel}
            </p>
          )}
        </div>
        <LiveClock />
      </header>

      {/* Sessão inválida — pede para o usuário fazer logout */}
      {error === "__SESSION_INVALID__" && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-amber-600 text-[22px] flex-shrink-0 mt-0.5"
                  style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
            <div>
              <p className="text-sm font-bold text-amber-800">Sessão desatualizada</p>
              <p className="text-sm text-amber-700 mt-0.5">
                Sua sessão precisa ser renovada para carregar suas escalas.
                Faça logout e entre novamente.
              </p>
              <button
                onClick={() => import("next-auth/react").then(m => m.signOut({ callbackUrl: "/login" }))}
                className="mt-3 flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all"
                style={{ backgroundColor: "#92400E" }}
              >
                <span className="material-symbols-outlined text-[16px]">logout</span>
                Fazer logout agora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Erro genérico */}
      {error && error !== "__SESSION_INVALID__" && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Feedback */}
      {mensagem && (
        <div
          className="flex items-center gap-2 rounded-xl px-4 py-3 mb-6 text-sm font-medium"
          style={{ backgroundColor: `${WINE}10`, color: WINE }}
        >
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          {mensagem}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatCard
          label="Total do Mês"
          value={loading ? 0 : totalMes}
          icon="event_note"
          borderColor={GOLD}
          iconBg={`${GOLD}18`}
          iconColor={GOLD}
        />
        <StatCard
          label="Servidas"
          value={loading ? 0 : confirmadas}
          icon="check_circle"
          borderColor={WINE}
          iconBg={`${WINE}12`}
          iconColor={WINE}
        />
        <StatCard
          label="Substituições"
          value={loading ? 0 : totalSubstituicoesPendentes}
          icon="swap_horiz"
          borderColor="#94A3B8"
          iconBg="#F1F5F9"
          iconColor="#64748B"
        />
      </div>

      {/* Minhas escalas */}
      <section className="mb-6">
        <h2
          className="text-xl lg:text-2xl font-black text-slate-900 flex items-center gap-2 mb-4"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ color: GOLD, fontVariationSettings: "'FILL' 1" }}
          >
            star
          </span>
          Minhas Escalas
          {!loading && escalasVisiveis.length > 0 && (
            <span
              className="text-sm font-bold px-2 py-0.5 rounded-full"
              style={{ backgroundColor: `${GOLD}20`, color: GOLD }}
            >
              {escalasVisiveis.length}
            </span>
          )}
        </h2>

        {!loading && escalasPendentesServico.length > 0 && (
          <p className="text-sm text-slate-500 mb-4">
            As missas já realizadas ficam aqui até você confirmar que serviu ou informar ausência. Depois disso, elas seguem para o histórico correto.
          </p>
        )}

        {!loading && escalasPendentesServico.length === 0 && escalasVisiveis.length > 0 && (
          <p className="text-sm text-slate-500 mb-4">
            Sua próxima escala fica em destaque, e as demais seguem o mesmo padrão em versão compacta.
          </p>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="bg-white rounded-[1.75rem] h-44 flex items-center justify-center shadow-sm border border-slate-100">
              <span className="material-symbols-outlined text-3xl animate-spin" style={{ color: WINE }}>
                progress_activity
              </span>
            </div>
            <div className="bg-white rounded-2xl h-32 shadow-sm border border-slate-100 animate-pulse" />
          </div>
        ) : escalaEmDestaque ? (
          <div className="space-y-4">
            <ProximaEscalaCard
              status={escalaEmDestaque.status}
              dataHora={new Date(escalaEmDestaque.missa.data_hora)}
              igreja={escalaEmDestaque.missa.igreja.nome}
              celebrante={escalaEmDestaque.missa.instrucoes[0]?.frei.nome}
              funcao={escalaEmDestaque.funcoes[0]?.funcao.nome}
              onConfirmar={() => handleConfirmar(escalaEmDestaque.id)}
              onInformarAusencia={() => handleInformarAusencia(escalaEmDestaque.id)}
              onAbrirNoPool={() => handleAbrirNoPool(escalaEmDestaque.id)}
              onCancelarSubstituicao={() => {
                const sub = substituicoesPorEscala.get(escalaEmDestaque.id);
                if (sub) return handleCancelarSubstituicao(sub.id);
              }}
              onTrocaDireta={() => setTrocaModal(escalaEmDestaque)}
            />

            {outrasEscalas.length > 0 && (
              <div className="space-y-4">
                {outrasEscalas.map((escala) => (
                  <ProximaEscalaCard
                    key={escala.id}
                    variant="compact"
                    status={escala.status}
                    dataHora={new Date(escala.missa.data_hora)}
                    igreja={escala.missa.igreja.nome}
                    celebrante={escala.missa.instrucoes[0]?.frei.nome}
                    funcao={escala.funcoes[0]?.funcao.nome}
                    onConfirmar={() => handleConfirmar(escala.id)}
                    onInformarAusencia={() => handleInformarAusencia(escala.id)}
                    onAbrirNoPool={() => handleAbrirNoPool(escala.id)}
                    onCancelarSubstituicao={() => {
                      const sub = substituicoesPorEscala.get(escala.id);
                      if (sub) return handleCancelarSubstituicao(sub.id);
                    }}
                    onTrocaDireta={() => setTrocaModal(escala)}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-10 text-center shadow-sm border border-slate-100">
            <span className="material-symbols-outlined text-5xl text-slate-200">event_busy</span>
            <p className="text-slate-400 mt-3 text-sm">Não há escalas futuras no momento</p>
          </div>
        )}
      </section>

      {/* Footer desktop */}
      <footer className="hidden lg:block mt-10 pt-6 border-t border-slate-200/60 text-center">
        <p className="text-xs text-slate-400">
          © 2025 Sistema de Escalas de Acólitos — Paróquia Santo Antônio
        </p>
        <p className="text-xs text-slate-300 mt-1">
          <span className="cursor-pointer hover:text-slate-400 transition-colors">Termos de Uso</span>
          {" · "}
          <span className="cursor-pointer hover:text-slate-400 transition-colors">Suporte</span>
        </p>
      </footer>

      {/* Modal de troca direta */}
      {trocaModal && (
        <TrocaDiretaModal
          escalaId={trocaModal.id}
          igrejaNome={trocaModal.missa.igreja.nome}
          dataHora={new Date(trocaModal.missa.data_hora)}
          onClose={() => setTrocaModal(null)}
          onSucesso={handleTrocaSucesso}
        />
      )}
    </div>
  );
}

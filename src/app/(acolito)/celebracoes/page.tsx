"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { cacheGet, cacheSet } from "@/lib/cache";
import { formatarNomeAcolito as formatarNome } from "@/lib/format-nome";

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  vagas_minimas: number;
  escala_incompleta: boolean;
  igreja_nome: string;
  igreja_foto_url?: string | null;
  frei_nome: string | null;
  escalas: Array<{
    id: string;
    status: string;
    usuario_nome: string | null;
    foto_url?: string | null;
    funcoes?: string[];
  }>;
  instrucoes: Array<{ conteudo: string }>;
}

interface EscalaHistorico {
  id: string;
  status: string;
  missa: {
    id: string;
    data_hora: string;
    tipo: string;
    descricao: string | null;
    igreja: { nome: string; localizacao: string | null };
    instrucoes: Array<{ conteudo: string; frei: { nome: string } }>;
  };
  funcoes: Array<{ funcao: { nome: string } }>;
}

interface Funcao { id: string; nome: string }

// ─── Constantes ───────────────────────────────────────────────────────────────
const WINE = "#8B2635";
const GOLD = "#C9973A";

const CHURCH_IMAGE_MAP: { keywords: string[]; file: string }[] = [
  { keywords: ["conceição", "conceicao"], file: "conceicao.png" },
  { keywords: ["galvão", "galvao", "frei galvão"], file: "frei-galvao.png" },
  { keywords: ["perpétuo", "perpetuo", "socorro"], file: "perpetuo-socorro.png" },
  { keywords: ["trindade", "santíssima", "santissima"], file: "santissima-trindade.png" },
  { keywords: ["santo antônio", "santo antonio", "matriz"], file: "santo-antonio-matriz.png" },
  { keywords: ["paz", "senhora"], file: "senhora-paz.png" },
];

const STATUS_BADGE: Record<string, { label: string; bg: string; cor: string; icon: string }> = {
  PRESENTE:     { label: "Serviu",       bg: "#DCFCE7", cor: "#166534", icon: "check_circle"   },
  FALTOU:       { label: "Faltou",       bg: "#FEE2E2", cor: "#991B1B", icon: "cancel"          },
  CONFIRMADO:   { label: "Escalado",     bg: "#E0E7FF", cor: "#4338CA", icon: "schedule"        },
  SUBSTITUIDO:  { label: "Substituído",  bg: "#F1F5F9", cor: "#475569", icon: "swap_horiz"      },
  PEDINDO_SUBSTITUICAO: { label: "Substituição", bg: "#FEF3C7", cor: "#92400E", icon: "pending" },
};

const STATUS_CONTEST: Record<string, { label: string; bg: string; cor: string }> = {
  PENDENTE:  { label: "Contestação pendente", bg: "#FEF3C7", cor: "#92400E" },
  APROVADA:  { label: "Contestação aprovada", bg: "#DCFCE7", cor: "#166534" },
  REJEITADA: { label: "Contestação rejeitada",bg: "#FEE2E2", cor: "#991B1B" },
};

const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const POR_PAGINA = 3;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getChurchImage(nome: string): string | null {
  const lower = nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const entry of CHURCH_IMAGE_MAP) {
    if (entry.keywords.some(kw => lower.includes(kw.normalize("NFD").replace(/[̀-ͯ]/g, "")))) {
      return `/assets/igrejas/${entry.file}`;
    }
  }
  return null;
}

function formatarData(dataHora: string) {
  const d = new Date(dataHora);
  return {
    data: `${String(d.getDate()).padStart(2, "0")} de ${MESES[d.getMonth()]}`,
    hora: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
  };
}


function iniciaisDoNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0][0]?.toUpperCase() ?? "?";
  return `${partes[0][0] ?? ""}${partes[partes.length - 1][0] ?? ""}`.toUpperCase();
}

function normalizarNomeFuncao(nome: string) {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/°/g, "").trim().toLowerCase();
}

function ordemFuncao(nome: string) {
  const n = normalizarNomeFuncao(nome);
  if (n.includes("cerimoniario 1")) return 1;
  if (n.includes("cerimoniario 2")) return 2;
  return 99;
}

// ─── Card de missa futura ─────────────────────────────────────────────────────
function MissaCard({ missa, priority }: { missa: Missa; priority?: boolean }) {
  // Prefere a foto enviada (igrejas cadastradas inline); cai para o mapa estático
  const imgSrc = missa.igreja_foto_url || getChurchImage(missa.igreja_nome ?? "");
  const { data, hora } = formatarData(missa.data_hora);
  const instrucao = missa.instrucoes[0] ?? null;
  const incompleta = missa.escala_incompleta && missa.escalas.length < missa.vagas_minimas;

  const acolitos = missa.escalas.map(e => ({
    nome: e.usuario_nome ?? "—",
    foto_url: e.foto_url ?? null,
    funcoes: e.funcoes ?? [],
  })).sort((a, b) => {
    const oA = ordemFuncao(a.funcoes[0] ?? "");
    const oB = ordemFuncao(b.funcoes[0] ?? "");
    if (oA !== oB) return oA - oB;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col md:flex-row">
      <div
        className="w-full md:w-44 lg:w-56 h-44 md:h-auto relative flex-shrink-0"
        style={imgSrc ? undefined : { background: "linear-gradient(135deg, #2d1b1b 0%, #8B2635 100%)" }}
      >
        {imgSrc ? (
          <img src={imgSrc} alt={missa.igreja_nome} className="absolute inset-0 w-full h-full object-cover"
            loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} />
        ) : (
          <span className="material-symbols-outlined absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[52px] text-white/30 select-none"
            style={{ fontVariationSettings: "'FILL' 1" }}>church</span>
        )}
        <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-black/50 via-transparent to-transparent" />
        {missa.tipo === "ESPECIAL" && (
          <span className="absolute top-3 left-3 bg-[#C9973A] text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">Especial</span>
        )}
        {incompleta && (
          <span className="absolute top-3 right-3 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">Incompleta</span>
        )}
      </div>
      <div className="flex-1 p-4 lg:p-5 min-w-0">
        <div className="mb-3">
          <p className="text-lg font-bold text-gray-900">{data} — {hora}</p>
          <div className="flex items-center gap-1 text-sm text-gray-500 mt-0.5">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>location_on</span>
            {missa.igreja_nome}
          </div>
          {missa.frei_nome && (
            <div className="flex items-center gap-1 text-sm font-semibold mt-0.5" style={{ color: WINE }}>
              <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1", color: GOLD }}>auto_awesome</span>
              Celebrante: {missa.frei_nome}
            </div>
          )}
          {missa.descricao && <p className="text-xs text-gray-400 mt-1 italic">{missa.descricao}</p>}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: GOLD }}>Corpo de Acólitos</p>
            {acolitos.length === 0 ? (
              <p className="text-xs text-gray-400 italic">Nenhum acólito escalado</p>
            ) : (
              <div className="space-y-2">
                {acolitos.map((a, i) => {
                  const funcoesTexto = a.funcoes.filter(f => f !== "—").join(", ");
                  return (
                    <div key={i} className="flex items-center gap-3 rounded-xl border border-slate-50 px-3 py-2">
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-[#8B2635] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                        {a.foto_url ? <img src={a.foto_url} alt={a.nome} className="w-full h-full object-cover" /> : <span className="text-[10px] font-bold">{iniciaisDoNome(a.nome)}</span>}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{formatarNome(a.nome)}</p>
                        {funcoesTexto && <p className="text-[11px] font-medium truncate" style={{ color: WINE }}>{funcoesTexto}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {instrucao && (
            <div className="border-l-2 border-[#C9973A]/40 pl-3">
              <p className="text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: WINE }}>Orientações Litúrgicas</p>
              <p className="text-xs text-gray-600 italic leading-relaxed">&ldquo;{instrucao.conteudo}&rdquo;</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Modal de contestação ─────────────────────────────────────────────────────
function ModalContestacao({
  missaId, dataHora, igrejaNome, funcoes, onClose, onEnviado,
}: {
  missaId: string; dataHora: string; igrejaNome: string;
  funcoes: Funcao[]; onClose: () => void; onEnviado: () => void;
}) {
  const [funcaoId, setFuncaoId] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function enviar() {
    if (!funcaoId) { setErro("Selecione a função que você exerceu."); return; }
    if (!mensagem.trim()) { setErro("A observação é obrigatória."); return; }
    setEnviando(true);
    setErro("");
    try {
      const r = await fetch("/api/contestacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missaId, funcaoId: funcaoId || null, mensagem: mensagem.trim() }),
      });
      const d = await r.json();
      if (!r.ok) { setErro(d.erro ?? "Erro ao enviar"); return; }
      onEnviado();
    } finally {
      setEnviando(false);
    }
  }

  const dt = new Date(dataHora);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-7 space-y-4">
        <div className="flex justify-center">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${WINE}12` }}>
            <span className="material-symbols-outlined text-2xl" style={{ color: WINE, fontVariationSettings: "'FILL' 1" }}>flag</span>
          </div>
        </div>
        <h2 className="text-xl font-bold text-center" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
          Contestar Participação
        </h2>
        <p className="text-sm text-center text-slate-500">
          {igrejaNome} — {dt.toLocaleDateString("pt-BR")} às {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
        </p>

        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800">
          Use este formulário se você serviu nesta missa mas não está registrado corretamente. O coordenador irá verificar e aprovar.
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Função que exerceu <span className="text-red-400">*</span>
          </label>
          <select
            value={funcaoId}
            onChange={e => { setFuncaoId(e.target.value); if (erro) setErro(""); }}
            className="w-full px-3 py-2.5 border rounded-xl text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] transition-colors"
            style={{ borderColor: (!funcaoId && erro) ? "#ef4444" : "#e2e8f0" }}
          >
            <option value="">Selecionar função...</option>
            {funcoes.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Observação <span className="text-red-400">*</span>
          </label>
          <textarea
            value={mensagem}
            onChange={e => { setMensagem(e.target.value); if (erro) setErro(""); }}
            rows={3}
            placeholder="Explique por que está contestando sua participação nesta missa..."
            className="w-full px-3 py-2.5 border rounded-xl text-sm bg-slate-50 focus:outline-none resize-none transition-colors"
            style={{ borderColor: erro ? "#ef4444" : "#e2e8f0" }}
          />
          {erro && <p className="text-xs text-red-500 mt-1">{erro}</p>}
        </div>

        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-500 hover:bg-slate-50">
            Cancelar
          </button>
          <button
            onClick={enviar}
            disabled={enviando}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: WINE }}
          >
            {enviando ? "Enviando..." : "Enviar Contestação"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Aba Histórico ────────────────────────────────────────────────────────────
function AbaHistorico() {
  const [missas, setMissas] = useState<Missa[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [loading, setLoading] = useState(true);
  // missaId → { escalaId, status } do usuário logado nessa missa
  const [minhasEscalas, setMinhasEscalas] = useState<Record<string, { escalaId: string; status: string }>>({});
  // missaId → status da contestação (via escalaId como ponte)
  const [contestacoes, setContestacoes] = useState<Record<string, string>>({});
  // escalaId → missaId (para reverter mapa de contestações)
  const [escalaParaMissa, setEscalaParaMissa] = useState<Record<string, string>>({});
  const [modalInfo, setModalInfo] = useState<{ missaId: string; dataHora: string; igrejaNome: string } | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const hoje = new Date();
      // Pode cruzar meses — busca mês atual e anterior
      const m1 = hoje.getMonth() + 1;
      const a1 = hoje.getFullYear();
      const m2 = m1 === 1 ? 12 : m1 - 1;
      const a2 = m1 === 1 ? a1 - 1 : a1;
      const limite = Date.now() - 30 * 24 * 60 * 60 * 1000;

      const [rM1, rM2, rEscalas, rFuncoes, rContest] = await Promise.all([
        fetch(`/api/missas?mes=${m1}&ano=${a1}`).then(r => r.json()),
        fetch(`/api/missas?mes=${m2}&ano=${a2}`).then(r => r.json()),
        fetch("/api/escalas?tipo=minhas").then(r => r.json()),
        fetch("/api/funcoes").then(r => r.json()),
        fetch("/api/contestacoes").then(r => r.json()),
      ]);

      // Todas as missas dos 2 meses, filtradas para os últimos 30 dias
      const todasMissas: Missa[] = [
        ...(rM1.sucesso ? rM1.missas : []),
        ...(rM2.sucesso ? rM2.missas : []),
      ].filter(m => {
        const dt = new Date(m.data_hora).getTime();
        return dt >= limite && dt < Date.now();
      }).sort((a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime());

      setMissas(todasMissas);

      // Mapa missaId → { escalaId, status } do usuário
      if (rEscalas.sucesso) {
        const mapaEscalas: Record<string, { escalaId: string; status: string }> = {};
        const mapaEscalaMissa: Record<string, string> = {};
        for (const e of rEscalas.escalas ?? []) {
          const missaId = e.missa?.id ?? "";
          if (missaId) {
            mapaEscalas[missaId] = { escalaId: e.id, status: e.status };
            mapaEscalaMissa[e.id] = missaId;
          }
        }
        setMinhasEscalas(mapaEscalas);
        setEscalaParaMissa(mapaEscalaMissa);

        // Mapa missaId → status da contestação (para lookup rápido na UI)
        if (rContest.sucesso) {
          const mapaContest: Record<string, string> = {};
          for (const c of rContest.contestacoes ?? []) {
            const missaIdDoContest = mapaEscalaMissa[c.escala_id];
            if (missaIdDoContest) mapaContest[missaIdDoContest] = c.status;
          }
          setContestacoes(mapaContest);
        }
      } else if (rContest.sucesso) {
        // fallback se escalas não retornaram
        const mapaContest: Record<string, string> = {};
        for (const c of rContest.contestacoes ?? []) {
          mapaContest[c.escala_id] = c.status; // fallback por escalaId
        }
        setContestacoes(mapaContest);
      }

      if (rFuncoes.sucesso) setFuncoes(rFuncoes.funcoes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
      </div>
    );
  }

  if (missas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-12 text-center">
        <span className="material-symbols-outlined text-5xl text-slate-200">history</span>
        <p className="text-slate-400 mt-3 text-sm font-medium">Nenhuma celebração no último mês</p>
      </div>
    );
  }

  return (
    <>
      <p className="text-sm text-slate-500 mb-5">
        Celebrações dos últimos 30 dias. Caso tenha servido e não esteja registrado, use <strong>Contestar participação</strong>.
      </p>

      <div className="space-y-4">
        {missas.map(missa => {
          const minhaEscala = minhasEscalas[missa.id];
          const statusCfg = minhaEscala ? (STATUS_BADGE[minhaEscala.status] ?? STATUS_BADGE.CONFIRMADO) : null;
          const contestStatus = contestacoes[missa.id];
          const contestCfg = contestStatus ? STATUS_CONTEST[contestStatus as keyof typeof STATUS_CONTEST] : null;
          // Pode contestar qualquer missa dos últimos 30 dias, a menos que já tenha contestação ativa
          const podeContestar = !contestStatus || contestStatus === "REJEITADA";

          return (
            <div key={missa.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              {/* Card igual ao das próximas celebrações */}
              <MissaCard missa={missa} />

              {/* Faixa de participação do usuário + contestação */}
              <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-between gap-3 flex-wrap"
                   style={{ backgroundColor: minhaEscala ? `${WINE}04` : "#f8fafc" }}>
                <div className="flex items-center gap-2">
                  {statusCfg ? (
                    <span className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
                          style={{ backgroundColor: statusCfg.bg, color: statusCfg.cor }}>
                      <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                        {statusCfg.icon}
                      </span>
                      Minha participação: {statusCfg.label}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 italic">Você não estava escalado nesta missa</span>
                  )}
                  {contestCfg && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: contestCfg.bg, color: contestCfg.cor }}>
                      {contestCfg.label}
                    </span>
                  )}
                </div>

                {podeContestar && (
                  <button
                    onClick={() => setModalInfo({
                      missaId: missa.id,
                      dataHora: missa.data_hora,
                      igrejaNome: missa.igreja_nome,
                    })}
                    className="flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl transition-all flex-shrink-0"
                    style={{ backgroundColor: `${WINE}10`, color: WINE }}
                  >
                    <span className="material-symbols-outlined text-[15px]">flag</span>
                    Contestar participação
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalInfo && (
        <ModalContestacao
          missaId={modalInfo.missaId}
          dataHora={modalInfo.dataHora}
          igrejaNome={modalInfo.igrejaNome}
          funcoes={funcoes}
          onClose={() => setModalInfo(null)}
          onEnviado={() => { setModalInfo(null); carregar(); }}
        />
      )}
    </>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function MissasPage() {
  const [aba, setAba] = useState<"celebracoes" | "historico">("celebracoes");
  const [todasMissas, setTodasMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMais, setLoadingMais] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const ultimoMesBuscado = useRef({ mes: new Date().getMonth() + 1, ano: new Date().getFullYear() });

  const buscarMes = useCallback(async (mes: number, ano: number): Promise<Missa[]> => {
    const key = `missas_${ano}_${mes}`;
    const cached = cacheGet<Missa[]>(key);
    if (cached) return cached;
    const r = await fetch(`/api/missas?mes=${mes}&ano=${ano}`);
    if (!r.ok) throw new Error();
    const d = await r.json();
    if (!d.sucesso) throw new Error();
    const agora = new Date();
    const resultado = (d.missas as Missa[]).filter(m => new Date(m.data_hora) > agora);
    cacheSet(key, resultado);
    return resultado;
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const hoje = new Date();
        const m1 = hoje.getMonth() + 1;
        const a1 = hoje.getFullYear();
        const m2 = m1 === 12 ? 1 : m1 + 1;
        const a2 = m1 === 12 ? a1 + 1 : a1;
        const [mes1, mes2] = await Promise.all([buscarMes(m1, a1), buscarMes(m2, a2)]);
        const combinadas = [...mes1, ...mes2].sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime());
        setTodasMissas(combinadas);
        ultimoMesBuscado.current = { mes: m2, ano: a2 };
      } catch {
        setError("Não foi possível carregar as missas.");
      } finally {
        setLoading(false);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function carregarProximoMes() {
    setLoadingMais(true);
    try {
      let { mes, ano } = ultimoMesBuscado.current;
      mes = mes === 12 ? 1 : mes + 1;
      ano = mes === 1 ? ano + 1 : ano;
      const novas = await buscarMes(mes, ano);
      ultimoMesBuscado.current = { mes, ano };
      setTodasMissas(prev => [...prev, ...novas].sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime()));
    } finally {
      setLoadingMais(false);
    }
  }

  const inicio = pagina * POR_PAGINA;
  const visiveis = todasMissas.slice(inicio, inicio + POR_PAGINA);
  const temAnterior = pagina > 0;
  const temProxima = inicio + POR_PAGINA < todasMissas.length;

  async function irParaProxima() {
    if ((pagina + 1) * POR_PAGINA + POR_PAGINA > todasMissas.length) await carregarProximoMes();
    setPagina(p => p + 1);
  }

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-4xl mx-auto">
      {/* Cabeçalho com abas */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-4" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
          Celebrações
        </h1>

        {/* Abas: Celebrações | Histórico */}
        <div className="flex gap-2">
          <button
            onClick={() => setAba("celebracoes")}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
            style={aba === "celebracoes"
              ? { backgroundColor: WINE, color: "#fff" }
              : { backgroundColor: "#f1f5f9", color: "#64748b" }}
          >
            <span className="material-symbols-outlined text-[16px]">event_upcoming</span>
            Próximas
          </button>
          <button
            onClick={() => setAba("historico")}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
            style={aba === "historico"
              ? { backgroundColor: WINE, color: "#fff" }
              : { backgroundColor: "#f1f5f9", color: "#64748b" }}
          >
            <span className="material-symbols-outlined text-[16px]">history</span>
            Histórico
          </button>
        </div>
      </div>

      {/* ── ABA: Próximas Celebrações ──────────────────────────────────── */}
      {aba === "celebracoes" && (
        <>
          {loading && (
            <div className="flex flex-col items-center py-16 text-gray-400 gap-2">
              <span className="material-symbols-outlined text-4xl animate-spin">progress_activity</span>
              <p className="text-sm">Carregando celebrações...</p>
            </div>
          )}

          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error}</div>
          )}

          {!loading && !error && todasMissas.length === 0 && (
            <div className="flex flex-col items-center py-16 text-gray-400 gap-2">
              <span className="material-symbols-outlined text-5xl" style={{ fontVariationSettings: "'FILL' 1" }}>church</span>
              <p className="text-sm">Nenhuma celebração agendada nos próximos dias</p>
            </div>
          )}

          {!loading && !error && visiveis.length > 0 && (
            <>
              <div className="space-y-4 mb-6">
                {visiveis.map((missa, idx) => (
                  <MissaCard key={missa.id} missa={missa} priority={idx === 0} />
                ))}
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  onClick={() => setPagina(p => Math.max(0, p - 1))}
                  disabled={!temAnterior}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-gray-600 bg-white hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <span className="material-symbols-outlined text-base">chevron_left</span>
                  Anteriores
                </button>
                <span className="text-xs text-gray-400 font-medium">
                  {pagina + 1} / {Math.ceil(todasMissas.length / POR_PAGINA)}
                </span>
                <button
                  onClick={irParaProxima}
                  disabled={!temProxima && !loadingMais}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
                >
                  {loadingMais
                    ? <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                    : <><span>Ver próximas</span><span className="material-symbols-outlined text-base">chevron_right</span></>
                  }
                </button>
              </div>
            </>
          )}
        </>
      )}

      {/* ── ABA: Histórico (últimos 30 dias) ──────────────────────────── */}
      {aba === "historico" && <AbaHistorico />}
    </div>
  );
}

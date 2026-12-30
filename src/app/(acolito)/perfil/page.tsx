"use client";

import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { useUser } from "@/context/UserContext";

const WINE = "#8B2635";
const GOLD = "#C9973A";

// ── Tipos do histórico ────────────────────────────────────────────────────────
type TipoEvento = "serviu" | "faltou" | "substituiu" | "substituido";
interface Evento {
  tipo: TipoEvento;
  data: string;
  igreja: string;
  descricao: string;
  pontos: number;
  funcoes?: string[];
}

const EVENTO_CONFIG: Record<TipoEvento, { icon: string; cor: string; bg: string; label: string }> = {
  serviu:     { icon: "check_circle",   cor: "#16A34A", bg: "#F0FDF4", label: "Serviu"        },
  faltou:     { icon: "cancel",         cor: "#DC2626", bg: "#FEF2F2", label: "Faltou"         },
  substituiu: { icon: "swap_horiz",     cor: GOLD,      bg: "#FFFBEB", label: "Substituiu"     },
  substituido:{ icon: "person_off",     cor: "#64748B", bg: "#F8FAFC", label: "Substituído"    },
};

function formatarDataEvento(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

// ── Componente de histórico ───────────────────────────────────────────────────
function HistoricoSection() {
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<TipoEvento | "todos">("todos");

  useEffect(() => {
    fetch("/api/historico")
      .then(r => r.json())
      .then(d => {
        if (d.sucesso) { setEventos(d.eventos); }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtrados = filtro === "todos" ? eventos : eventos.filter(e => e.tipo === filtro);

  return (
    <div className="mt-6 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      {/* Cabeçalho */}
      <div className="px-6 py-5 border-b border-slate-100">
        <h2 className="text-lg font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
          Meu Histórico
        </h2>
        <p className="text-xs text-gray-400 mt-0.5">Suas celebrações, substituições e faltas</p>
      </div>

      {/* Filtros */}
      <div className="px-6 py-3 border-b border-slate-50 flex gap-2 overflow-x-auto">
        {([
          { valor: "todos",      label: "Todos"       },
          { valor: "serviu",     label: "Serviços"    },
          { valor: "substituiu", label: "Substituições" },
          { valor: "faltou",     label: "Faltas"      },
        ] as const).map(({ valor, label }) => (
          <button
            key={valor}
            onClick={() => setFiltro(valor)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap flex-shrink-0"
            style={filtro === valor
              ? { backgroundColor: WINE, color: "#fff" }
              : { backgroundColor: "#f1f5f9", color: "#64748b" }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Lista */}
      <div className="divide-y divide-slate-50 max-h-[480px] overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-10">
            <span className="material-symbols-outlined text-3xl animate-spin" style={{ color: WINE }}>
              progress_activity
            </span>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="py-12 text-center">
            <span className="material-symbols-outlined text-4xl text-slate-200">history</span>
            <p className="text-slate-400 text-sm mt-2">Nenhum registro encontrado</p>
          </div>
        ) : filtrados.map((e, i) => {
          const cfg = EVENTO_CONFIG[e.tipo];
          return (
            <div key={i} className="flex items-start gap-3 px-6 py-3.5">
              {/* Ícone */}
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                style={{ backgroundColor: cfg.bg }}
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  style={{ color: cfg.cor, fontVariationSettings: "'FILL' 1" }}
                >
                  {cfg.icon}
                </span>
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800">{e.igreja}</p>
                <p className="text-xs text-slate-400 mt-0.5">{formatarDataEvento(e.data)}</p>
                <p className="text-xs text-slate-500 mt-0.5">{e.descricao}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatarTelefone(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 3) return `(${digits.slice(0,2)}) ${digits.slice(2)}`;
  if (digits.length <= 7) return `(${digits.slice(0,2)}) ${digits.slice(2,3)} ${digits.slice(3)}`;
  if (digits.length <= 11) {
    return `(${digits.slice(0,2)}) ${digits.slice(2,3)} ${digits.slice(3,7)}-${digits.slice(7)}`;
  }
  return raw;
}

function comprimirImagem(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const MAX = 256;
      const scale = Math.min(MAX / img.width, MAX / img.height, 1);
      const w = Math.round(img.width  * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width  = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

export default function PerfilPage() {
  const { data: session, update } = useSession();
  const { usuario, refresh: refreshUser } = useUser();

  const [nome, setNome] = useState(session?.user?.name ?? "");
  const [telefone, setTelefone] = useState("");
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [fotoBase64, setFotoBase64] = useState<string | null>(null);
  const fotoInputRef = useRef<HTMLInputElement>(null);

  // Sincroniza com o contexto quando o usuário carregar
  useEffect(() => {
    if (!usuario) return;
    setNome(usuario.nome ?? session?.user?.name ?? "");
    setTelefone(usuario.telefone ? formatarTelefone(usuario.telefone) : "");
    if (usuario.foto_url) setFotoPreview(usuario.foto_url);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario]);

  // Senha
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);

  // UI
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ texto: string; tipo: "sucesso" | "erro" } | null>(null);


  async function handleFotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await comprimirImagem(file);
      setFotoPreview(base64);
      setFotoBase64(base64);
    } catch {
      setToast({ texto: "Não foi possível processar a imagem.", tipo: "erro" });
    }
  }

  function handleDescartar() {
    setNome(usuario?.nome ?? session?.user?.name ?? "");
    setTelefone(usuario?.telefone ? formatarTelefone(usuario.telefone) : "");
    if (usuario?.foto_url) setFotoPreview(usuario.foto_url);
    setSenhaAtual("");
    setNovaSenha("");
    setConfirmarSenha("");
    setFotoBase64(null);
    setToast(null);
  }

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    setToast(null);

    if (novaSenha && novaSenha !== confirmarSenha) {
      setToast({ texto: "As senhas não coincidem.", tipo: "erro" });
      return;
    }
    if (novaSenha && novaSenha.length < 8) {
      setToast({ texto: "A nova senha deve ter ao menos 8 caracteres.", tipo: "erro" });
      return;
    }

    if (!nome.trim()) {
      setToast({ texto: "O nome não pode estar vazio.", tipo: "erro" });
      return;
    }

    setLoading(true);

    try {
      // 1. Upload da foto separadamente
      if (fotoBase64) {
        const rf = await fetch("/api/usuarios/foto", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fotoUrl: fotoBase64 }),
        });
        const df = await rf.json();
        if (!df.sucesso) {
          setToast({ texto: df.erro ?? "Erro ao salvar foto.", tipo: "erro" });
          setLoading(false);
          return;
        }
        setFotoBase64(null);
      }

      // 2. Atualiza nome / telefone / senha
      const body: Record<string, string> = { nome: nome.trim() };
      if (telefone) body.telefone = telefone;
      if (novaSenha) { body.senhaAtual = senhaAtual; body.novaSenha = novaSenha; }

      const r = await fetch("/api/usuarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (d.sucesso) {
        setToast({ texto: "Perfil atualizado com sucesso.", tipo: "sucesso" });
        await update({ name: nome });
        refreshUser();
        setSenhaAtual("");
        setNovaSenha("");
        setConfirmarSenha("");
      } else {
        setToast({ texto: d.erro ?? "Erro ao atualizar.", tipo: "erro" });
      }
    } catch {
      setToast({ texto: "Erro de conexão. Tente novamente.", tipo: "erro" });
    } finally {
      setLoading(false);
    }
  }

  // Iniciais para avatar fallback
  const iniciais = (nome || session?.user?.name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-3xl mx-auto">
      {/* Cabeçalho */}
      <div className="mb-6">
        <h1
          className="text-3xl font-bold"
          style={{ fontFamily: "'Playfair Display', serif", color: WINE }}
        >
          Meu Perfil
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Gerencie suas informações e credenciais de acesso.
        </p>
      </div>

      <form onSubmit={handleSalvar}>
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">

          {/* ── Foto ─────────────────────────────────────────────────────── */}
          <div className="flex flex-col items-center pt-8 pb-6 border-b border-slate-100">
            <button
              type="button"
              onClick={() => fotoInputRef.current?.click()}
              className="relative group focus:outline-none"
            >
              {fotoPreview ? (
                <img
                  src={fotoPreview}
                  alt="Foto de perfil"
                  className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md group-hover:opacity-80 transition-opacity"
                />
              ) : (
                <div
                  className="w-24 h-24 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-md group-hover:opacity-80 transition-opacity"
                  style={{ backgroundColor: WINE }}
                >
                  {iniciais}
                </div>
              )}
              {/* Overlay câmera */}
              <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <span className="material-symbols-outlined text-white text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                  photo_camera
                </span>
              </div>
            </button>
            <input
              ref={fotoInputRef}
              type="file"
              accept="image/png, image/jpeg"
              className="hidden"
              onChange={handleFotoChange}
            />
            <button
              type="button"
              onClick={() => fotoInputRef.current?.click()}
              className="mt-3 text-sm font-semibold hover:underline transition-all"
              style={{ color: WINE }}
            >
              Alterar Foto
            </button>
            <p className="text-xs text-gray-400 mt-0.5">PNG, JPG até 5MB</p>
          </div>

          {/* ── Informações Pessoais ─────────────────────────────────────── */}
          <div className="px-6 py-6 border-b border-slate-100">
            <h2
              className="text-lg font-bold mb-5"
              style={{ fontFamily: "'Playfair Display', serif", color: WINE }}
            >
              Informações Pessoais
            </h2>

            {/* Nome */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Nome Completo
              </label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none transition-all"
                style={{ ["--tw-ring-color" as string]: WINE }}
                onFocus={(e) => (e.currentTarget.style.borderColor = WINE)}
                onBlur={(e) => (e.currentTarget.style.borderColor = "")}
              />
            </div>

            {/* E-mail + WhatsApp */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* E-mail readonly */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  E-mail <span className="text-gray-400 font-normal">(Apenas Leitura)</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    value={session?.user?.email ?? ""}
                    disabled
                    className="w-full pl-4 pr-10 py-2.5 border border-slate-200 rounded-xl text-sm bg-slate-50 text-gray-400 cursor-not-allowed"
                  />
                  <span
                    className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-base text-gray-300"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    lock
                  </span>
                </div>
              </div>

              {/* WhatsApp */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  WhatsApp
                </label>
                <div className="flex">
                  <span className="flex items-center px-3 border border-r-0 border-slate-200 rounded-l-xl bg-slate-50 text-sm text-gray-500 font-medium select-none">
                    +55
                  </span>
                  <input
                    type="tel"
                    value={telefone}
                    onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
                    placeholder="(12) 9 3456-7890"
                    className="flex-1 px-3 py-2.5 border border-slate-200 rounded-r-xl text-sm bg-white focus:outline-none transition-all"
                    onFocus={(e) => (e.currentTarget.style.borderColor = WINE)}
                    onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ── Troca de Senha ───────────────────────────────────────────── */}
          <div className="px-6 py-6">
            <div className="flex items-center justify-between mb-5">
              <h2
                className="text-lg font-bold"
                style={{ fontFamily: "'Playfair Display', serif", color: WINE }}
              >
                Troca de Senha
              </h2>
              <button
                type="button"
                onClick={() => setMostrarSenha((v) => !v)}
                className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                title={mostrarSenha ? "Ocultar campos de senha" : "Alterar senha"}
              >
                <span
                  className="material-symbols-outlined text-xl"
                  style={{ color: WINE, fontVariationSettings: mostrarSenha ? "'FILL' 1" : "'FILL' 0" }}
                >
                  shield
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Senha Atual
                </label>
                <input
                  type={mostrarSenha ? "text" : "password"}
                  value={senhaAtual}
                  onChange={(e) => setSenhaAtual(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none transition-all"
                  onFocus={(e) => (e.currentTarget.style.borderColor = WINE)}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Nova Senha
                </label>
                <input
                  type={mostrarSenha ? "text" : "password"}
                  value={novaSenha}
                  onChange={(e) => setNovaSenha(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  minLength={8}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none transition-all"
                  onFocus={(e) => (e.currentTarget.style.borderColor = WINE)}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Confirmar Nova Senha
                </label>
                <input
                  type={mostrarSenha ? "text" : "password"}
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  placeholder="Repita a nova senha"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none transition-all"
                  onFocus={(e) => {
                    const cor = confirmarSenha && confirmarSenha !== novaSenha ? "#ef4444" : WINE;
                    e.currentTarget.style.borderColor = cor;
                  }}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                />
                {confirmarSenha && confirmarSenha !== novaSenha && (
                  <p className="text-xs text-red-500 mt-1">As senhas não coincidem</p>
                )}
              </div>
            </div>
          </div>

          {/* ── Toast inline ─────────────────────────────────────────────── */}
          {toast && (
            <div
              className={`mx-6 mb-4 px-4 py-3 rounded-xl text-sm flex items-center gap-2 ${
                toast.tipo === "sucesso"
                  ? "bg-green-50 text-green-700 border border-green-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              <span
                className="material-symbols-outlined text-base"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {toast.tipo === "sucesso" ? "check_circle" : "error"}
              </span>
              {toast.texto}
            </div>
          )}

          {/* ── Botões ───────────────────────────────────────────────────── */}
          <div className="px-6 pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={handleDescartar}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50 transition-all"
              style={{ color: WINE, borderColor: `${WINE}40` }}
            >
              Descartar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: WINE,
                borderBottom: `3px solid ${GOLD}`,
              }}
            >
              {loading ? (
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base animate-spin">
                    progress_activity
                  </span>
                  Salvando...
                </span>
              ) : (
                "Salvar Alterações"
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Histórico de ações */}
      <HistoricoSection />
    </div>
  );
}

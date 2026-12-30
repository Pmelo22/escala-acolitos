"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AdminGuard from "@/components/admin/AdminGuard";
import { cacheGet, cacheSet, cacheInvalidate } from "@/lib/cache";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  perfil: string;
  ativo: boolean;
  excluir_geracao_auto: boolean;
}

const PERFIL_LABEL: Record<string, string> = {
  ACOLITO:     "Acólito",
  COORDENADOR: "Acólito Coordenador",
  COORDENADOR_VISITANTE: "Coordenador",
  FREI:        "Frei",
  ADMIN:       "Acólito Admin",
};

const PERFIL_COLOR: Record<string, string> = {
  ACOLITO:     "#E0F2FE",
  COORDENADOR: "#FEF3C7",
  COORDENADOR_VISITANTE: "#FDE68A",
  FREI:        "#F3E8FF",
  ADMIN:       "#FFE4E6",
};

const PERFIL_TEXT: Record<string, string> = {
  ACOLITO:     "#0369A1",
  COORDENADOR: "#92400E",
  COORDENADOR_VISITANTE: "#854D0E",
  FREI:        "#6B21A8",
  ADMIN:       "#9F1239",
};

function Iniciais({ nome }: { nome: string }) {
  const ini = nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div
      className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
      style={{ backgroundColor: WINE }}
    >
      {ini}
    </div>
  );
}

export default function AdminUsuariosPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.perfil === "ADMIN";

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [novoPerfil, setNovoPerfil] = useState("ACOLITO");
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [linkConvite, setLinkConvite] = useState("");

  async function reload(force = false) {
    try {
      if (!force) {
        const cached = cacheGet<Usuario[]>("admin_usuarios");
        if (cached) { setUsuarios(cached); setLoading(false); return; }
      }
      const r = await fetch("/api/usuarios");
      if (!r.ok) throw new Error();
      const d = await r.json();
      if (d.sucesso) { setUsuarios(d.usuarios); cacheSet("admin_usuarios", d.usuarios); }
    } catch {
      setErro("Erro ao carregar usuários.");
    }
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    setMensagem("");
    setErro("");
    setLinkConvite("");
    try {
      const r = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: novoNome, email: novoEmail, perfil: novoPerfil }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setMensagem(
          d.emailEnviado
            ? "✅ Usuário criado e convite enviado por e-mail."
            : d.emailFallbackEnviado
              ? "⚠️ Não foi possível enviar direto para o convidado (limite do Resend). O link chegará no SEU e-mail — encaminhe para o convidado."
              : "⚠️ E-mail não pôde ser enviado. Copie o link abaixo e envie manualmente."
        );
        setNovoNome(""); setNovoEmail("");
        setLinkConvite(d.link ?? "");
        cacheInvalidate("admin_usuarios");
        await reload(true);
      } else {
        setErro(d.erro ?? "Erro ao criar usuário.");
      }
    } catch {
      setErro("Erro ao criar usuário.");
    } finally {
      setCriando(false);
    }
  }

  async function toggleExcluirGeracaoAuto(id: string, atual: boolean) {
    try {
      const r = await fetch("/api/usuarios", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, excluirGeracaoAuto: !atual }),
      });
      if (!r.ok) throw new Error();
      cacheInvalidate("admin_usuarios");
      await reload(true);
    } catch {
      setErro("Erro ao atualizar configuração.");
    }
  }

  async function excluir(id: string) {
    if (!confirm("Excluir este usuário permanentemente? Esta ação não pode ser desfeita.")) return;
    try {
      const r = await fetch(`/api/usuarios?id=${id}`, { method: "DELETE" });
      if (!r.ok) { setErro("Erro ao excluir usuário."); return; }
      cacheInvalidate("admin_usuarios");
      await reload(true);
    } catch {
      setErro("Erro ao excluir usuário.");
    }
  }

  const filtrados = usuarios.filter((u) =>
    u.nome.toLowerCase().includes(busca.toLowerCase()) ||
    u.email.toLowerCase().includes(busca.toLowerCase())
  );
  const ativos = usuarios.filter((u) => u.ativo).length;

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-5xl mx-auto">
        {/* Cabeçalho */}
        <div className="mb-6">
          <h1
            className="text-3xl font-bold"
            style={{ fontFamily: "'Playfair Display', serif", color: WINE }}
          >
            Controle de Usuários
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie os membros do ministério</p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
          {[
            { label: "Total de Membros", value: usuarios.length, color: WINE },
            { label: "Usuários Ativos", value: ativos, color: "#16A34A" },
            { label: "Inativos", value: usuarios.length - ativos, color: GOLD },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${s.color}` }}>
              <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">{s.label}</p>
              <p className="text-3xl font-bold mt-1" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Lista */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-gray-800">Usuários</h2>
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span className="material-symbols-outlined text-gray-400 text-[18px]">search</span>
              <input
                type="text"
                placeholder="Filtrar por nome..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="bg-transparent text-sm outline-none w-24 sm:w-36 placeholder-gray-400"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : filtrados.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhum usuário encontrado</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {filtrados.map((u) => (
                <div key={u.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                  <Iniciais nome={u.nome} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{u.nome}</p>
                    <p className="text-xs text-gray-400 truncate">{u.email}</p>
                  </div>
                  <span
                    className="hidden sm:inline text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: PERFIL_COLOR[u.perfil] ?? "#F1F5F9", color: PERFIL_TEXT[u.perfil] ?? "#475569" }}
                  >
                    {PERFIL_LABEL[u.perfil] ?? u.perfil}
                  </span>
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: u.ativo ? "#DCFCE7" : "#FEE2E2", color: u.ativo ? "#166534" : "#991B1B" }}
                  >
                    {u.ativo ? "Ativo" : "Inativo"}
                  </span>
                  {["ACOLITO", "COORDENADOR", "ADMIN"].includes(u.perfil) && (
                    <button
                      onClick={() => toggleExcluirGeracaoAuto(u.id, u.excluir_geracao_auto)}
                      title={u.excluir_geracao_auto ? "Incluir na geração automática" : "Excluir da geração automática"}
                      className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors"
                      style={
                        u.excluir_geracao_auto
                          ? { backgroundColor: "#FEE2E2", color: "#991B1B" }
                          : { backgroundColor: "#F1F5F9", color: "#94A3B8" }
                      }
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {u.excluir_geracao_auto ? "person_off" : "person"}
                      </span>
                    </button>
                  )}
                  <button
                    onClick={() => excluir(u.id)}
                    className="text-xs font-medium text-red-500 hover:text-red-700 transition-colors ml-1"
                  >
                    Excluir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Formulário adicionar */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h2 className="font-semibold text-gray-800 mb-1">Adicionar Novo Usuário</h2>
          <p className="text-xs text-gray-400 uppercase tracking-widest mb-4">Convide novos membros para a equipe</p>
          <form onSubmit={criarUsuario} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              required
              placeholder="Ex: Pedro Oliveira"
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] transition-colors"
            />
            <input
              type="email"
              value={novoEmail}
              onChange={(e) => setNovoEmail(e.target.value)}
              required
              placeholder="exemplo@email.com"
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] transition-colors"
            />
            <select
              value={novoPerfil}
              onChange={(e) => setNovoPerfil(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635] transition-colors"
            >
              <option value="ACOLITO">Acólito</option>
              <option value="FREI">Frei</option>
              {isAdmin && (
                <>
                  <option value="COORDENADOR">Acólito Coordenador</option>
                  <option value="COORDENADOR_VISITANTE">Coordenador</option>
                </>
              )}
            </select>
            <button
              type="submit"
              disabled={criando}
              className="sm:col-span-3 flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-60 transition-all"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              {criando ? "Criando..." : "Criar Usuário"}
            </button>
          </form>
          {mensagem && <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2 mt-3">{mensagem}</p>}
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}

          {linkConvite && (
            <div className="mt-4 rounded-xl border-2 border-amber-200 bg-amber-50 px-4 py-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="material-symbols-outlined text-amber-600 text-[18px]">link</span>
                <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
                  Link de convite — guarde ou copie agora
                </p>
              </div>
              <p className="text-xs text-amber-700 mb-3">
                Envie este link para o convidado via WhatsApp ou e-mail. Expira em 48h.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center bg-white rounded-lg border border-amber-200 px-3 py-2">
                <a
                  href={linkConvite}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-[#8B2635] break-all underline underline-offset-2 flex-1"
                >
                  {linkConvite}
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(linkConvite);
                    setMensagem("✅ Link copiado para a área de transferência.");
                  }}
                  className="sm:ml-2 flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-lg text-white flex-shrink-0 transition-colors"
                  style={{ backgroundColor: WINE }}
                >
                  <span className="material-symbols-outlined text-[14px]">content_copy</span>
                  Copiar link
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  );
}

# Admin Area Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar a área administrativa (6 páginas de gestão) ao portal único, com navegação condicional por perfil e redesign no sistema wine/gold.

**Architecture:** As páginas de `/coordenador/*` migram para `(acolito)/admin/*`, herdando o layout existente (Sidebar + BottomNav). O Sidebar e o BottomNav ganham uma seção "Administração" condicional visível apenas para `coordenador` e `admin`. Cada página admin recebe um guard de acesso e é redesenhada no design system wine `#8B2635` / dourado `#C9973A` / creme `#FAF6F0`.

**Tech Stack:** Next.js 15 App Router, `next-auth` (useSession), Tailwind CSS, Material Symbols Outlined, Supabase JS SDK, TypeScript

---

## Chunk 1: Migração de rotas e guard de acesso

### Task 1: Criar guard de acesso para páginas admin

**Files:**
- Create: `src/components/admin/AdminGuard.tsx`

- [ ] **Step 1: Criar o componente AdminGuard**

```tsx
// src/components/admin/AdminGuard.tsx
"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const ADMIN_PERFIS = ["coordenador", "admin", "COORDENADOR", "ADMIN"];

export default function AdminGuard({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (!session || !ADMIN_PERFIS.includes(session.user?.perfil as string)) {
      router.replace("/dashboard");
    }
  }, [session, status, router]);

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center h-full py-24">
        <span className="material-symbols-outlined text-4xl animate-spin text-[#8B2635]">
          progress_activity
        </span>
      </div>
    );
  }

  if (!session || !ADMIN_PERFIS.includes(session.user?.perfil as string)) {
    return null;
  }

  return <>{children}</>;
}
```

- [ ] **Step 2: Verificar que o arquivo foi criado corretamente**

```bash
cat src/components/admin/AdminGuard.tsx
```

---

### Task 2: Criar as páginas admin como stubs (para validar routing)

**Files:**
- Create: `src/app/(acolito)/admin/usuarios/page.tsx`
- Create: `src/app/(acolito)/admin/missas/page.tsx`
- Create: `src/app/(acolito)/admin/escalas/page.tsx`
- Create: `src/app/(acolito)/admin/igrejas/page.tsx`
- Create: `src/app/(acolito)/admin/substituicoes/page.tsx`
- Create: `src/app/(acolito)/admin/funcoes/page.tsx`

- [ ] **Step 1: Criar os 6 stubs (serão redesenhados nas tasks posteriores)**

Para cada arquivo, criar um stub mínimo que apenas renderiza o AdminGuard com um placeholder. Exemplo para `usuarios/page.tsx`:

```tsx
// src/app/(acolito)/admin/usuarios/page.tsx
import AdminGuard from "@/components/admin/AdminGuard";
export default function AdminUsuariosPage() {
  return <AdminGuard><p className="p-8">Usuários — em breve</p></AdminGuard>;
}
```

Criar os outros 5 com o mesmo padrão, trocando "Usuários" pelo nome da página.

- [ ] **Step 2: Confirmar que as rotas existem**

```bash
ls src/app/\(acolito\)/admin/
# Esperado: escalas  funcoes  igrejas  missas  substituicoes  usuarios
```

---

### Task 3: Remover o grupo (coordenador) antigo

**Files:**
- Delete: `src/app/(coordenador)/` (todo o diretório)
- Delete: `src/components/CoordSidebar.tsx` (se existir)

- [ ] **Step 1: Verificar existência do CoordSidebar**

```bash
ls src/components/CoordSidebar.tsx 2>/dev/null && echo "EXISTE" || echo "NAO EXISTE"
```

- [ ] **Step 2: Remover o grupo coordenador**

```bash
rm -rf src/app/\(coordenador\)
rm -f src/components/CoordSidebar.tsx
```

- [ ] **Step 3: Verificar que não quebrou o build**

```bash
npm run build 2>&1 | tail -20
```

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor: migrate coordinator routes to (acolito)/admin and add AdminGuard"
```

---

## Chunk 2: Navegação condicional (Sidebar + BottomNav)

### Task 4: Atualizar Sidebar com seção Administração

**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Reescrever o Sidebar com seção admin condicional**

Substituir o conteúdo completo de `src/components/Sidebar.tsx`:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const NAV_ITEMS = [
  { href: "/dashboard",       label: "Painel",         icon: "dashboard" },
  { href: "/missas",          label: "Missas",         icon: "calendar_month" },
  { href: "/vagas",           label: "Vagas",          icon: "person_add" },
  { href: "/disponibilidade", label: "Disponibilidade",icon: "schedule" },
  { href: "/perfil",          label: "Perfil",         icon: "account_circle" },
];

const ADMIN_NAV_ITEMS = [
  { href: "/admin/usuarios",      label: "Usuários",       icon: "group" },
  { href: "/admin/missas",        label: "Missas",         icon: "church" },
  { href: "/admin/escalas",       label: "Escalas",        icon: "event_note" },
  { href: "/admin/igrejas",       label: "Igrejas",        icon: "domain" },
  { href: "/admin/substituicoes", label: "Substituições",  icon: "swap_horiz" },
  { href: "/admin/funcoes",       label: "Funções",        icon: "stars" },
];

const ADMIN_PERFIS = ["coordenador", "admin", "COORDENADOR", "ADMIN"];

function NavLink({ href, label, icon, pathname }: {
  href: string; label: string; icon: string; pathname: string;
}) {
  const isActive = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-150"
      style={
        isActive
          ? { backgroundColor: `${WINE}12`, color: WINE, borderLeft: `3px solid ${WINE}`, paddingLeft: "13px" }
          : { color: "#6B7280", borderLeft: "3px solid transparent", paddingLeft: "13px" }
      }
    >
      <span
        className="material-symbols-outlined text-[22px] flex-shrink-0"
        style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
      >
        {icon}
      </span>
      <span className={`text-sm ${isActive ? "font-bold" : "font-medium"}`}>{label}</span>
    </Link>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const isLoading = status === "loading";
  const nome = session?.user?.name ?? (isLoading ? "..." : "Acólito");
  const perfil = session?.user?.perfil as string | undefined;
  const isAdmin = perfil ? ADMIN_PERFIS.includes(perfil) : false;
  const iniciais = isLoading
    ? "..."
    : nome.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase() || "?";

  return (
    <aside className="hidden lg:flex fixed left-0 top-0 h-screen w-[270px] bg-white border-r border-slate-100 flex-col z-50">
      {/* Logo */}
      <div className="flex flex-col items-center pt-9 pb-7 px-6 border-b border-slate-100">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
          style={{ backgroundColor: WINE }}
        >
          <span className="material-symbols-outlined text-white text-3xl">church</span>
        </div>
        <p
          className="text-lg font-bold leading-tight"
          style={{ color: WINE, fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Sistema Angelis Dei
        </p>
      </div>

      {/* Navegação */}
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.href} {...item} pathname={pathname} />
        ))}

        {/* Seção Administração — só para coordenador/admin */}
        {isAdmin && (
          <>
            <div className="pt-4 pb-1 px-4">
              <p
                className="text-[10px] font-bold tracking-widest uppercase"
                style={{ color: GOLD }}
              >
                Administração
              </p>
            </div>
            {ADMIN_NAV_ITEMS.map((item) => (
              <NavLink key={item.href} {...item} pathname={pathname} />
            ))}
          </>
        )}
      </nav>

      {/* Usuário */}
      <div className="p-4 border-t border-slate-100">
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors text-left"
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
            style={{ backgroundColor: WINE }}
          >
            {iniciais}
          </div>
          <div className="overflow-hidden flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">{nome}</p>
            <p className="text-xs text-slate-400">Sair da conta</p>
          </div>
          <span className="material-symbols-outlined text-slate-300 text-[18px]">logout</span>
        </button>
      </div>
    </aside>
  );
}
```

- [ ] **Step 2: Verificar que o Sidebar renderiza sem erros TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

---

### Task 5: Atualizar BottomNav com item Admin (mobile)

**Files:**
- Modify: `src/components/BottomNav.tsx`

- [ ] **Step 1: Reescrever BottomNav com item admin condicional**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

const WINE = "#8B2635";
const ADMIN_PERFIS = ["coordenador", "admin", "COORDENADOR", "ADMIN"];

const BASE_ITEMS = [
  { href: "/dashboard",       label: "Painel",         icon: "dashboard" },
  { href: "/vagas",           label: "Vagas",          icon: "person_add" },
  { href: "/disponibilidade", label: "Disponibilidade",icon: "schedule" },
  { href: "/perfil",          label: "Perfil",         icon: "account_circle" },
];

const ADMIN_ITEM = { href: "/admin/usuarios", label: "Admin", icon: "admin_panel_settings" };

export default function BottomNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const perfil = session?.user?.perfil as string | undefined;
  const isAdmin = perfil ? ADMIN_PERFIS.includes(perfil) : false;

  const items = isAdmin ? [...BASE_ITEMS, ADMIN_ITEM] : BASE_ITEMS;

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-100 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="flex items-stretch justify-around h-16 max-w-md mx-auto">
        {items.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href.replace("/usuarios", ""));
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center justify-center gap-0.5 flex-1 transition-colors duration-150"
              style={{ color: isActive ? WINE : "#9CA3AF" }}
            >
              <span
                className="material-symbols-outlined text-[24px]"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
              >
                {item.icon}
              </span>
              <span className={`text-[10px] ${isActive ? "font-bold" : "font-medium"}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit 2>&1 | head -20
```

- [ ] **Step 3: Commit**

```bash
git add src/components/Sidebar.tsx src/components/BottomNav.tsx
git commit -m "feat: add conditional admin section in Sidebar and BottomNav for coordenador/admin"
```

---

## Chunk 3: Redesign páginas admin (Usuários, Missas, Escalas)

> Cada página wrapa seu conteúdo em `<AdminGuard>`. Design system: fundo creme `#FAF6F0`, cards brancos `rounded-2xl shadow-sm border border-slate-100`, títulos Playfair Display wine, botão primário vinho com borda dourada, badges de status coloridos, Material Symbols Outlined.

### Task 6: Página Admin — Usuários (`/admin/usuarios`)

**Files:**
- Modify: `src/app/(acolito)/admin/usuarios/page.tsx`

- [ ] **Step 1: Reescrever a página de Usuários com design wine/gold**

Preservar toda a lógica de fetch/create/deactivate existente no antigo `(coordenador)/coordenador/acolitos/page.tsx`. Reescrever apenas o JSX de apresentação.

```tsx
"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  perfil: string;
  ativo: boolean;
}

const PERFIL_LABEL: Record<string, string> = {
  ACOLITO: "Acólito", COORDENADOR: "Coordenador", FREI: "Frei", ADMIN: "Admin",
  acolito: "Acólito", coordenador: "Coordenador", frei: "Frei", admin: "Admin",
};

const PERFIL_COLOR: Record<string, string> = {
  ACOLITO: "#E0F2FE", COORDENADOR: "#FEF3C7", FREI: "#F3E8FF", ADMIN: "#FFE4E6",
  acolito: "#E0F2FE", coordenador: "#FEF3C7", frei: "#F3E8FF", admin: "#FFE4E6",
};

const PERFIL_TEXT: Record<string, string> = {
  ACOLITO: "#0369A1", COORDENADOR: "#92400E", FREI: "#6B21A8", ADMIN: "#9F1239",
  acolito: "#0369A1", coordenador: "#92400E", frei: "#6B21A8", admin: "#9F1239",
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
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [novoPerfil, setNovoPerfil] = useState("ACOLITO");
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  async function reload() {
    try {
      const r = await fetch("/api/usuarios");
      if (!r.ok) throw new Error();
      const d = await r.json();
      if (d.sucesso) setUsuarios(d.usuarios);
    } catch {
      setErro("Erro ao carregar usuários.");
    }
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    setMensagem(""); setErro("");
    try {
      const r = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: novoNome, email: novoEmail, perfil: novoPerfil }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setMensagem("Convite enviado com sucesso.");
        setNovoNome(""); setNovoEmail("");
        await reload();
      } else {
        setErro(d.erro ?? "Erro ao criar usuário.");
      }
    } catch {
      setErro("Erro ao criar usuário.");
    } finally {
      setCriando(false);
    }
  }

  async function desativar(id: string) {
    if (!confirm("Desativar este usuário?")) return;
    try {
      const r = await fetch(`/api/usuarios?id=${id}`, { method: "DELETE" });
      if (!r.ok) { setErro("Erro ao desativar usuário."); return; }
      await reload();
    } catch {
      setErro("Erro ao desativar usuário.");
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
                className="bg-transparent text-sm outline-none w-36 placeholder-gray-400"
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
                  {u.ativo && (
                    <button
                      onClick={() => desativar(u.id)}
                      className="text-xs font-medium text-red-500 hover:text-red-700 transition-colors ml-1"
                    >
                      Remover
                    </button>
                  )}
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
              <option value="COORDENADOR">Coordenador</option>
              <option value="FREI">Frei</option>
              <option value="ADMIN">Admin</option>
            </select>
            <button
              type="submit"
              disabled={criando}
              className="sm:col-span-3 flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-60 transition-all"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">mail</span>
              {criando ? "Criando..." : "Criar + Enviar Convite"}
            </button>
          </form>
          {mensagem && <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2 mt-3">{mensagem}</p>}
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}
        </div>
      </div>
    </AdminGuard>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit 2>&1 | grep "admin/usuarios" | head -10
```

---

### Task 7: Página Admin — Missas (`/admin/missas`)

**Files:**
- Modify: `src/app/(acolito)/admin/missas/page.tsx`

A página de missas estava como placeholder ("Em construção"). Implementar gestão de missas: listar missas futuras por mês, criar missa avulsa, vincular Frei.

- [ ] **Step 1: Reescrever a página de Missas admin**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";
const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  vagas_minimas: number;
  escala_incompleta: boolean;
  igreja_nome: string;
  frei_nome: string | null;
  total_escalados: number;
}

interface Igreja { id: string; nome: string }
interface Frei { id: string; nome: string }

export default function AdminMissasPage() {
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [freis, setFreis] = useState<Frei[]>([]);
  const [loading, setLoading] = useState(false);
  const [novaIgrejaId, setNovaIgrejaId] = useState("");
  const [novaFreiId, setNovaFreiId] = useState("");
  const [novaDataHora, setNovaDataHora] = useState("");
  const [novaDescricao, setNovaDescricao] = useState("");
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  const carregarMissas = useCallback(async () => {
    setLoading(true);
    setMensagem(""); setErro("");
    try {
      const r = await fetch(`/api/missas?mes=${mes}&ano=${ano}`);
      const d = await r.json();
      if (d.sucesso) setMissas(d.missas);
    } catch {
      setErro("Erro ao carregar missas.");
    } finally {
      setLoading(false);
    }
  }, [mes, ano]);

  useEffect(() => { carregarMissas(); }, [carregarMissas]);

  useEffect(() => {
    Promise.all([
      fetch("/api/igrejas").then((r) => r.json()),
      fetch("/api/usuarios?perfil=FREI").then((r) => r.json()),
    ]).then(([ig, fr]) => {
      if (ig.sucesso) setIgrejas(ig.igrejas);
      if (fr.sucesso) setFreis(fr.usuarios);
    });
  }, []);

  async function criarMissa(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true); setMensagem(""); setErro("");
    try {
      const r = await fetch("/api/missas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          igrejaId: novaIgrejaId || undefined,
          freiId: novaFreiId || undefined,
          dataHora: novaDataHora,
          descricao: novaDescricao || undefined,
        }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setMensagem("Missa criada com sucesso.");
        setNovaDataHora(""); setNovaDescricao(""); setNovaIgrejaId(""); setNovaFreiId("");
        await carregarMissas();
      } else {
        setErro(d.erro ?? "Erro ao criar missa.");
      }
    } catch {
      setErro("Erro ao criar missa.");
    } finally {
      setCriando(false);
    }
  }

  function navMes(delta: number) {
    let m = mes + delta, a = ano;
    if (m > 12) { m = 1; a++; }
    if (m < 1) { m = 12; a--; }
    setMes(m); setAno(a);
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-5xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Gestão de Missas
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Visualize e crie missas por mês</p>
        </div>

        {/* Navegador de mês */}
        <div className="flex items-center justify-between bg-white rounded-2xl border border-slate-100 shadow-sm px-4 py-3 mb-6">
          <button onClick={() => navMes(-1)} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors">
            <span className="material-symbols-outlined text-gray-500">chevron_left</span>
          </button>
          <p className="font-semibold text-gray-800">{MESES[mes - 1]} de {ano}</p>
          <button onClick={() => navMes(1)} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors">
            <span className="material-symbols-outlined text-gray-500">chevron_right</span>
          </button>
        </div>

        {/* Lista de missas */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-gray-800">Missas do mês</h2>
            <span className="text-xs text-gray-400">{missas.length} missa(s)</span>
          </div>
          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : missas.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhuma missa neste mês</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {missas.map((m) => {
                const dt = new Date(m.data_hora);
                return (
                  <div key={m.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                    <div
                      className="w-10 h-10 rounded-xl flex flex-col items-center justify-center flex-shrink-0 text-white"
                      style={{ backgroundColor: WINE }}
                    >
                      <span className="text-[10px] font-bold leading-none">{MESES[dt.getMonth()]}</span>
                      <span className="text-base font-bold leading-tight">{dt.getDate()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">
                        {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} — {m.igreja_nome}
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        {m.frei_nome ?? "Sem celebrante"} · {m.total_escalados ?? 0}/{m.vagas_minimas} acólitos
                      </p>
                    </div>
                    {m.escala_incompleta && (
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-amber-50 text-amber-700">
                        Incompleta
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Criar missa avulsa */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h2 className="font-semibold text-gray-800 mb-4">Criar Missa Avulsa</h2>
          <form onSubmit={criarMissa} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="datetime-local"
              required
              value={novaDataHora}
              onChange={(e) => setNovaDataHora(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <select
              value={novaIgrejaId}
              onChange={(e) => setNovaIgrejaId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            >
              <option value="">Igreja (opcional)</option>
              {igrejas.map((ig) => <option key={ig.id} value={ig.id}>{ig.nome}</option>)}
            </select>
            <select
              value={novaFreiId}
              onChange={(e) => setNovaFreiId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            >
              <option value="">Celebrante (opcional)</option>
              {freis.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
            <input
              type="text"
              value={novaDescricao}
              onChange={(e) => setNovaDescricao(e.target.value)}
              placeholder="Descrição (opcional)"
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <button
              type="submit"
              disabled={criando}
              className="sm:col-span-2 flex items-center justify-center gap-2 py-3 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              {criando ? "Criando..." : "Criar Missa"}
            </button>
          </form>
          {mensagem && <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2 mt-3">{mensagem}</p>}
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}
        </div>
      </div>
    </AdminGuard>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit 2>&1 | grep "admin/missas" | head -10
```

---

### Task 8: Página Admin — Escalas (`/admin/escalas`)

**Files:**
- Modify: `src/app/(acolito)/admin/escalas/page.tsx`

Preservar a lógica existente do `(coordenador)/coordenador/escalas/page.tsx`. Redesenhar com wine/gold.

- [ ] **Step 1: Reescrever a página de Escalas admin com design wine/gold**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  CONFIRMADO:             { bg: "#DCFCE7", text: "#166534", label: "Confirmado" },
  PEDINDO_SUBSTITUICAO:   { bg: "#FEF3C7", text: "#92400E", label: "Substituição" },
  SUBSTITUIDO:            { bg: "#F1F5F9", text: "#475569", label: "Substituído" },
  FALTOU:                 { bg: "#FEE2E2", text: "#991B1B", label: "Faltou" },
};

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  escala_incompleta: boolean;
  vagas_minimas: number;
  igreja_nome: string;
  frei_nome: string | null;
  escalas: Array<{
    id: string;
    status: string;
    usuario_nome: string | null;
    funcoes: string[];
  }>;
}

export default function AdminEscalasPage() {
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true); setMensagem(null);
    try {
      const r = await fetch(`/api/missas?mes=${mes}&ano=${ano}`);
      const d = await r.json();
      if (d.sucesso) setMissas(d.missas);
    } catch { setMensagem({ tipo: "erro", texto: "Erro ao carregar escalas." }); }
    finally { setLoading(false); }
  }, [mes, ano]);

  useEffect(() => { carregar(); }, [carregar]);

  async function gerarEscala() {
    setGerando(true); setMensagem(null);
    try {
      const r = await fetch("/api/escalas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "gerar", mes, ano }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setMensagem({ tipo: "ok", texto: `${d.criadas} escala(s) gerada(s).${d.missasIncompletas > 0 ? ` ⚠️ ${d.missasIncompletas} missa(s) com vagas insuficientes.` : ""}` });
        await carregar();
      } else {
        setMensagem({ tipo: "erro", texto: d.erro ?? "Erro ao gerar escalas." });
      }
    } catch { setMensagem({ tipo: "erro", texto: "Erro ao gerar escalas." }); }
    finally { setGerando(false); }
  }

  function navMes(delta: number) {
    let m = mes + delta, a = ano;
    if (m > 12) { m = 1; a++; }
    if (m < 1) { m = 12; a--; }
    setMes(m); setAno(a);
  }

  const totalEscalados = missas.reduce((acc, m) => acc + (m.escalas?.length ?? 0), 0);
  const incompletas = missas.filter((m) => m.escala_incompleta).length;

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-5xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Gestão de Escalas
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gere e visualize as escalas mensais</p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
          {[
            { label: "Missas no Mês", value: missas.length, color: WINE },
            { label: "Acólitos Escalados", value: totalEscalados, color: "#16A34A" },
            { label: "Escalas Incompletas", value: incompletas, color: incompletas > 0 ? "#D97706" : "#9CA3AF" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${s.color}` }}>
              <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">{s.label}</p>
              <p className="text-3xl font-bold mt-1" style={{ color: s.color }}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Navegador mês + botão gerar */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex items-center gap-2 bg-white rounded-2xl border border-slate-100 shadow-sm px-4 py-3 flex-1">
            <button onClick={() => navMes(-1)} className="p-1 rounded-lg hover:bg-slate-100">
              <span className="material-symbols-outlined text-gray-500">chevron_left</span>
            </button>
            <p className="flex-1 text-center font-semibold text-gray-800 text-sm">{MESES[mes - 1]} {ano}</p>
            <button onClick={() => navMes(1)} className="p-1 rounded-lg hover:bg-slate-100">
              <span className="material-symbols-outlined text-gray-500">chevron_right</span>
            </button>
          </div>
          <button
            onClick={gerarEscala}
            disabled={gerando}
            className="flex items-center gap-2 px-5 py-3 rounded-2xl text-white font-semibold text-sm disabled:opacity-60 flex-shrink-0"
            style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
          >
            <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
            {gerando ? "Gerando..." : "Gerar Escalas"}
          </button>
        </div>

        {mensagem && (
          <div className={`rounded-xl px-4 py-3 mb-4 text-sm font-medium ${mensagem.tipo === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {mensagem.texto}
          </div>
        )}

        {/* Lista de missas com escalas */}
        {loading ? (
          <div className="flex justify-center py-16">
            <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
          </div>
        ) : missas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm flex flex-col items-center py-16 text-gray-400 gap-2">
            <span className="material-symbols-outlined text-5xl" style={{ fontVariationSettings: "'FILL' 1" }}>event_busy</span>
            <p className="text-sm">Nenhuma missa neste mês</p>
          </div>
        ) : (
          <div className="space-y-3">
            {missas.map((m) => {
              const dt = new Date(m.data_hora);
              return (
                <div key={m.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                  <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-50">
                    <div className="w-10 h-10 rounded-xl flex flex-col items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: WINE }}>
                      <span className="text-[10px] font-bold leading-none">{["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"][dt.getMonth()]}</span>
                      <span className="text-base font-bold leading-tight">{dt.getDate()}</span>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900">
                        {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} — {m.igreja_nome}
                      </p>
                      <p className="text-xs text-gray-400">{m.frei_nome ?? "Sem celebrante"}</p>
                    </div>
                    {m.escala_incompleta && (
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-amber-50 text-amber-700">⚠ Incompleta</span>
                    )}
                    <span className="text-xs text-gray-400">{m.escalas?.length ?? 0}/{m.vagas_minimas}</span>
                  </div>
                  {m.escalas && m.escalas.length > 0 && (
                    <div className="px-5 py-2 flex flex-wrap gap-2">
                      {m.escalas.map((e) => {
                        const s = STATUS_STYLE[e.status] ?? STATUS_STYLE.CONFIRMADO;
                        return (
                          <span key={e.id} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium" style={{ backgroundColor: s.bg, color: s.text }}>
                            {e.usuario_nome ?? "—"}
                            {e.funcoes.length > 0 && <span className="opacity-60">· {e.funcoes[0]}</span>}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit 2>&1 | grep "admin/escalas" | head -10
```

- [ ] **Step 3: Commit parcial**

```bash
git add src/app/\(acolito\)/admin/usuarios/page.tsx src/app/\(acolito\)/admin/missas/page.tsx src/app/\(acolito\)/admin/escalas/page.tsx
git commit -m "feat: redesign admin pages - usuarios, missas, escalas (wine/gold theme)"
```

---

## Chunk 4: Redesign páginas admin (Igrejas, Substituições, Funções)

### Task 9: Página Admin — Igrejas (`/admin/igrejas`)

**Files:**
- Modify: `src/app/(acolito)/admin/igrejas/page.tsx`

- [ ] **Step 1: Reescrever a página de Igrejas com design wine/gold**

```tsx
"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Igreja { id: string; nome: string; localizacao: string | null }

export default function AdminIgrejasPage() {
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [nome, setNome] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(true);

  async function reload() {
    const r = await fetch("/api/igrejas");
    const d = await r.json();
    if (d.sucesso) setIgrejas(d.igrejas);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    setMensagem(""); setErro("");
    try {
      const r = await fetch("/api/igrejas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, localizacao }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setNome(""); setLocalizacao("");
        setMensagem("Igreja adicionada com sucesso.");
        await reload();
      } else {
        setErro(d.erro ?? "Erro ao criar igreja.");
      }
    } catch { setErro("Erro ao criar igreja."); }
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Igrejas
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie as paróquias e capelas cadastradas</p>
        </div>

        {/* Stat */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 mb-6 inline-flex items-center gap-3" style={{ borderLeft: `4px solid ${WINE}` }}>
          <span className="material-symbols-outlined text-3xl" style={{ color: WINE, fontVariationSettings: "'FILL' 1" }}>domain</span>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Total de Igrejas</p>
            <p className="text-3xl font-bold" style={{ color: WINE }}>{igrejas.length}</p>
          </div>
        </div>

        {/* Lista */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-gray-800">Igrejas Cadastradas</h2>
          </div>
          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : igrejas.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhuma igreja cadastrada</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {igrejas.map((ig) => (
                <div key={ig.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${WINE}12` }}>
                    <span className="material-symbols-outlined text-[18px]" style={{ color: WINE, fontVariationSettings: "'FILL' 1" }}>church</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900">{ig.nome}</p>
                    {ig.localizacao && <p className="text-xs text-gray-400 truncate">{ig.localizacao}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Formulário */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h2 className="font-semibold text-gray-800 mb-4">Adicionar Igreja</h2>
          <form onSubmit={criar} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={nome} onChange={(e) => setNome(e.target.value)} required
              placeholder="Nome da Igreja"
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <input
              value={localizacao} onChange={(e) => setLocalizacao(e.target.value)}
              placeholder="Endereço (opcional)"
              className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <button
              type="submit"
              className="sm:col-span-2 flex items-center justify-center gap-2 py-3 rounded-xl text-white font-semibold text-sm"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              Adicionar Igreja
            </button>
          </form>
          {mensagem && <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2 mt-3">{mensagem}</p>}
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}
        </div>
      </div>
    </AdminGuard>
  );
}
```

---

### Task 10: Página Admin — Substituições (`/admin/substituicoes`)

**Files:**
- Modify: `src/app/(acolito)/admin/substituicoes/page.tsx`
- Read first: `src/app/(coordenador)/coordenador/substituicoes/page.tsx` (lógica a preservar)

- [ ] **Step 1: Ler a lógica existente e reescrever com design wine/gold**

Preservar toda a lógica de fetch e ações da página antiga. Aplicar wine/gold ao JSX.

A estrutura da página deve seguir:
- Título "Substituições" em Playfair Display wine
- Lista de substituições abertas com badge de status colorido
- Botões "Aprovar" e "Recusar" no estilo wine/gold

Fetch: `GET /api/substituicoes?tipo=pool` para listar substituições abertas.
Ação aprovar: `PUT /api/substituicoes` com `{ substituicaoId, acao: "aprovar" }`.
Ação recusar: `PUT /api/substituicoes` com `{ substituicaoId, acao: "recusar" }`.

```tsx
"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const STATUS_INFO: Record<string, { bg: string; text: string; label: string }> = {
  ABERTA_NO_POOL:              { bg: "#DBEAFE", text: "#1D4ED8", label: "Aberta" },
  POOL_PENDENTE_APROVACAO:     { bg: "#FEF3C7", text: "#92400E", label: "Pendente" },
  TROCA_DIRETA_PENDENTE:       { bg: "#EDE9FE", text: "#5B21B6", label: "Troca Direta" },
  TROCA_DIRETA_APROVACAO:      { bg: "#FEF3C7", text: "#92400E", label: "Aguard. Aprovação" },
  CONCLUIDA:                   { bg: "#DCFCE7", text: "#166534", label: "Concluída" },
  CANCELADA:                   { bg: "#F1F5F9", text: "#475569", label: "Cancelada" },
};

interface Substituicao {
  id: string;
  status: string;
  criado_em: string;
  escala_origem: { missa: { data_hora: string; igreja_nome: string }; usuario: { nome: string } };
  usuario_substituto: { nome: string } | null;
}

export default function AdminSubstituicoesPage() {
  const [subs, setSubs] = useState<Substituicao[]>([]);
  const [loading, setLoading] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function reload() {
    try {
      const r = await fetch("/api/substituicoes?tipo=pool");
      const d = await r.json();
      if (d.sucesso) setSubs(d.substituicoes ?? d.vagas ?? []);
    } catch { /* silencioso */ }
    finally { setLoading(false); }
  }

  useEffect(() => { reload(); }, []);

  async function agir(substituicaoId: string, acao: "aprovar" | "recusar") {
    setProcessando(substituicaoId); setMensagem(null);
    try {
      const r = await fetch("/api/substituicoes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ substituicaoId, acao }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setMensagem({ tipo: "ok", texto: `Substituição ${acao === "aprovar" ? "aprovada" : "recusada"} com sucesso.` });
        await reload();
      } else {
        setMensagem({ tipo: "erro", texto: d.erro ?? "Erro ao processar." });
      }
    } catch {
      setMensagem({ tipo: "erro", texto: "Erro ao processar substituição." });
    } finally {
      setProcessando(null);
    }
  }

  const pendentes = subs.filter((s) => ["POOL_PENDENTE_APROVACAO", "TROCA_DIRETA_APROVACAO"].includes(s.status));

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Substituições
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie pedidos de troca e substituição</p>
        </div>

        {/* Stat */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${WINE}` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Total de Pedidos</p>
            <p className="text-3xl font-bold mt-1" style={{ color: WINE }}>{subs.length}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${GOLD}` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Aguardando Aprovação</p>
            <p className="text-3xl font-bold mt-1" style={{ color: GOLD }}>{pendentes.length}</p>
          </div>
        </div>

        {mensagem && (
          <div className={`rounded-xl px-4 py-3 mb-4 text-sm font-medium ${mensagem.tipo === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {mensagem.texto}
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-gray-800">Todos os Pedidos</h2>
          </div>
          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : subs.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhum pedido de substituição</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {subs.map((s) => {
                const info = STATUS_INFO[s.status] ?? STATUS_INFO.ABERTA_NO_POOL;
                const needsAction = ["POOL_PENDENTE_APROVACAO", "TROCA_DIRETA_APROVACAO"].includes(s.status);
                const dt = s.escala_origem?.missa?.data_hora ? new Date(s.escala_origem.missa.data_hora) : null;
                return (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {s.escala_origem?.usuario?.nome ?? "—"}
                        {s.usuario_substituto && <span className="text-gray-400"> → {s.usuario_substituto.nome}</span>}
                      </p>
                      <p className="text-xs text-gray-400">
                        {dt ? dt.toLocaleDateString("pt-BR") : "—"} · {s.escala_origem?.missa?.igreja_nome ?? "—"}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0" style={{ backgroundColor: info.bg, color: info.text }}>
                      {info.label}
                    </span>
                    {needsAction && (
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => agir(s.id, "aprovar")}
                          disabled={processando === s.id}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg text-white disabled:opacity-60"
                          style={{ backgroundColor: "#16A34A" }}
                        >
                          Aprovar
                        </button>
                        <button
                          onClick={() => agir(s.id, "recusar")}
                          disabled={processando === s.id}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60"
                          style={{ backgroundColor: "#FEE2E2", color: "#991B1B" }}
                        >
                          Recusar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  );
}
```

---

### Task 11: Página Admin — Funções (`/admin/funcoes`)

**Files:**
- Modify: `src/app/(acolito)/admin/funcoes/page.tsx`

- [ ] **Step 1: Reescrever a página de Funções com design wine/gold**

```tsx
"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/components/admin/AdminGuard";

const WINE = "#8B2635";
const GOLD = "#C9973A";

interface Funcao { id: string; nome: string; ativo: boolean }

export default function AdminFuncoesPage() {
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(true);

  async function reload() {
    const r = await fetch("/api/funcoes");
    const d = await r.json();
    if (d.sucesso) setFuncoes(d.funcoes);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault(); setErro("");
    try {
      const r = await fetch("/api/funcoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome }),
      });
      const d = await r.json();
      if (d.sucesso) { setNome(""); await reload(); }
      else setErro(d.erro ?? "Erro ao criar função.");
    } catch { setErro("Erro ao criar função."); }
  }

  async function toggleAtivo(id: string, ativo: boolean) {
    try {
      await fetch("/api/funcoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ativo: !ativo }),
      });
      await reload();
    } catch { setErro("Erro ao atualizar função."); }
  }

  const ativas = funcoes.filter((f) => f.ativo);
  const inativas = funcoes.filter((f) => !f.ativo);

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
            Funções Litúrgicas
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Gerencie as funções dos acólitos nas missas</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid ${WINE}` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Funções Ativas</p>
            <p className="text-3xl font-bold mt-1" style={{ color: WINE }}>{ativas.length}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4" style={{ borderLeft: `4px solid #9CA3AF` }}>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Inativas</p>
            <p className="text-3xl font-bold mt-1 text-gray-400">{inativas.length}</p>
          </div>
        </div>

        {/* Lista */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-gray-800">Todas as Funções</h2>
          </div>
          {loading ? (
            <div className="flex justify-center py-12">
              <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : funcoes.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhuma função cadastrada</p>
          ) : (
            <div className="divide-y divide-slate-50">
              {funcoes.map((f) => (
                <div key={f.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: f.ativo ? `${WINE}12` : "#F1F5F9" }}>
                    <span
                      className="material-symbols-outlined text-[18px]"
                      style={{ color: f.ativo ? WINE : "#9CA3AF", fontVariationSettings: "'FILL' 1" }}
                    >
                      stars
                    </span>
                  </div>
                  <p className={`flex-1 text-sm font-semibold ${f.ativo ? "text-gray-900" : "text-gray-400 line-through"}`}>
                    {f.nome}
                  </p>
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: f.ativo ? "#DCFCE7" : "#F1F5F9", color: f.ativo ? "#166534" : "#6B7280" }}
                  >
                    {f.ativo ? "Ativa" : "Inativa"}
                  </span>
                  <button
                    onClick={() => toggleAtivo(f.id, f.ativo)}
                    className="text-xs font-medium transition-colors"
                    style={{ color: f.ativo ? "#991B1B" : "#16A34A" }}
                  >
                    {f.ativo ? "Desativar" : "Ativar"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Criar função */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <h2 className="font-semibold text-gray-800 mb-4">Nova Função</h2>
          <form onSubmit={criar} className="flex gap-3">
            <input
              value={nome} onChange={(e) => setNome(e.target.value)} required
              placeholder="Ex: Turíbulo, Naveta, Cruciferário..."
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white font-semibold text-sm flex-shrink-0"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Criar
            </button>
          </form>
          {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2 mt-3">{erro}</p>}
        </div>
      </div>
    </AdminGuard>
  );
}
```

---

### Task 12: Build final, verificação de tipos e commit

**Files:** nenhum novo

- [ ] **Step 1: Rodar build completo**

```bash
npm run build 2>&1 | tail -30
```

Esperado: build bem-sucedido, sem erros TypeScript, todas as rotas geradas.

- [ ] **Step 2: Verificar rotas criadas**

```bash
npm run build 2>&1 | grep "admin/"
```

Esperado: ver `/admin/usuarios`, `/admin/missas`, `/admin/escalas`, `/admin/igrejas`, `/admin/substituicoes`, `/admin/funcoes` na lista.

- [ ] **Step 3: Commit final**

```bash
git add -A
git commit -m "feat: complete admin area redesign with wine/gold theme and role-based navigation"
```

- [ ] **Step 4: Deploy para Vercel**

```bash
npx vercel --prod=false --yes 2>&1 | tail -5
```

---

## Resumo das mudanças

| Arquivo | Ação |
|---|---|
| `src/components/admin/AdminGuard.tsx` | Criar — guard de acesso para perfil coordenador/admin |
| `src/components/Sidebar.tsx` | Modificar — seção "Administração" condicional |
| `src/components/BottomNav.tsx` | Modificar — item "Admin" condicional (mobile) |
| `src/app/(acolito)/admin/usuarios/page.tsx` | Criar — controle de usuários (wine/gold) |
| `src/app/(acolito)/admin/missas/page.tsx` | Criar — gestão de missas (wine/gold) |
| `src/app/(acolito)/admin/escalas/page.tsx` | Criar — gestão de escalas (wine/gold) |
| `src/app/(acolito)/admin/igrejas/page.tsx` | Criar — gestão de igrejas (wine/gold) |
| `src/app/(acolito)/admin/substituicoes/page.tsx` | Criar — gestão de substituições (wine/gold) |
| `src/app/(acolito)/admin/funcoes/page.tsx` | Criar — funções litúrgicas (wine/gold) |
| `src/app/(coordenador)/` | Deletar — removido, substituído por (acolito)/admin/ |

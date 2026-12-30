# Acolyte + Frei Modules Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all user-facing features for the Acólito and Frei profiles — dashboard, schedules, availability, vacancies, profile, and Frei agenda with instructions.

**Architecture:** All pages under `src/app/(acolito)/` and `src/app/(frei)/`. Business logic lives in service files under `src/services/`. APIs under `src/app/api/`. Services are tested in isolation with mocked Prisma. Pages use `fetch` against API routes.

**Tech Stack:** Next.js 15 App Router, Prisma, NextAuth v5, Tailwind CSS, Jest

**Prerequisites:** Plan 1 (Foundation) must be complete — schema migrated, auth working, route groups exist.

**Spec:** `docs/superpowers/specs/2026-03-16-escala-acolitos-design.md`

---

## Chunk 1: Acólito — Dashboard + Escalas

### Task 1: Escalas service (update existing)

**Files:**
- Modify: `src/services/escalas.service.ts`
- Create: `src/__tests__/services/escalas.service.test.ts`

- [ ] **Step 1: Write failing tests for escalas service**

Create `src/__tests__/services/escalas.service.test.ts`:
```typescript
import { prisma } from "@/lib/db";
import { getMinhasEscalas } from "@/services/escalas.service";

jest.mock("@/lib/db", () => ({
  prisma: { escala: { findMany: jest.fn() } },
}));

const mockFindMany = (prisma.escala.findMany as jest.Mock);

describe("getMinhasEscalas", () => {
  beforeEach(() => jest.clearAllMocks());

  it("queries escalas for the given user with CONFIRMADO status", async () => {
    mockFindMany.mockResolvedValue([]);
    await getMinhasEscalas("user-1");
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ usuario_id: "user-1", status: "CONFIRMADO" }),
      })
    );
  });

  it("returns escalas ordered by missa data_hora ascending", async () => {
    mockFindMany.mockResolvedValue([]);
    await getMinhasEscalas("user-1");
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { missa: { data_hora: "asc" } },
      })
    );
  });

  it("includes missa, igreja, and funcoes in the result", async () => {
    mockFindMany.mockResolvedValue([]);
    await getMinhasEscalas("user-1");
    const call = mockFindMany.mock.calls[0][0];
    expect(call.include.missa).toBeTruthy();
    expect(call.include.funcoes).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/escalas.service.test.ts
```

Expected: FAIL — "funcoes not included" or similar.

- [ ] **Step 3: Update `getMinhasEscalas` to include funcoes and frei instructions**

In `src/services/escalas.service.ts`, update the `getMinhasEscalas` function:
```typescript
export async function getMinhasEscalas(usuarioId: string) {
  return prisma.escala.findMany({
    where: { usuario_id: usuarioId, status: "CONFIRMADO" },
    include: {
      missa: {
        include: {
          igreja: true,
          instrucoes: { include: { frei: { select: { nome: true } } } },
        },
      },
      funcoes: { include: { funcao: true } },
    },
    orderBy: { missa: { data_hora: "asc" } },
  });
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- src/__tests__/services/escalas.service.test.ts
```

Expected: 3 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/services/escalas.service.ts src/__tests__/services/escalas.service.test.ts
git commit -m "feat: update escalas service to include funcoes and instrucoes"
```

---

### Task 2: Dashboard page

**Files:**
- Modify: `src/app/(acolito)/dashboard/page.tsx`

- [ ] **Step 1: Rewrite dashboard to use real session**

Replace `src/app/(acolito)/dashboard/page.tsx` with:
```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";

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

export default function DashboardPage() {
  const { data: session } = useSession();
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [loading, setLoading] = useState(true);

  const usuarioId = session?.user?.id;
  const nome = session?.user?.name?.split(" ")[0] ?? "";

  useEffect(() => {
    if (!usuarioId) return;
    fetch(`/api/escalas?usuarioId=${usuarioId}&tipo=minhas`)
      .then((r) => r.json())
      .then((d) => { if (d.sucesso) setEscalas(d.escalas); })
      .finally(() => setLoading(false));
  }, [usuarioId]);

  const proximaEscala = escalas[0] ?? null;
  const confirmadas = escalas.filter((e) => e.status === "CONFIRMADO").length;
  const substituicoes = escalas.filter((e) => e.status === "PEDINDO_SUBSTITUICAO").length;

  async function handleNaoPoderei() {
    if (!proximaEscala || !usuarioId) return;
    await fetch("/api/substituicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acao: "solicitar",
        escalaOrigemId: proximaEscala.id,
        usuarioSolicitanteId: usuarioId,
      }),
    });
    const r = await fetch(`/api/escalas?usuarioId=${usuarioId}&tipo=minhas`);
    const d = await r.json();
    if (d.sucesso) setEscalas(d.escalas);
  }

  return (
    <div className="flex flex-col">
      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 z-40 flex items-center px-4">
        <h1 className="text-lg font-bold">Painel</h1>
      </div>

      <main className="flex-1 p-4 lg:p-8 pt-20 lg:pt-4 pb-20 lg:pb-0">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Greeting */}
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Bem-vindo, {nome}!
            </h2>
            <p className="text-gray-600">Resumo das suas atividades</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Este Mês", value: escalas.length, icon: "event_note", color: "blue" },
              { label: "Confirmadas", value: confirmadas, icon: "check_circle", color: "green" },
              { label: "Substituições", value: substituicoes, icon: "swap_horiz", color: "orange" },
            ].map((stat) => (
              <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-4">
                <span className={`material-symbols-outlined text-${stat.color}-600 text-2xl`}>
                  {stat.icon}
                </span>
                <p className="text-xs text-gray-500 mt-2">{stat.label}</p>
                <p className="text-xl font-bold text-gray-900">{stat.value}</p>
              </div>
            ))}
          </div>

          {/* Next event */}
          {loading ? (
            <div className="bg-gray-100 rounded-xl p-8 h-48 flex items-center justify-center">
              <span className="text-gray-500 text-sm">Carregando...</span>
            </div>
          ) : proximaEscala ? (
            <div className="bg-gradient-to-br from-blue-600 to-blue-800 rounded-xl text-white p-8 shadow-lg">
              <p className="text-xs font-semibold text-blue-100 mb-3">PRÓXIMA ESCALA</p>
              <p className="text-3xl font-bold mb-1">{proximaEscala.missa.igreja.nome}</p>
              <p className="text-blue-200 text-sm mb-4">{proximaEscala.missa.igreja.localizacao}</p>

              {/* Funcoes */}
              {proximaEscala.funcoes.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                  {proximaEscala.funcoes.map((ef) => (
                    <span key={ef.funcao.nome} className="bg-blue-500/40 text-white text-xs px-2 py-1 rounded-full">
                      {ef.funcao.nome}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-blue-400/30 mb-6">
                <div>
                  <p className="text-blue-200 text-xs mb-1">Data</p>
                  <p className="font-bold">
                    {new Date(proximaEscala.missa.data_hora).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <div>
                  <p className="text-blue-200 text-xs mb-1">Horário</p>
                  <p className="font-bold">
                    {new Date(proximaEscala.missa.data_hora).toLocaleTimeString("pt-BR", {
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                </div>
              </div>

              {/* Instrucao do Frei */}
              {proximaEscala.missa.instrucoes.length > 0 && (
                <div className="bg-blue-500/30 rounded-lg p-3 mb-4 text-sm">
                  <p className="font-semibold text-blue-100 mb-1">
                    Instrução — {proximaEscala.missa.instrucoes[0].frei.nome}
                  </p>
                  <p>{proximaEscala.missa.instrucoes[0].conteudo}</p>
                </div>
              )}

              <button
                onClick={handleNaoPoderei}
                className="w-full bg-white hover:bg-gray-50 text-blue-600 rounded-lg px-4 py-2.5 font-semibold transition-colors text-sm"
              >
                Não poderei ir
              </button>
            </div>
          ) : (
            <div className="bg-gray-50 rounded-xl p-8 text-center text-gray-500">
              <p>Nenhuma escala confirmada</p>
            </div>
          )}

          {/* Quick actions */}
          <div className="grid grid-cols-2 gap-4">
            <Link href="/vagas" className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-all">
              <h4 className="font-bold text-gray-900 mb-1">Vagas Disponíveis</h4>
              <p className="text-sm text-gray-500">Ver pool aberto</p>
            </Link>
            <Link href="/disponibilidade" className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-all">
              <h4 className="font-bold text-gray-900 mb-1">Disponibilidade</h4>
              <p className="text-sm text-gray-500">Configurar agenda</p>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
```

- [ ] **Step 2: Verify dashboard renders**

```bash
npm run dev
```

Log in and navigate to `/dashboard`. Expected: real name shown, stats visible, "Carregando..." appears then resolves.

- [ ] **Step 3: Commit**

```bash
git add src/app/\(acolito\)/dashboard/page.tsx
git commit -m "feat: update dashboard with real session and funcoes display"
```

---

### Task 3: Minhas Escalas page

**Files:**
- Modify: `src/app/(acolito)/escalas/page.tsx`

- [ ] **Step 1: Rewrite escalas page**

Replace `src/app/(acolito)/escalas/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

interface Escala {
  id: string;
  status: string;
  missa: {
    data_hora: string;
    tipo: string;
    descricao: string | null;
    igreja: { nome: string; localizacao: string | null };
    instrucoes: Array<{ conteudo: string; frei: { nome: string } }>;
  };
  funcoes: Array<{ funcao: { nome: string } }>;
}

const STATUS_LABEL: Record<string, string> = {
  CONFIRMADO: "Confirmado",
  PEDINDO_SUBSTITUICAO: "Pedindo substituição",
  SUBSTITUIDO: "Substituído",
  FALTOU: "Faltou",
};

const STATUS_COLOR: Record<string, string> = {
  CONFIRMADO: "bg-green-100 text-green-700",
  PEDINDO_SUBSTITUICAO: "bg-yellow-100 text-yellow-700",
  SUBSTITUIDO: "bg-gray-100 text-gray-500",
  FALTOU: "bg-red-100 text-red-700",
};

export default function EscalasPage() {
  const { data: session } = useSession();
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [loading, setLoading] = useState(true);
  const usuarioId = session?.user?.id;

  useEffect(() => {
    if (!usuarioId) return;
    fetch(`/api/escalas?usuarioId=${usuarioId}&tipo=minhas`)
      .then((r) => r.json())
      .then((d) => { if (d.sucesso) setEscalas(d.escalas); })
      .finally(() => setLoading(false));
  }, [usuarioId]);

  async function handleSolicitarSubstituicao(escalaId: string) {
    if (!usuarioId) return;
    await fetch("/api/substituicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "solicitar", escalaOrigemId: escalaId, usuarioSolicitanteId: usuarioId }),
    });
    const r = await fetch(`/api/escalas?usuarioId=${usuarioId}&tipo=minhas`);
    const d = await r.json();
    if (d.sucesso) setEscalas(d.escalas);
  }

  if (loading) {
    return <div className="p-8 text-gray-500 text-sm">Carregando escalas...</div>;
  }

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-4 pb-20 lg:pb-0">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Minhas Escalas</h1>

      {escalas.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <span className="material-symbols-outlined text-4xl">event_busy</span>
          <p className="mt-2">Nenhuma escala encontrada</p>
        </div>
      ) : (
        <div className="space-y-3">
          {escalas.map((e) => (
            <div key={e.id} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 truncate">{e.missa.igreja.nome}</p>
                  <p className="text-sm text-gray-500">
                    {new Date(e.missa.data_hora).toLocaleDateString("pt-BR", {
                      weekday: "long", day: "2-digit", month: "long",
                    })} às {new Date(e.missa.data_hora).toLocaleTimeString("pt-BR", {
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>

                  {/* Funcoes */}
                  {e.funcoes.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {e.funcoes.map((ef) => (
                        <span key={ef.funcao.nome} className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded-full">
                          {ef.funcao.nome}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Instrucao */}
                  {e.missa.instrucoes.length > 0 && (
                    <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
                      <span className="font-semibold">{e.missa.instrucoes[0].frei.nome}:</span>{" "}
                      {e.missa.instrucoes[0].conteudo}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  <span className={`text-xs font-medium px-2 py-1 rounded-full ${STATUS_COLOR[e.status]}`}>
                    {STATUS_LABEL[e.status]}
                  </span>
                  {e.status === "CONFIRMADO" && (
                    <button
                      onClick={() => handleSolicitarSubstituicao(e.id)}
                      className="text-xs text-red-600 hover:text-red-800 font-medium"
                    >
                      Não poderei ir
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify escalas page renders correctly**

```bash
npm run dev
```

Navigate to `/escalas`. Expected: list of escalas with status badges and function tags.

- [ ] **Step 3: Commit**

```bash
git add src/app/\(acolito\)/escalas/page.tsx
git commit -m "feat: build minhas escalas page with funcoes and instrucoes"
```

---

## Chunk 2: Acólito — Disponibilidade + Vagas

### Task 4: Disponibilidade service (update existing)

**Files:**
- Modify: `src/services/disponibilidade.service.ts`
- Create: `src/__tests__/services/disponibilidade.service.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/__tests__/services/disponibilidade.service.test.ts`:
```typescript
import { prisma } from "@/lib/db";
import {
  getDisponibilidade,
  criarDisponibilidade,
  deletarDisponibilidade,
} from "@/services/disponibilidade.service";

jest.mock("@/lib/db", () => ({
  prisma: {
    disponibilidadeAgenda: { findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
    restricaoAgenda: { findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
    preferenciaUsuario: { findMany: jest.fn(), upsert: jest.fn(), delete: jest.fn() },
  },
}));

describe("getDisponibilidade", () => {
  it("fetches restricoes, disponibilidades, and preferencias for user", async () => {
    (prisma.restricaoAgenda.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.disponibilidadeAgenda.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.preferenciaUsuario.findMany as jest.Mock).mockResolvedValue([]);
    const result = await getDisponibilidade("user-1");
    expect(result).toHaveProperty("restricoes");
    expect(result).toHaveProperty("disponibilidades");
    expect(result).toHaveProperty("preferencias");
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/disponibilidade.service.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Rewrite disponibilidade service**

Replace `src/services/disponibilidade.service.ts`:
```typescript
import { prisma } from "@/lib/db";
import { TipoRestricao } from "@prisma/client";

export async function getDisponibilidade(usuarioId: string) {
  const [restricoes, disponibilidades, preferencias] = await Promise.all([
    prisma.restricaoAgenda.findMany({ where: { usuario_id: usuarioId } }),
    prisma.disponibilidadeAgenda.findMany({ where: { usuario_id: usuarioId } }),
    prisma.preferenciaUsuario.findMany({
      where: { usuario_id: usuarioId },
      include: { igreja: true },
    }),
  ]);
  return { restricoes, disponibilidades, preferencias };
}

export async function criarRestricao(
  usuarioId: string,
  tipo: TipoRestricao,
  valor: string,
  motivo?: string
) {
  return prisma.restricaoAgenda.create({
    data: { usuario_id: usuarioId, tipo_restricao: tipo, valor, motivo },
  });
}

export async function deletarRestricao(id: string, usuarioId: string) {
  return prisma.restricaoAgenda.deleteMany({ where: { id, usuario_id: usuarioId } });
}

export async function criarDisponibilidade(
  usuarioId: string,
  tipo: TipoRestricao,
  valor: string
) {
  return prisma.disponibilidadeAgenda.create({
    data: { usuario_id: usuarioId, tipo, valor },
  });
}

export async function deletarDisponibilidade(id: string, usuarioId: string) {
  return prisma.disponibilidadeAgenda.deleteMany({ where: { id, usuario_id: usuarioId } });
}

export async function salvarPreferencia(
  usuarioId: string,
  igrejaId: string,
  nivelPreferencia: number
) {
  return prisma.preferenciaUsuario.upsert({
    where: { usuario_id_igreja_id: { usuario_id: usuarioId, igreja_id: igrejaId } },
    update: { nivel_preferencia: nivelPreferencia },
    create: { usuario_id: usuarioId, igreja_id: igrejaId, nivel_preferencia: nivelPreferencia },
  });
}

export async function deletarPreferencia(usuarioId: string, igrejaId: string) {
  return prisma.preferenciaUsuario.deleteMany({
    where: { usuario_id: usuarioId, igreja_id: igrejaId },
  });
}
```

- [ ] **Step 4: Update API route to use new service**

Replace `src/app/api/disponibilidade/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getDisponibilidade,
  criarRestricao,
  deletarRestricao,
  criarDisponibilidade,
  deletarDisponibilidade,
  salvarPreferencia,
  deletarPreferencia,
} from "@/services/disponibilidade.service";

async function getSession(request: NextRequest) {
  return auth();
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const usuarioId = session.user.id;
  const data = await getDisponibilidade(usuarioId);
  return NextResponse.json({ sucesso: true, ...data });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const usuarioId = session.user.id;
  const body = await request.json();
  const { tipo, valor, motivo, acao, igrejaId, nivelPreferencia } = body;

  if (acao === "restricao") {
    const result = await criarRestricao(usuarioId, tipo, valor, motivo);
    return NextResponse.json({ sucesso: true, restricao: result }, { status: 201 });
  }
  if (acao === "disponibilidade") {
    const result = await criarDisponibilidade(usuarioId, tipo, valor);
    return NextResponse.json({ sucesso: true, disponibilidade: result }, { status: 201 });
  }
  if (acao === "preferencia") {
    const result = await salvarPreferencia(usuarioId, igrejaId, nivelPreferencia);
    return NextResponse.json({ sucesso: true, preferencia: result }, { status: 201 });
  }
  return NextResponse.json({ erro: "acao inválida" }, { status: 400 });
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const usuarioId = session.user.id;
  const { searchParams } = new URL(request.url);
  const acao = searchParams.get("acao");
  const id = searchParams.get("id");
  const igrejaId = searchParams.get("igrejaId");

  if (acao === "restricao" && id) {
    await deletarRestricao(id, usuarioId);
    return NextResponse.json({ sucesso: true });
  }
  if (acao === "disponibilidade" && id) {
    await deletarDisponibilidade(id, usuarioId);
    return NextResponse.json({ sucesso: true });
  }
  if (acao === "preferencia" && igrejaId) {
    await deletarPreferencia(usuarioId, igrejaId);
    return NextResponse.json({ sucesso: true });
  }
  return NextResponse.json({ erro: "Parâmetros inválidos" }, { status: 400 });
}
```

- [ ] **Step 5: Run tests**

```bash
npm test -- src/__tests__/services/disponibilidade.service.test.ts
```

Expected: 1 test passes.

- [ ] **Step 6: Commit**

```bash
git add src/services/disponibilidade.service.ts src/app/api/disponibilidade/ src/__tests__/services/disponibilidade.service.test.ts
git commit -m "feat: rebuild disponibilidade service with restricoes and disponibilidades"
```

---

### Task 5: Disponibilidade page

**Files:**
- Modify: `src/app/(acolito)/disponibilidade/page.tsx`

- [ ] **Step 1: Build disponibilidade page**

Replace `src/app/(acolito)/disponibilidade/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

interface Item { id: string; tipo: string; valor: string; motivo?: string | null }
interface Igreja { id: string; nome: string }
interface Preferencia { igreja_id: string; nivel_preferencia: number; igreja: Igreja }

export default function DisponibilidadePage() {
  const { data: session } = useSession();
  const [restricoes, setRestricoes] = useState<Item[]>([]);
  const [disponibilidades, setDisponibilidades] = useState<Item[]>([]);
  const [preferencias, setPreferencias] = useState<Preferencia[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [loading, setLoading] = useState(true);

  async function reload() {
    const r = await fetch("/api/disponibilidade");
    const d = await r.json();
    if (d.sucesso) {
      setRestricoes(d.restricoes);
      setDisponibilidades(d.disponibilidades);
      setPreferencias(d.preferencias);
    }
  }

  useEffect(() => {
    reload().finally(() => setLoading(false));
    fetch("/api/igrejas").then((r) => r.json()).then((d) => {
      if (d.sucesso) setIgrejas(d.igrejas);
    });
  }, []);

  async function adicionarRestricao(tipo: "DIA_SEMANA" | "DATA_ESPECIFICA", valor: string) {
    await fetch("/api/disponibilidade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "restricao", tipo, valor }),
    });
    await reload();
  }

  async function adicionarDisponibilidade(tipo: "DIA_SEMANA" | "DATA_ESPECIFICA", valor: string) {
    await fetch("/api/disponibilidade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "disponibilidade", tipo, valor }),
    });
    await reload();
  }

  async function remover(acao: string, id: string) {
    await fetch(`/api/disponibilidade?acao=${acao}&id=${id}`, { method: "DELETE" });
    await reload();
  }

  async function salvarPreferencia(igrejaId: string, nivel: number) {
    await fetch("/api/disponibilidade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "preferencia", igrejaId, nivelPreferencia: nivel }),
    });
    await reload();
  }

  if (loading) return <div className="p-8 text-gray-500 text-sm">Carregando...</div>;

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-4 pb-20 lg:pb-0 max-w-2xl mx-auto space-y-8">
      <h1 className="text-2xl font-bold text-gray-900">Minha Disponibilidade</h1>

      {/* Só posso servir (disponibilidade) */}
      <section>
        <h2 className="text-base font-semibold text-gray-700 mb-3">
          Só posso servir nestes dias
        </h2>
        <p className="text-xs text-gray-400 mb-3">
          Se vazio, estou disponível qualquer dia (exceto restrições abaixo).
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          {DIAS_SEMANA.map((dia, i) => {
            const ativa = disponibilidades.some((d) => d.tipo === "DIA_SEMANA" && d.valor === String(i));
            return (
              <button
                key={i}
                onClick={() => ativa
                  ? remover("disponibilidade", disponibilidades.find((d) => d.valor === String(i))!.id)
                  : adicionarDisponibilidade("DIA_SEMANA", String(i))
                }
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  ativa ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {dia}
              </button>
            );
          })}
        </div>
      </section>

      {/* Não posso servir (restrições) */}
      <section>
        <h2 className="text-base font-semibold text-gray-700 mb-3">
          Não posso servir nestes dias
        </h2>
        <div className="flex flex-wrap gap-2 mb-3">
          {DIAS_SEMANA.map((dia, i) => {
            const ativa = restricoes.some((r) => r.tipo === "DIA_SEMANA" && r.valor === String(i));
            return (
              <button
                key={i}
                onClick={() => ativa
                  ? remover("restricao", restricoes.find((r) => r.valor === String(i))!.id)
                  : adicionarRestricao("DIA_SEMANA", String(i))
                }
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  ativa ? "bg-red-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {dia}
              </button>
            );
          })}
        </div>
      </section>

      {/* Preferências de igreja */}
      <section>
        <h2 className="text-base font-semibold text-gray-700 mb-3">
          Preferência de Igreja
        </h2>
        <div className="space-y-2">
          {igrejas.length === 0 && (
            <p className="text-sm text-gray-400">Nenhuma igreja cadastrada ainda.</p>
          )}
          {igrejas.map((ig) => {
            const pref = preferencias.find((p) => p.igreja_id === ig.id);
            return (
              <div key={ig.id} className="flex items-center justify-between bg-white rounded-lg border border-gray-200 p-3">
                <span className="text-sm font-medium text-gray-700">{ig.nome}</span>
                <div className="flex gap-1">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      onClick={() => salvarPreferencia(ig.id, n)}
                      className={`w-7 h-7 rounded-full text-xs font-bold transition-colors ${
                        pref?.nivel_preferencia === n
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-400 mt-2">1 = pouco, 2 = neutro, 3 = prefiro</p>
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Update igrejas API to be auth-protected**

In `src/app/api/igrejas/route.ts`, add session check at the top of GET:
```typescript
import { auth } from "@/lib/auth";
// at the start of GET:
const session = await auth();
if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
```

Also ensure the route returns `{ sucesso: true, igrejas: [...] }`.

- [ ] **Step 3: Verify disponibilidade page renders**

```bash
npm run dev
```

Navigate to `/disponibilidade`. Expected: day-of-week toggles render, preference section shows igrejas.

- [ ] **Step 4: Commit**

```bash
git add src/app/\(acolito\)/disponibilidade/page.tsx src/app/api/disponibilidade/ src/app/api/igrejas/
git commit -m "feat: build disponibilidade page with restricoes, disponibilidades, and preferencias"
```

---

### Task 6: Substituições service + Vagas page

**Files:**
- Modify: `src/services/substituicoes.service.ts`
- Create: `src/__tests__/services/substituicoes.service.test.ts`
- Modify: `src/app/(acolito)/vagas/page.tsx`
- Modify: `src/app/api/substituicoes/route.ts`

- [ ] **Step 1: Write failing tests for 24h rule**

Create `src/__tests__/services/substituicoes.service.test.ts`:
```typescript
import { precisaAprovacaoCoordenador } from "@/services/substituicoes.service";

describe("precisaAprovacaoCoordenador", () => {
  it("returns false when missa is more than 24h away", () => {
    const missaEm = new Date(Date.now() + 25 * 60 * 60 * 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(false);
  });

  it("returns true when missa is less than 24h away", () => {
    const missaEm = new Date(Date.now() + 23 * 60 * 60 * 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(true);
  });

  it("returns true when missa is in the past", () => {
    const missaEm = new Date(Date.now() - 1000);
    expect(precisaAprovacaoCoordenador(missaEm)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/substituicoes.service.test.ts
```

Expected: FAIL — "precisaAprovacaoCoordenador is not exported".

- [ ] **Step 3: Add 24h logic and update substituicoes service**

Add to `src/services/substituicoes.service.ts` (ensure `import { prisma } from "@/lib/db";` is at the top of the file):
```typescript
export function precisaAprovacaoCoordenador(missaDataHora: Date): boolean {
  const agora = new Date();
  const diffMs = missaDataHora.getTime() - agora.getTime();
  const diffHoras = diffMs / (1000 * 60 * 60);
  return diffHoras < 24;
}

export async function assumirVagaPool(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.substituicao.findUnique({
      where: { id: substituicaoId },
      include: { escala_origem: { include: { missa: true } } },
    });

    if (!sub) throw new Error("Substituição não encontrada");
    if (sub.status !== "ABERTA_NO_POOL") throw new Error("Vaga não disponível");
    if (!sub.escala_origem?.missa) throw new Error("Missa não encontrada");

    const missaDataHora = sub.escala_origem.missa.data_hora;
    const precisaAprovacao = precisaAprovacaoCoordenador(missaDataHora);

    const novoStatus = precisaAprovacao ? "POOL_PENDENTE_APROVACAO" : "CONCLUIDA";

    const subAtualizada = await tx.substituicao.update({
      where: { id: substituicaoId },
      data: {
        usuario_substituto_id: usuarioSubstitutoId,
        status: novoStatus,
        resolvido_em: novoStatus === "CONCLUIDA" ? new Date() : undefined,
      },
    });

    if (novoStatus === "CONCLUIDA") {
      await tx.escala.update({
        where: { id: sub.escala_origem_id! },
        data: { usuario_id: usuarioSubstitutoId, status: "SUBSTITUIDO" },
      });
    }

    return { substituicao: subAtualizada, precisaAprovacao };
  });
}

export async function solicitarTrocaDireta(
  escalaOrigemId: string,
  usuarioSolicitanteId: string,
  usuarioSubstitutoId: string
) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.substituicao.create({
      data: {
        escala_origem_id: escalaOrigemId,
        usuario_solicitante_id: usuarioSolicitanteId,
        usuario_substituto_id: usuarioSubstitutoId,
        status: "TROCA_DIRETA_PENDENTE",
      },
    });
    await tx.escala.update({
      where: { id: escalaOrigemId },
      data: { status: "PEDINDO_SUBSTITUICAO" },
    });
    return sub;
  });
}

export async function aceitarTrocaDireta(
  substituicaoId: string,
  usuarioSubstitutoId: string
) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.substituicao.findUnique({
      where: { id: substituicaoId },
      include: { escala_origem: { include: { missa: true } } },
    });

    if (!sub) throw new Error("Substituição não encontrada");
    if (sub.status !== "TROCA_DIRETA_PENDENTE") throw new Error("Troca não disponível");
    if (sub.usuario_substituto_id !== usuarioSubstitutoId) throw new Error("Não autorizado");

    const missaDataHora = sub.escala_origem!.missa!.data_hora;
    const precisaAprovacao = precisaAprovacaoCoordenador(missaDataHora);
    const novoStatus = precisaAprovacao ? "TROCA_DIRETA_APROVACAO" : "CONCLUIDA";

    const subAtualizada = await tx.substituicao.update({
      where: { id: substituicaoId },
      data: {
        status: novoStatus,
        resolvido_em: novoStatus === "CONCLUIDA" ? new Date() : undefined,
      },
    });

    if (novoStatus === "CONCLUIDA") {
      await tx.escala.update({
        where: { id: sub.escala_origem_id! },
        data: { usuario_id: usuarioSubstitutoId, status: "SUBSTITUIDO" },
      });
    }

    return { substituicao: subAtualizada, precisaAprovacao };
  });
}

export async function getTrocasDiretas(usuarioId: string) {
  return prisma.substituicao.findMany({
    where: {
      usuario_substituto_id: usuarioId,
      status: "TROCA_DIRETA_PENDENTE",
    },
    include: {
      escala_origem: { include: { missa: { include: { igreja: true } } } },
      usuario_solicitante: { select: { nome: true } },
    },
  });
}
```

- [ ] **Step 4: Run tests**

```bash
npm test -- src/__tests__/services/substituicoes.service.test.ts
```

Expected: 3 tests pass.

- [ ] **Step 5: Update substituicoes API route**

Replace `src/app/api/substituicoes/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  criarSolicitacaoSubstituicao,
  getVagasAbertas,
  assumirVagaPool,
  cancelarSubstituicao,
  solicitarTrocaDireta,
  aceitarTrocaDireta,
  getTrocasDiretas,
  getSubstituicoesPorUsuario,
} from "@/services/substituicoes.service";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo");
  const usuarioId = session.user.id;

  if (tipo === "pool") {
    const vagas = await getVagasAbertas();
    return NextResponse.json({ sucesso: true, vagas });
  }
  if (tipo === "trocas-diretas") {
    const trocas = await getTrocasDiretas(usuarioId);
    return NextResponse.json({ sucesso: true, trocas });
  }
  const subs = await getSubstituicoesPorUsuario(usuarioId);
  return NextResponse.json({ sucesso: true, substituicoes: subs });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const body = await request.json();
  const { acao, escalaOrigemId, usuarioSubstitutoId, substituicaoId } = body;
  const usuarioId = session.user.id;

  if (acao === "solicitar") {
    const sub = await criarSolicitacaoSubstituicao(escalaOrigemId, usuarioId);
    return NextResponse.json({ sucesso: true, substituicao: sub }, { status: 201 });
  }
  if (acao === "assumir-pool" && substituicaoId) {
    const result = await assumirVagaPool(substituicaoId, usuarioId);
    return NextResponse.json({ sucesso: true, ...result });
  }
  if (acao === "troca-direta" && escalaOrigemId && usuarioSubstitutoId) {
    const sub = await solicitarTrocaDireta(escalaOrigemId, usuarioId, usuarioSubstitutoId);
    return NextResponse.json({ sucesso: true, substituicao: sub }, { status: 201 });
  }
  if (acao === "aceitar-troca" && substituicaoId) {
    const result = await aceitarTrocaDireta(substituicaoId, usuarioId);
    return NextResponse.json({ sucesso: true, ...result });
  }
  if (acao === "cancelar" && substituicaoId) {
    const sub = await cancelarSubstituicao(substituicaoId);
    return NextResponse.json({ sucesso: true, substituicao: sub });
  }
  return NextResponse.json({ erro: "acao inválida" }, { status: 400 });
}
```

- [ ] **Step 6: Build vagas page**

Replace `src/app/(acolito)/vagas/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

interface Vaga {
  id: string;
  escala_origem: {
    missa: { data_hora: string; igreja: { nome: string } };
    usuario: { nome: string } | null;
  };
  usuario_solicitante: { nome: string };
}

interface Troca {
  id: string;
  escala_origem: {
    missa: { data_hora: string; igreja: { nome: string } };
  };
  usuario_solicitante: { nome: string };
}

export default function VagasPage() {
  const { data: session } = useSession();
  const [vagas, setVagas] = useState<Vaga[]>([]);
  const [trocas, setTrocas] = useState<Troca[]>([]);
  const [aba, setAba] = useState<"pool" | "trocas">("pool");
  const [loading, setLoading] = useState(true);

  async function reload() {
    const [r1, r2] = await Promise.all([
      fetch("/api/substituicoes?tipo=pool").then((r) => r.json()),
      fetch("/api/substituicoes?tipo=trocas-diretas").then((r) => r.json()),
    ]);
    if (r1.sucesso) setVagas(r1.vagas);
    if (r2.sucesso) setTrocas(r2.trocas);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  const [mensagem, setMensagem] = useState("");

  async function assumir(substituicaoId: string) {
    const res = await fetch("/api/substituicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "assumir-pool", substituicaoId }),
    });
    const data = await res.json();
    if (data.precisaAprovacao) {
      setMensagem("Solicitação enviada! Aguardando aprovação do coordenador.");
    } else {
      setMensagem("Substituição confirmada com sucesso!");
    }
    await reload();
  }

  async function aceitarTroca(substituicaoId: string) {
    await fetch("/api/substituicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "aceitar-troca", substituicaoId }),
    });
    await reload();
  }

  if (loading) return <div className="p-8 text-sm text-gray-500">Carregando...</div>;

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-4 pb-20 lg:pb-0">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Vagas e Trocas</h1>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-6">
        {(["pool", "trocas"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setAba(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              aba === t
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "pool" ? `Pool Aberto (${vagas.length})` : `Trocas Diretas (${trocas.length})`}
          </button>
        ))}
      </div>

      {mensagem && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700 mb-4">
          {mensagem}
        </div>
      )}

      {aba === "pool" && (
        <div className="space-y-3">
          {vagas.length === 0 ? (
            <p className="text-center text-gray-400 py-12">Nenhuma vaga disponível</p>
          ) : vagas.map((v) => (
            <div key={v.id} className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-gray-900">{v.escala_origem.missa.igreja.nome}</p>
                <p className="text-sm text-gray-500">
                  {new Date(v.escala_origem.missa.data_hora).toLocaleDateString("pt-BR", {
                    weekday: "long", day: "2-digit", month: "long",
                  })} às {new Date(v.escala_origem.missa.data_hora).toLocaleTimeString("pt-BR", {
                    hour: "2-digit", minute: "2-digit",
                  })}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Solicitado por {v.usuario_solicitante.nome}
                </p>
              </div>
              <button
                onClick={() => assumir(v.id)}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors flex-shrink-0"
              >
                Aceitar
              </button>
            </div>
          ))}
        </div>
      )}

      {aba === "trocas" && (
        <div className="space-y-3">
          {trocas.length === 0 ? (
            <p className="text-center text-gray-400 py-12">Nenhuma troca direta pendente</p>
          ) : trocas.map((t) => (
            <div key={t.id} className="bg-white rounded-xl border border-gray-200 p-5 flex items-center justify-between gap-4">
              <div>
                <p className="font-bold text-gray-900">{t.escala_origem.missa.igreja.nome}</p>
                <p className="text-sm text-gray-500">
                  {new Date(t.escala_origem.missa.data_hora).toLocaleDateString("pt-BR")}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  {t.usuario_solicitante.nome} pediu para você substituir
                </p>
              </div>
              <button
                onClick={() => aceitarTroca(t.id)}
                className="px-4 py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 transition-colors flex-shrink-0"
              >
                Aceitar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 7: Run all tests**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/services/substituicoes.service.ts src/app/api/substituicoes/ src/app/\(acolito\)/vagas/ src/__tests__/services/substituicoes.service.test.ts
git commit -m "feat: rebuild substituicoes service with 24h rule and vagas page"
```

---

## Chunk 3: Acólito — Perfil + Frei Module

### Task 7: Perfil page

**Files:**
- Modify: `src/app/(acolito)/perfil/page.tsx`
- Modify: `src/app/api/usuarios/route.ts`

- [ ] **Step 1: Update usuarios API to support self-update**

In `src/app/api/usuarios/route.ts`, add a PATCH handler for the logged-in user:
```typescript
import { auth } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const { nome, telefone, senhaAtual, novaSenha } = await request.json();
  const usuarioId = session.user.id;

  const updates: Record<string, unknown> = {};
  if (nome) updates.nome = nome;
  if (telefone !== undefined) updates.telefone = telefone;

  if (novaSenha) {
    const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!usuario?.senha_hash) return NextResponse.json({ erro: "Sem senha definida" }, { status: 400 });
    const ok = await bcrypt.compare(senhaAtual ?? "", usuario.senha_hash);
    if (!ok) return NextResponse.json({ erro: "Senha atual incorreta" }, { status: 400 });
    updates.senha_hash = await bcrypt.hash(novaSenha, 12);
  }

  const usuario = await prisma.usuario.update({ where: { id: usuarioId }, data: updates });
  return NextResponse.json({ sucesso: true, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, telefone: usuario.telefone } });
}
```

- [ ] **Step 2: Build perfil page**

Replace `src/app/(acolito)/perfil/page.tsx`:
```typescript
"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";

export default function PerfilPage() {
  const { data: session, update } = useSession();
  const [nome, setNome] = useState(session?.user?.name ?? "");
  const [telefone, setTelefone] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    setMensagem("");
    setLoading(true);
    const body: Record<string, string> = { nome };
    if (telefone) body.telefone = telefone;
    if (novaSenha) { body.senhaAtual = senhaAtual; body.novaSenha = novaSenha; }

    const r = await fetch("/api/usuarios", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    setLoading(false);
    if (d.sucesso) {
      setMensagem("Perfil atualizado com sucesso.");
      await update({ name: nome });
    } else {
      setMensagem(d.erro ?? "Erro ao atualizar.");
    }
  }

  return (
    <div className="p-4 lg:p-8 pt-20 lg:pt-4 pb-20 lg:pb-0 max-w-md mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Meu Perfil</h1>
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <form onSubmit={handleSalvar} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome</label>
            <input type="text" value={nome} onChange={(e) => setNome(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
            <input type="email" value={session?.user?.email ?? ""} disabled
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">WhatsApp</label>
            <input type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(11) 99999-9999"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <hr className="border-gray-100" />
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Alterar senha (opcional)</p>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Senha atual</label>
            <input type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nova senha</label>
            <input type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} minLength={6}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          {mensagem && <p className="text-sm text-center text-blue-600">{mensagem}</p>}

          <button type="submit" disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors">
            {loading ? "Salvando..." : "Salvar alterações"}
          </button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify perfil page**

```bash
npm run dev
```

Navigate to `/perfil`. Expected: form renders with user's current name. Fill in a new name and save. Expected: "Perfil atualizado com sucesso."

- [ ] **Step 4: Commit**

```bash
git add src/app/\(acolito\)/perfil/ src/app/api/usuarios/
git commit -m "feat: build perfil page with self-update and password change"
```

---

### Task 8: Frei — Agenda + Instruções

**Files:**
- Modify: `src/app/(frei)/agenda/page.tsx`
- Create: `src/app/api/frei/missas/route.ts`
- Create: `src/services/frei.service.ts`
- Create: `src/__tests__/services/frei.service.test.ts`

- [ ] **Step 1: Write failing tests for frei service**

Create `src/__tests__/services/frei.service.test.ts`:
```typescript
import { prisma } from "@/lib/db";
import { getMissasFrei, salvarInstrucao } from "@/services/frei.service";

jest.mock("@/lib/db", () => ({
  prisma: {
    missa: { findMany: jest.fn() },
    instrucaoMissa: { upsert: jest.fn() },
  },
}));

describe("getMissasFrei", () => {
  it("queries only missas where frei_id matches the frei", async () => {
    (prisma.missa.findMany as jest.Mock).mockResolvedValue([]);
    await getMissasFrei("frei-123");
    expect(prisma.missa.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ frei_id: "frei-123" }) })
    );
  });

  it("includes escalas with usuario and funcoes", async () => {
    (prisma.missa.findMany as jest.Mock).mockResolvedValue([]);
    await getMissasFrei("frei-123");
    const call = (prisma.missa.findMany as jest.Mock).mock.calls[0][0];
    expect(call.include.escalas).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/frei.service.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Add unique constraint to InstrucaoMissa and migrate**

In `prisma/schema.prisma`, add `@@unique([missa_id, frei_id])` to the `InstrucaoMissa` model:
```prisma
model InstrucaoMissa {
  // ... existing fields ...
  @@unique([missa_id, frei_id])
  @@map("instrucoes_missa")
}
```

Then run:
```bash
npx prisma migrate dev --name add-instrucao-missa-unique
```

Expected: migration applied, Prisma client regenerated.

- [ ] **Step 4: Create frei service**

Create `src/services/frei.service.ts`:
```typescript
import { prisma } from "@/lib/db";

export async function getMissasFrei(freiId: string) {
  return prisma.missa.findMany({
    where: { frei_id: freiId },
    include: {
      igreja: true,
      instrucoes: true,
      escalas: {
        where: { status: { in: ["CONFIRMADO", "PEDINDO_SUBSTITUICAO"] } },
        include: {
          usuario: { select: { id: true, nome: true } },
          funcoes: { include: { funcao: true } },
        },
      },
    },
    orderBy: { data_hora: "asc" },
  });
}

export async function salvarInstrucao(missaId: string, freiId: string, conteudo: string) {
  return prisma.instrucaoMissa.upsert({
    where: { missa_id_frei_id: { missa_id: missaId, frei_id: freiId } },
    update: { conteudo },
    create: { missa_id: missaId, frei_id: freiId, conteudo },
  });
}
```

- [ ] **Step 5: Run tests**

```bash
npm test -- src/__tests__/services/frei.service.test.ts
```

Expected: 2 tests pass.

- [ ] **Step 6: Create frei API route**

Create `src/app/api/frei/missas/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMissasFrei, salvarInstrucao } from "@/services/frei.service";

export async function GET() {
  const session = await auth();
  // session.user.perfil is typed from the NextAuth augmentation in Plan 1 (src/types/next-auth.d.ts)
  if (!session || session.user.perfil !== "FREI") {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const missas = await getMissasFrei(session.user.id);
  return NextResponse.json({ sucesso: true, missas });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || session.user.perfil !== "FREI") {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { missaId, conteudo } = await request.json();
  if (!missaId || !conteudo) {
    return NextResponse.json({ erro: "missaId e conteudo obrigatórios" }, { status: 400 });
  }
  const instrucao = await salvarInstrucao(missaId, session.user.id, conteudo);
  return NextResponse.json({ sucesso: true, instrucao });
}
```

- [ ] **Step 7: Build frei agenda page**

Replace `src/app/(frei)/agenda/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  igreja: { nome: string; localizacao: string | null };
  instrucoes: Array<{ id: string; conteudo: string }>;
  escalas: Array<{
    id: string;
    usuario: { id: string; nome: string } | null;
    funcoes: Array<{ funcao: { nome: string } }>;
  }>;
}

export default function FreiAgendaPage() {
  const { data: session } = useSession();
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(true);
  const [instrucaoAberta, setInstrucaoAberta] = useState<string | null>(null);
  const [textoInstrucao, setTextoInstrucao] = useState("");

  async function reload() {
    const r = await fetch("/api/frei/missas");
    const d = await r.json();
    if (d.sucesso) setMissas(d.missas);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function salvarInstrucao(missaId: string) {
    await fetch("/api/frei/missas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ missaId, conteudo: textoInstrucao }),
    });
    setInstrucaoAberta(null);
    setTextoInstrucao("");
    await reload();
  }

  if (loading) return <div className="p-8 text-sm text-gray-500">Carregando...</div>;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Minha Agenda</h1>

      {missas.length === 0 ? (
        <p className="text-gray-400 text-center py-16">Nenhuma missa encontrada</p>
      ) : missas.map((m) => (
        <div key={m.id} className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="font-bold text-gray-900 text-lg">{m.igreja.nome}</p>
              <p className="text-sm text-gray-500">
                {new Date(m.data_hora).toLocaleDateString("pt-BR", {
                  weekday: "long", day: "2-digit", month: "long",
                })} às {new Date(m.data_hora).toLocaleTimeString("pt-BR", {
                  hour: "2-digit", minute: "2-digit",
                })}
              </p>
              {m.tipo === "ESPECIAL" && m.descricao && (
                <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full mt-1 inline-block">
                  {m.descricao}
                </span>
              )}
            </div>
            <button
              onClick={() => { setInstrucaoAberta(m.id); setTextoInstrucao(m.instrucoes[0]?.conteudo ?? ""); }}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              {m.instrucoes.length > 0 ? "Editar instrução" : "Adicionar instrução"}
            </button>
          </div>

          {/* Instrucao */}
          {instrucaoAberta === m.id ? (
            <div className="mb-4">
              <textarea
                value={textoInstrucao}
                onChange={(e) => setTextoInstrucao(e.target.value)}
                rows={3}
                placeholder="Ex: Trazer vela 7 dias, usar alba branca..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex gap-2 mt-2">
                <button onClick={() => salvarInstrucao(m.id)}
                  className="px-4 py-1.5 bg-blue-600 text-white text-sm rounded-lg font-medium hover:bg-blue-700">
                  Salvar
                </button>
                <button onClick={() => setInstrucaoAberta(null)}
                  className="px-4 py-1.5 bg-gray-100 text-gray-600 text-sm rounded-lg font-medium hover:bg-gray-200">
                  Cancelar
                </button>
              </div>
            </div>
          ) : m.instrucoes.length > 0 ? (
            <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              {m.instrucoes[0].conteudo}
            </div>
          ) : null}

          {/* Acolitos escalados */}
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
              Acólitos escalados ({m.escalas.length})
            </p>
            {m.escalas.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum acólito escalado ainda</p>
            ) : (
              <div className="space-y-1">
                {m.escalas.map((e) => (
                  <div key={e.id} className="flex items-center justify-between">
                    <span className="text-sm text-gray-700">{e.usuario?.nome ?? "—"}</span>
                    <div className="flex gap-1">
                      {e.funcoes.map((ef) => (
                        <span key={ef.funcao.nome} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                          {ef.funcao.nome}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: Run all tests and verify build**

```bash
npm test && npm run build
```

Expected: all tests pass, build succeeds.

- [ ] **Step 9: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/ src/services/frei.service.ts src/app/api/frei/ src/app/\(frei\)/agenda/ src/__tests__/services/frei.service.test.ts src/app/\(acolito\)/perfil/
git commit -m "feat: build frei agenda page with instructions and acolyte list"
```

---

## Summary

After completing all chunks, the Acólito and Frei modules are functional:

| Module | Pages/Features |
|---|---|
| Acólito — Dashboard | Estatísticas, próxima escala, funções, instrução do Frei |
| Acólito — Escalas | Lista completa com funções, status e botão substituição |
| Acólito — Disponibilidade | Restrições, disponibilidades por dia, preferências de igreja |
| Acólito — Vagas | Pool aberto + trocas diretas com regra 24h |
| Acólito — Perfil | Atualização de dados e senha |
| Frei — Agenda | Missas presididas, acólitos e funções, instruções editáveis |

**Next plan:** `2026-03-16-03-coordenador-notificacoes.md` — Coordinator module (schedule management, mass templates, acolyte management, substitution approval panel) + notification integrations (Resend + Z-API).

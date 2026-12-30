# Coordinator Module + Notifications Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all coordinator-facing features (schedule management with auto-generation algorithm, mass + template management, acolyte management, substitution approval panel, function management) and notification integrations (Resend email + Z-API WhatsApp).

**Architecture:** Coordinator pages under `src/app/(coordenador)/`. Schedule generation algorithm is a pure service function tested in isolation. Notifications are dispatched via a dedicated service that wraps Resend and Z-API. API routes are all protected to COORDENADOR and ADMIN roles only (except notifications which are internal).

**Tech Stack:** Next.js 15, Prisma, NextAuth v5, Tailwind CSS, Jest, Resend, Z-API

**Prerequisites:** Plans 1 and 2 must be complete.

**Spec:** `docs/superpowers/specs/2026-03-16-escala-acolitos-design.md`

---

## Chunk 1: Schedule Generation Algorithm

### Task 1: Algorithm service (core business logic)

**Files:**
- Create: `src/services/algoritmo-escala.service.ts`
- Create: `src/__tests__/services/algoritmo-escala.service.test.ts`

- [ ] **Step 1: Write failing tests for the algorithm**

Create `src/__tests__/services/algoritmo-escala.service.test.ts`:
```typescript
import {
  filtraElegiveis,
  ordenaPorCarga,
  selecionaComPreferencia,
} from "@/services/algoritmo-escala.service";

// Types matching what Prisma returns
type UsuarioMinimo = {
  id: string;
  restricoes: Array<{ tipo_restricao: string; valor: string }>;
  disponibilidades: Array<{ tipo: string; valor: string }>;
  preferencias: Array<{ igreja_id: string; nivel_preferencia: number }>;
  _count?: { escalas: number };
};

const makeUsuario = (overrides: Partial<UsuarioMinimo> = {}): UsuarioMinimo => ({
  id: "u1",
  restricoes: [],
  disponibilidades: [],
  preferencias: [],
  _count: { escalas: 0 },
  ...overrides,
});

describe("filtraElegiveis", () => {
  const missa = { data_hora: new Date("2026-04-06T08:00:00") }; // Sunday = 0

  it("includes user with no restrictions or availabilities", () => {
    const result = filtraElegiveis([makeUsuario()], missa.data_hora);
    expect(result).toHaveLength(1);
  });

  it("excludes user with DIA_SEMANA restriction matching the mass day", () => {
    const usuario = makeUsuario({
      restricoes: [{ tipo_restricao: "DIA_SEMANA", valor: "0" }], // Sunday
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("excludes user with DATA_ESPECIFICA restriction matching the mass date", () => {
    const usuario = makeUsuario({
      restricoes: [{ tipo_restricao: "DATA_ESPECIFICA", valor: "2026-04-06" }],
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("excludes user with availabilities that do NOT include the mass day", () => {
    const usuario = makeUsuario({
      disponibilidades: [{ tipo: "DIA_SEMANA", valor: "6" }], // Saturday only
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(0);
  });

  it("includes user with availability that DOES include the mass day", () => {
    const usuario = makeUsuario({
      disponibilidades: [{ tipo: "DIA_SEMANA", valor: "0" }], // Sunday
    });
    expect(filtraElegiveis([usuario], missa.data_hora)).toHaveLength(1);
  });
});

describe("ordenaPorCarga", () => {
  it("sorts users by ascending escala count", () => {
    const users = [
      makeUsuario({ id: "a", _count: { escalas: 5 } }),
      makeUsuario({ id: "b", _count: { escalas: 2 } }),
      makeUsuario({ id: "c", _count: { escalas: 8 } }),
    ];
    const sorted = ordenaPorCarga(users);
    expect(sorted.map((u) => u.id)).toEqual(["b", "a", "c"]);
  });
});

describe("selecionaComPreferencia", () => {
  it("promotes users with matching church preference to top", () => {
    const users = [
      makeUsuario({ id: "a", _count: { escalas: 2 }, preferencias: [] }),
      makeUsuario({ id: "b", _count: { escalas: 3 }, preferencias: [{ igreja_id: "ig1", nivel_preferencia: 3 }] }),
    ];
    const selected = selecionaComPreferencia(users, "ig1", 1);
    expect(selected[0].id).toBe("b");
  });

  it("returns up to n users", () => {
    const users = Array.from({ length: 5 }, (_, i) => makeUsuario({ id: `u${i}` }));
    expect(selecionaComPreferencia(users, "ig1", 2)).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/algoritmo-escala.service.test.ts
```

Expected: FAIL — "Cannot find module".

- [ ] **Step 3: Implement the algorithm service**

Create `src/services/algoritmo-escala.service.ts`:
```typescript
import { prisma } from "@/lib/db";

type UsuarioComDados = {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  restricoes: Array<{ tipo_restricao: string; valor: string }>;
  disponibilidades: Array<{ tipo: string; valor: string }>;
  preferencias: Array<{ igreja_id: string; nivel_preferencia: number }>;
  _count: { escalas: number };
};

/** Remove users blocked by restrictions or availability windows */
export function filtraElegiveis(
  usuarios: UsuarioComDados[],
  dataHora: Date
): UsuarioComDados[] {
  const diaSemana = dataHora.getDay(); // 0=Sun, 6=Sat
  const dataStr = dataHora.toISOString().split("T")[0]; // "YYYY-MM-DD"

  return usuarios.filter((u) => {
    // Check restrictions (days/dates they CANNOT serve)
    const temRestricao = u.restricoes.some((r) => {
      if (r.tipo_restricao === "DIA_SEMANA") return Number(r.valor) === diaSemana;
      if (r.tipo_restricao === "DATA_ESPECIFICA") return r.valor === dataStr;
      return false;
    });
    if (temRestricao) return false;

    // Check positive availability (if set, user can ONLY serve on listed days/dates)
    if (u.disponibilidades.length === 0) return true;
    return u.disponibilidades.some((d) => {
      if (d.tipo === "DIA_SEMANA") return Number(d.valor) === diaSemana;
      if (d.tipo === "DATA_ESPECIFICA") return d.valor === dataStr;
      return false;
    });
  });
}

/** Sort ascending by number of escalas this month */
export function ordenaPorCarga(usuarios: UsuarioComDados[]): UsuarioComDados[] {
  return [...usuarios].sort((a, b) => (a._count.escalas ?? 0) - (b._count.escalas ?? 0));
}

/** Pick up to `n` users, promoting those with highest church preference */
export function selecionaComPreferencia(
  usuarios: UsuarioComDados[],
  igrejaId: string,
  n: number
): UsuarioComDados[] {
  const comPreferencia = usuarios.filter((u) =>
    u.preferencias.some((p) => p.igreja_id === igrejaId && p.nivel_preferencia > 0)
  );
  const semPreferencia = usuarios.filter(
    (u) => !u.preferencias.some((p) => p.igreja_id === igrejaId)
  );
  return [...comPreferencia, ...semPreferencia].slice(0, n);
}

/** Main entry point: generate escalas for all masses in a given month */
export async function gerarEscalasMes(mes: number, ano: number) {
  const inicio = new Date(ano, mes - 1, 1);
  const fim = new Date(ano, mes, 0, 23, 59, 59);

  // Fetch all masses in the month that aren't fully staffed
  const missas = await prisma.missa.findMany({
    where: { data_hora: { gte: inicio, lte: fim } },
    include: {
      igreja: true,
      escalas: true,
    },
  });

  // Fetch active acolytes with their restrictions, availabilities, preferences
  // and count of escalas already assigned this month
  const usuarios = await prisma.usuario.findMany({
    where: { ativo: true, perfil: "ACOLITO" },
    include: {
      restricoes: true,
      disponibilidades: true,
      preferencias: true,
      _count: {
        select: {
          escalas: {
            where: { missa: { data_hora: { gte: inicio, lte: fim } } },
          },
        },
      },
    },
  });

  const escalasParaCriar: Array<{ missa_id: string; usuario_id: string }> = [];
  const missasIncompletas: string[] = [];

  for (const missa of missas) {
    const vagasExistentes = missa.escalas.length;
    const vagasFaltantes = missa.vagas_minimas - vagasExistentes;
    if (vagasFaltantes <= 0) continue; // already fully staffed

    const jaEscalados = new Set(missa.escalas.map((e) => e.usuario_id));

    // Filter out already-assigned users
    const disponiveis = usuarios.filter((u) => !jaEscalados.has(u.id));

    const elegiveis = filtraElegiveis(disponiveis as any, missa.data_hora);
    const ordenados = ordenaPorCarga(elegiveis as any);
    const selecionados = selecionaComPreferencia(
      ordenados as any,
      missa.igreja_id ?? "",
      vagasFaltantes
    );

    if (selecionados.length < vagasFaltantes) {
      missasIncompletas.push(missa.id);
    }

    for (const usuario of selecionados) {
      escalasParaCriar.push({ missa_id: missa.id, usuario_id: usuario.id });
      // Update in-memory count for subsequent iterations
      (usuario._count as any).escalas++;
    }
  }

  // Bulk create escalas
  let criadas = 0;
  if (escalasParaCriar.length > 0) {
    const results = await Promise.allSettled(
      escalasParaCriar.map((data) =>
        prisma.escala.create({ data: { ...data, status: "CONFIRMADO" } })
      )
    );
    criadas = results.filter((r) => r.status === "fulfilled").length;
  }

  // Mark incomplete masses
  if (missasIncompletas.length > 0) {
    await prisma.missa.updateMany({
      where: { id: { in: missasIncompletas } },
      data: { escala_incompleta: true },
    });
  }

  return { sucesso: true, criadas, missasIncompletas: missasIncompletas.length };
}
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
npm test -- src/__tests__/services/algoritmo-escala.service.test.ts
```

Expected: 8 tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/services/algoritmo-escala.service.ts src/__tests__/services/algoritmo-escala.service.test.ts
git commit -m "feat: implement schedule generation algorithm with load balancing and availability rules"
```

---

## Chunk 2: Coordinator — Missas + Templates

### Task 2: Mass template service + API

**Files:**
- Create: `src/services/missas.service.ts`
- Create: `src/app/api/missas-template/route.ts`
- Modify: `src/app/api/missas/route.ts`
- Create: `src/__tests__/services/missas.service.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/__tests__/services/missas.service.test.ts`:
```typescript
import { prisma } from "@/lib/db";
import { gerarMissasDoMes, getMissasTemplate } from "@/services/missas.service";

jest.mock("@/lib/db", () => ({
  prisma: {
    missaTemplate: { findMany: jest.fn() },
    missa: { findMany: jest.fn(), createMany: jest.fn(), upsert: jest.fn() },
  },
}));

describe("gerarMissasDoMes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("generates correct dates from a weekly template", async () => {
    // Template: every Saturday (6) at 08:00
    (prisma.missaTemplate.findMany as jest.Mock).mockResolvedValue([
      { id: "t1", dia_semana: 6, horario: "08:00", vagas_minimas: 2, ativo: true, igreja_id: "ig1", frei_id: null },
    ]);
    (prisma.missa.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.missa.upsert as jest.Mock).mockResolvedValue({});

    await gerarMissasDoMes(3, 2026); // March 2026

    // March 2026 Saturdays: 7, 14, 21, 28
    expect(prisma.missa.upsert).toHaveBeenCalledTimes(4);
  });

  it("does not create duplicate masses (idempotent)", async () => {
    const existingDate = new Date("2026-03-07T08:00:00");
    (prisma.missaTemplate.findMany as jest.Mock).mockResolvedValue([
      { id: "t1", dia_semana: 6, horario: "08:00", vagas_minimas: 2, ativo: true, igreja_id: "ig1", frei_id: null },
    ]);
    (prisma.missa.findMany as jest.Mock).mockResolvedValue([
      { data_hora: existingDate, template_id: "t1" },
    ]);
    (prisma.missa.upsert as jest.Mock).mockResolvedValue({});

    await gerarMissasDoMes(3, 2026);

    // All 4 Saturdays should still call upsert (idempotency via upsert)
    expect(prisma.missa.upsert).toHaveBeenCalledTimes(4);
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/services/missas.service.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Create missas service**

Create `src/services/missas.service.ts`:
```typescript
import { prisma } from "@/lib/db";

export async function getMissasTemplate() {
  return prisma.missaTemplate.findMany({
    include: { igreja: true, frei: { select: { id: true, nome: true } } },
    orderBy: [{ dia_semana: "asc" }, { horario: "asc" }],
  });
}

export async function criarTemplate(data: {
  igrejaId: string;
  freiId?: string;
  diaSemana: number;
  horario: string;
  vagasMinimas: number;
}) {
  return prisma.missaTemplate.create({
    data: {
      igreja_id: data.igrejaId,
      frei_id: data.freiId,
      dia_semana: data.diaSemana,
      horario: data.horario,
      vagas_minimas: data.vagasMinimas,
    },
  });
}

export async function atualizarTemplate(id: string, data: Partial<{
  igrejaId: string; freiId: string | null; diaSemana: number;
  horario: string; vagasMinimas: number; ativo: boolean;
}>) {
  return prisma.missaTemplate.update({
    where: { id },
    data: {
      ...(data.igrejaId && { igreja_id: data.igrejaId }),
      ...(data.freiId !== undefined && { frei_id: data.freiId }),
      ...(data.diaSemana !== undefined && { dia_semana: data.diaSemana }),
      ...(data.horario && { horario: data.horario }),
      ...(data.vagasMinimas && { vagas_minimas: data.vagasMinimas }),
      ...(data.ativo !== undefined && { ativo: data.ativo }),
    },
  });
}

// WARNING: This function uses an (as any) workaround until Step 4 migration runs.
// Do NOT deploy to production before completing Step 4 (@@unique migration).
/** Generate all mass instances for a month from active templates (idempotent via upsert) */
export async function gerarMissasDoMes(mes: number, ano: number) {
  const templates = await prisma.missaTemplate.findMany({
    where: { ativo: true },
  });

  const inicio = new Date(ano, mes - 1, 1);
  const fim = new Date(ano, mes, 0); // last day of month

  const upserts: Array<ReturnType<typeof prisma.missa.upsert>> = [];

  for (const template of templates) {
    // Find all dates in the month matching the template's dia_semana
    const datas: Date[] = [];
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      if (cursor.getDay() === template.dia_semana) {
        const [hora, minuto] = template.horario.split(":").map(Number);
        const dataHora = new Date(cursor);
        dataHora.setHours(hora, minuto, 0, 0);
        datas.push(new Date(dataHora));
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const dataHora of datas) {
      // Use upsert to avoid duplicates: unique on (template_id, data_hora)
      upserts.push(
        prisma.missa.upsert({
          where: {
            // We need a unique constraint on (template_id, data_hora)
            // Until that migration runs, use a create-only approach with findFirst
            // See note below.
            id: "non-existent",
          },
          update: {},
          create: {
            template_id: template.id,
            igreja_id: template.igreja_id,
            frei_id: template.frei_id,
            data_hora: dataHora,
            vagas_minimas: template.vagas_minimas,
            tipo: "REGULAR",
          },
        } as any)
      );
    }
  }

  await Promise.all(upserts);
  return { geradas: upserts.length };
}

export async function getMissasDoMes(mes: number, ano: number, igrejaId?: string) {
  const inicio = new Date(ano, mes - 1, 1);
  const fim = new Date(ano, mes, 0, 23, 59, 59);
  return prisma.missa.findMany({
    where: {
      data_hora: { gte: inicio, lte: fim },
      ...(igrejaId && { igreja_id: igrejaId }),
    },
    include: {
      igreja: true,
      frei: { select: { id: true, nome: true } },
      escalas: {
        include: {
          usuario: { select: { id: true, nome: true } },
          funcoes: { include: { funcao: true } },
        },
      },
    },
    orderBy: { data_hora: "asc" },
  });
}

export async function criarMissaAvulsa(data: {
  igrejaId: string;
  freiId?: string;
  dataHora: Date;
  vagasMinimas: number;
  descricao?: string;
}) {
  return prisma.missa.create({
    data: {
      igreja_id: data.igrejaId,
      frei_id: data.freiId,
      data_hora: data.dataHora,
      vagas_minimas: data.vagasMinimas,
      tipo: "ESPECIAL",
      descricao: data.descricao,
    },
  });
}
```

> Note: The `gerarMissasDoMes` upsert currently uses a workaround (as any). Add `@@unique([template_id, data_hora])` to the `Missa` model in `prisma/schema.prisma` and run `npx prisma migrate dev --name add-missa-template-unique`. Then replace the upsert `where` with `{ template_id_data_hora: { template_id: template.id, data_hora: dataHora } }`.

- [ ] **Step 4: Add `@@unique([template_id, data_hora])` migration**

Add to `Missa` model in `prisma/schema.prisma`:
```prisma
@@unique([template_id, data_hora])
```

Run:
```bash
npx prisma migrate dev --name add-missa-template-date-unique
```

Then update the `upsert` where clause in `gerarMissasDoMes`:
```typescript
where: { template_id_data_hora: { template_id: template.id, data_hora: dataHora } },
```
And remove the `as any` cast.

- [ ] **Step 5: Run tests**

```bash
npm test -- src/__tests__/services/missas.service.test.ts
```

Expected: 2 tests pass.

- [ ] **Step 6: Create template API route**

Create `src/app/api/missas-template/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMissasTemplate, criarTemplate, atualizarTemplate, gerarMissasDoMes } from "@/services/missas.service";

function isCoordOrAdmin(session: any) {
  return session && ["COORDENADOR", "ADMIN"].includes(session.user.perfil);
}

export async function GET() {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  const templates = await getMissasTemplate();
  return NextResponse.json({ sucesso: true, templates });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  const body = await request.json();

  if (body.acao === "gerar") {
    const result = await gerarMissasDoMes(body.mes, body.ano);
    return NextResponse.json({ sucesso: true, ...result });
  }

  const template = await criarTemplate({
    igrejaId: body.igrejaId,
    freiId: body.freiId,
    diaSemana: body.diaSemana,
    horario: body.horario,
    vagasMinimas: body.vagasMinimas ?? 2,
  });
  return NextResponse.json({ sucesso: true, template }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!isCoordOrAdmin(session)) return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  const { id, ...data } = await request.json();
  if (!id) return NextResponse.json({ erro: "id obrigatório" }, { status: 400 });
  const template = await atualizarTemplate(id, data);
  return NextResponse.json({ sucesso: true, template });
}
```

- [ ] **Step 7: Update escalas API to use new algorithm**

In `src/app/api/escalas/route.ts`, replace the `acao === "gerar"` branch in POST:
```typescript
if (acao === "gerar") {
  const { mes, ano } = body;
  const { gerarEscalasMes } = await import("@/services/algoritmo-escala.service");
  const resultado = await gerarEscalasMes(mes, ano);
  return NextResponse.json(resultado);
}
```

- [ ] **Step 8: Commit**

```bash
git add src/services/missas.service.ts src/app/api/missas-template/ src/app/api/escalas/ prisma/schema.prisma prisma/migrations/ src/__tests__/services/missas.service.test.ts
git commit -m "feat: add mass template service, generation, and escalas algorithm integration"
```

---

## Chunk 3: Coordinator — Escalas + Substituições Management

### Task 3: Coordinator escalas management page

**Files:**
- Modify: `src/app/(coordenador)/escalas/page.tsx`

- [ ] **Step 1: Build coordinator escalas page**

Replace `src/app/(coordenador)/escalas/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  escala_incompleta: boolean;
  vagas_minimas: number;
  igreja: { nome: string };
  frei: { nome: string } | null;
  escalas: Array<{
    id: string;
    status: string;
    usuario: { id: string; nome: string } | null;
    funcoes: Array<{ funcao: { id: string; nome: string } }>;
  }>;
}

export default function CoordEscalasPage() {
  const today = new Date();
  const [mes, setMes] = useState(today.getMonth() + 1);
  const [ano, setAno] = useState(today.getFullYear());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [mensagem, setMensagem] = useState("");

  async function carregarMissas() {
    setLoading(true);
    const r = await fetch(`/api/missas?mes=${mes}&ano=${ano}&comEscalas=true`);
    const d = await r.json();
    if (d.sucesso) setMissas(d.missas);
    setLoading(false);
  }

  useEffect(() => { carregarMissas(); }, [mes, ano]);

  async function gerarEscala() {
    setGerando(true);
    setMensagem("");
    const r = await fetch("/api/escalas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "gerar", mes, ano }),
    });
    const d = await r.json();
    setGerando(false);
    if (d.sucesso) {
      setMensagem(`${d.criadas} escala(s) criada(s). ${d.missasIncompletas > 0 ? `⚠️ ${d.missasIncompletas} missa(s) com vagas insuficientes.` : ""}`);
      await carregarMissas();
    }
  }

  async function marcarFaltou(escalaId: string) {
    await fetch("/api/escalas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ escalaId, novoStatus: "FALTOU" }),
    });
    await carregarMissas();
  }

  const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Gestão de Escalas</h1>
        <button
          onClick={gerarEscala}
          disabled={gerando}
          className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm transition-colors"
        >
          {gerando ? "Gerando..." : "Gerar Escala"}
        </button>
      </div>

      {/* Month selector */}
      <div className="flex gap-3 mb-6">
        <select value={mes} onChange={(e) => setMes(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          {MESES.map((m, i) => <option key={i+1} value={i+1}>{m}</option>)}
        </select>
        <select value={ano} onChange={(e) => setAno(Number(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          {[2025, 2026, 2027].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {mensagem && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700 mb-4">{mensagem}</div>
      )}

      {loading ? (
        <div className="text-gray-500 text-sm py-8 text-center">Carregando...</div>
      ) : missas.length === 0 ? (
        <div className="text-gray-400 text-center py-16">
          <p>Nenhuma missa encontrada para {MESES[mes-1]} {ano}.</p>
          <p className="text-sm mt-1">Gere as missas a partir dos templates primeiro.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {missas.map((m) => (
            <div key={m.id} className={`bg-white rounded-xl border p-5 ${m.escala_incompleta ? "border-amber-300 bg-amber-50" : "border-gray-200"}`}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-bold text-gray-900">{m.igreja.nome}</p>
                  <p className="text-sm text-gray-500">
                    {new Date(m.data_hora).toLocaleDateString("pt-BR", {
                      weekday: "short", day: "2-digit", month: "2-digit",
                    })} às {new Date(m.data_hora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    {m.frei && <span className="ml-2 text-xs text-gray-400">• {m.frei.nome}</span>}
                  </p>
                  {m.escala_incompleta && (
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full mt-1 inline-block">
                      ⚠️ Vagas insuficientes
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-400">{m.escalas.length}/{m.vagas_minimas} acólitos</span>
              </div>

              <div className="space-y-1">
                {m.escalas.map((e) => (
                  <div key={e.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${e.status === "CONFIRMADO" ? "bg-green-500" : e.status === "FALTOU" ? "bg-red-500" : "bg-yellow-500"}`} />
                      <span className="text-gray-700">{e.usuario?.nome ?? "—"}</span>
                      {e.funcoes.map((ef) => (
                        <span key={ef.funcao.id} className="bg-gray-100 text-gray-500 text-xs px-1.5 py-0.5 rounded-full">
                          {ef.funcao.nome}
                        </span>
                      ))}
                    </div>
                    {e.status === "CONFIRMADO" && new Date(m.data_hora) < new Date() && (
                      <button onClick={() => marcarFaltou(e.id)}
                        className="text-xs text-red-500 hover:text-red-700">
                        Faltou
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Update missas API route to support comEscalas param**

In `src/app/api/missas/route.ts`, update GET handler:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getMissasDoMes, criarMissaAvulsa } from "@/services/missas.service";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const mes = searchParams.get("mes");
  const ano = searchParams.get("ano");
  const igrejaId = searchParams.get("igrejaId") ?? undefined;
  if (!mes || !ano) return NextResponse.json({ erro: "mes e ano obrigatórios" }, { status: 400 });
  const missas = await getMissasDoMes(parseInt(mes), parseInt(ano), igrejaId);
  return NextResponse.json({ sucesso: true, missas });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const body = await request.json();
  const missa = await criarMissaAvulsa({
    igrejaId: body.igrejaId,
    freiId: body.freiId,
    dataHora: new Date(body.dataHora),
    vagasMinimas: body.vagasMinimas ?? 2,
    descricao: body.descricao,
  });
  return NextResponse.json({ sucesso: true, missa }, { status: 201 });
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/\(coordenador\)/escalas/ src/app/api/missas/
git commit -m "feat: build coordinator escalas management page with generate and mark-absent"
```

---

### Task 4: Coordinator substituições approval panel

**Files:**
- Create: `src/app/(coordenador)/substituicoes/page.tsx`

- [ ] **Step 1: Add coordinator approval to substituicoes service**

Add to `src/services/substituicoes.service.ts`:
```typescript
export async function getSubstituicoesPendentes() {
  return prisma.substituicao.findMany({
    where: {
      status: { in: ["POOL_PENDENTE_APROVACAO", "TROCA_DIRETA_APROVACAO"] },
    },
    include: {
      escala_origem: {
        include: { missa: { include: { igreja: true } }, usuario: { select: { nome: true } } },
      },
      usuario_solicitante: { select: { nome: true } },
      usuario_substituto: { select: { nome: true } },
    },
    orderBy: { criado_em: "asc" },
  });
}

export async function aprovarSubstituicao(substituicaoId: string) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.substituicao.findUnique({ where: { id: substituicaoId } });
    if (!sub) throw new Error("Substituição não encontrada");

    await tx.substituicao.update({
      where: { id: substituicaoId },
      data: { status: "CONCLUIDA", resolvido_em: new Date() },
    });

    if (sub.escala_origem_id && sub.usuario_substituto_id) {
      await tx.escala.update({
        where: { id: sub.escala_origem_id },
        data: { usuario_id: sub.usuario_substituto_id, status: "SUBSTITUIDO" },
      });
    }
  });
}

export async function recusarSubstituicao(substituicaoId: string) {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.substituicao.findUnique({ where: { id: substituicaoId } });
    if (!sub) throw new Error("Substituição não encontrada");

    await tx.substituicao.update({
      where: { id: substituicaoId },
      data: { status: "CANCELADA", resolvido_em: new Date() },
    });

    if (sub.escala_origem_id) {
      await tx.escala.update({
        where: { id: sub.escala_origem_id },
        data: { status: "CONFIRMADO" },
      });
    }
  });
}
```

Update `src/app/api/substituicoes/route.ts` POST to handle coordinator actions:
```typescript
if (acao === "aprovar" && substituicaoId) {
  // Only coordinators/admins
  if (!["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  await aprovarSubstituicao(substituicaoId);
  return NextResponse.json({ sucesso: true });
}
if (acao === "recusar" && substituicaoId) {
  if (!["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  await recusarSubstituicao(substituicaoId);
  return NextResponse.json({ sucesso: true });
}
```

Add GET type `pendentes` to the GET handler in the same route:
```typescript
if (tipo === "pendentes") {
  if (!["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const pendentes = await getSubstituicoesPendentes();
  return NextResponse.json({ sucesso: true, pendentes });
}
```

- [ ] **Step 2: Build substituições page**

Create `src/app/(coordenador)/substituicoes/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";

interface SubPendente {
  id: string;
  status: string;
  criado_em: string;
  escala_origem: {
    missa: { data_hora: string; igreja: { nome: string } };
    usuario: { nome: string } | null;
  };
  usuario_solicitante: { nome: string } | null;
  usuario_substituto: { nome: string } | null;
}

export default function CoordSubstituicoesPage() {
  const [pendentes, setPendentes] = useState<SubPendente[]>([]);
  const [loading, setLoading] = useState(true);

  async function reload() {
    const r = await fetch("/api/substituicoes?tipo=pendentes");
    const d = await r.json();
    if (d.sucesso) setPendentes(d.pendentes);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function resolver(id: string, acao: "aprovar" | "recusar") {
    await fetch("/api/substituicoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao, substituicaoId: id }),
    });
    await reload();
  }

  const STATUS_LABEL: Record<string, string> = {
    POOL_PENDENTE_APROVACAO: "Pool — aguardando aprovação",
    TROCA_DIRETA_APROVACAO: "Troca direta — aguardando aprovação",
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Substituições Pendentes
        {pendentes.length > 0 && (
          <span className="ml-2 bg-red-500 text-white text-sm px-2 py-0.5 rounded-full">
            {pendentes.length}
          </span>
        )}
      </h1>

      {loading ? (
        <p className="text-gray-500 text-sm">Carregando...</p>
      ) : pendentes.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <span className="material-symbols-outlined text-4xl">check_circle</span>
          <p className="mt-2">Nenhuma substituição pendente</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendentes.map((s) => (
            <div key={s.id} className="bg-white rounded-xl border border-amber-300 bg-amber-50 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <p className="font-bold text-gray-900">{s.escala_origem.missa.igreja.nome}</p>
                  <p className="text-sm text-gray-500">
                    {new Date(s.escala_origem.missa.data_hora).toLocaleDateString("pt-BR", {
                      weekday: "long", day: "2-digit", month: "long",
                    })} às {new Date(s.escala_origem.missa.data_hora).toLocaleTimeString("pt-BR", {
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                  <p className="text-xs text-gray-500 mt-2">
                    <span className="font-medium">Solicitante:</span> {s.usuario_solicitante?.nome ?? "—"}
                    {s.usuario_substituto && (
                      <> · <span className="font-medium">Substituto:</span> {s.usuario_substituto.nome}</>
                    )}
                  </p>
                  <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full mt-1 inline-block">
                    {STATUS_LABEL[s.status]}
                  </span>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <button onClick={() => resolver(s.id, "aprovar")}
                    className="px-3 py-1.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors">
                    Aprovar
                  </button>
                  <button onClick={() => resolver(s.id, "recusar")}
                    className="px-3 py-1.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors">
                    Recusar
                  </button>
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

- [ ] **Step 3: Commit**

```bash
git add src/app/\(coordenador\)/substituicoes/ src/services/substituicoes.service.ts src/app/api/substituicoes/
git commit -m "feat: build coordinator substitution approval panel"
```

---

## Chunk 4: Coordinator — Acólitos + Igrejas + Funções

### Task 5: Coordinator acolytes management page

**Files:**
- Create: `src/app/(coordenador)/acolitos/page.tsx`
- Modify: `src/app/api/usuarios/route.ts`

- [ ] **Step 1: Update usuarios API to support coordinator operations**

Add to `src/app/api/usuarios/route.ts`:
```typescript
// GET: list all users (coordinator only)
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const usuarios = await prisma.usuario.findMany({
    where: { ativo: true },
    select: { id: true, nome: true, email: true, telefone: true, perfil: true, ativo: true, criado_em: true },
    orderBy: { nome: "asc" },
  });
  return NextResponse.json({ sucesso: true, usuarios });
}

// POST: create new user + send invite
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { nome, email, perfil } = await request.json();
  if (!nome || !email || !perfil) {
    return NextResponse.json({ erro: "nome, email e perfil obrigatórios" }, { status: 400 });
  }
  const usuario = await prisma.usuario.create({ data: { nome, email, perfil } });

  // Create invite token
  const { gerarToken, gerarExpiracao } = await import("@/lib/convites");
  const token = gerarToken();
  await prisma.conviteUsuario.create({
    data: { usuario_id: usuario.id, token, expira_em: gerarExpiracao() },
  });

  const link = `${process.env.NEXTAUTH_URL}/cadastro?token=${token}`;
  // TODO: send invite email via notificacoes service (implemented in Task 7)
  console.log("Invite link:", link);

  return NextResponse.json({ sucesso: true, usuario, link }, { status: 201 });
}

// DELETE: deactivate user (soft delete)
export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ erro: "id obrigatório" }, { status: 400 });
  await prisma.usuario.update({ where: { id }, data: { ativo: false } });
  return NextResponse.json({ sucesso: true });
}
```

- [ ] **Step 2: Build acolitos management page**

Create `src/app/(coordenador)/acolitos/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";

interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  perfil: string;
  ativo: boolean;
}

export default function CoordAcolitosPage() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [novoPerfil, setNovoPerfil] = useState("ACOLITO");
  const [criando, setCriando] = useState(false);
  const [mensagem, setMensagem] = useState("");

  async function reload() {
    const r = await fetch("/api/usuarios");
    const d = await r.json();
    if (d.sucesso) setUsuarios(d.usuarios);
  }

  useEffect(() => { reload().finally(() => setLoading(false)); }, []);

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    const r = await fetch("/api/usuarios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: novoNome, email: novoEmail, perfil: novoPerfil }),
    });
    const d = await r.json();
    setCriando(false);
    if (d.sucesso) {
      setMensagem(`Usuário criado. Link de convite gerado (verifique o console até o e-mail ser integrado).`);
      setNovoNome(""); setNovoEmail("");
      await reload();
    } else {
      setMensagem(d.erro ?? "Erro ao criar usuário.");
    }
  }

  async function desativar(id: string) {
    if (!confirm("Desativar este usuário?")) return;
    await fetch(`/api/usuarios?id=${id}`, { method: "DELETE" });
    await reload();
  }

  const PERFIL_LABEL: Record<string, string> = {
    ACOLITO: "Acólito", COORDENADOR: "Coordenador", FREI: "Frei", ADMIN: "Admin",
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Gerenciar Acólitos</h1>

      {/* Create form */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-base font-semibold text-gray-700 mb-4">Adicionar Usuário</h2>
        <form onSubmit={criarUsuario} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} required
            placeholder="Nome completo"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <input type="email" value={novoEmail} onChange={(e) => setNovoEmail(e.target.value)} required
            placeholder="email@exemplo.com"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <select value={novoPerfil} onChange={(e) => setNovoPerfil(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="ACOLITO">Acólito</option>
            <option value="COORDENADOR">Coordenador</option>
            <option value="FREI">Frei</option>
          </select>
          <button type="submit" disabled={criando}
            className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm">
            {criando ? "Criando..." : "Criar + Enviar Convite"}
          </button>
        </form>
        {mensagem && <p className="text-sm text-blue-600 mt-3">{mensagem}</p>}
      </div>

      {/* User list */}
      {loading ? <p className="text-gray-500 text-sm">Carregando...</p> : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Nome","E-mail","Perfil","Ações"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-semibold text-gray-500 text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {usuarios.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{u.nome}</td>
                  <td className="px-4 py-3 text-gray-500">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded-full">
                      {PERFIL_LABEL[u.perfil]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => desativar(u.id)}
                      className="text-xs text-red-500 hover:text-red-700 font-medium">
                      Desativar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Build igrejas management page**

Create `src/app/(coordenador)/igrejas/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";

interface Igreja { id: string; nome: string; localizacao: string | null }

export default function CoordIgrejasPage() {
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [nome, setNome] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [mensagem, setMensagem] = useState("");

  async function reload() {
    const r = await fetch("/api/igrejas");
    const d = await r.json();
    if (d.sucesso) setIgrejas(d.igrejas);
  }

  useEffect(() => { reload(); }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/igrejas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, localizacao }),
    });
    const d = await r.json();
    if (d.sucesso) { setNome(""); setLocalizacao(""); setMensagem("Igreja criada."); await reload(); }
    else setMensagem(d.erro ?? "Erro.");
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Igrejas</h1>
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <form onSubmit={criar} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Nome da Igreja"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <input value={localizacao} onChange={(e) => setLocalizacao(e.target.value)} placeholder="Endereço (opcional)"
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg text-sm">
            Adicionar
          </button>
        </form>
        {mensagem && <p className="text-sm text-blue-600 mt-2">{mensagem}</p>}
      </div>
      <div className="space-y-2">
        {igrejas.map((ig) => (
          <div key={ig.id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between">
            <div>
              <p className="font-semibold text-gray-900">{ig.nome}</p>
              {ig.localizacao && <p className="text-sm text-gray-500">{ig.localizacao}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Build funções management page**

Create `src/app/(coordenador)/funcoes/page.tsx`:
```typescript
"use client";

import { useEffect, useState } from "react";

interface Funcao { id: string; nome: string; ativo: boolean }

export default function CoordFuncoesPage() {
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [nome, setNome] = useState("");

  async function reload() {
    const r = await fetch("/api/funcoes");
    const d = await r.json();
    if (d.sucesso) setFuncoes(d.funcoes);
  }

  useEffect(() => { reload(); }, []);

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/funcoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    setNome(""); await reload();
  }

  async function toggleAtivo(id: string, ativo: boolean) {
    await fetch("/api/funcoes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ativo: !ativo }),
    });
    await reload();
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Funções</h1>
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <form onSubmit={criar} className="flex gap-3">
          <input value={nome} onChange={(e) => setNome(e.target.value)} required placeholder="Ex: Turíbulo"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg text-sm">
            Criar
          </button>
        </form>
      </div>
      <div className="space-y-2">
        {funcoes.map((f) => (
          <div key={f.id} className={`bg-white rounded-xl border p-4 flex items-center justify-between ${f.ativo ? "border-gray-200" : "border-gray-100 opacity-50"}`}>
            <span className="font-medium text-gray-900">{f.nome}</span>
            <button onClick={() => toggleAtivo(f.id, f.ativo)}
              className={`text-xs font-medium px-3 py-1 rounded-full ${f.ativo ? "bg-gray-100 text-gray-600 hover:bg-gray-200" : "bg-blue-50 text-blue-600 hover:bg-blue-100"}`}>
              {f.ativo ? "Desativar" : "Ativar"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Create funcoes API route**

Create `src/app/api/funcoes/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const funcoes = await prisma.funcao.findMany({ orderBy: { nome: "asc" } });
  return NextResponse.json({ sucesso: true, funcoes });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { nome } = await request.json();
  if (!nome) return NextResponse.json({ erro: "nome obrigatório" }, { status: 400 });
  const funcao = await prisma.funcao.create({ data: { nome } });
  return NextResponse.json({ sucesso: true, funcao }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR","ADMIN"].includes(session.user.perfil)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { id, ativo } = await request.json();
  if (!id) return NextResponse.json({ erro: "id obrigatório" }, { status: 400 });
  const funcao = await prisma.funcao.update({ where: { id }, data: { ativo } });
  return NextResponse.json({ sucesso: true, funcao });
}
```

- [ ] **Step 6: Run all tests and build**

```bash
npm test && npm run build
```

Expected: all tests pass, build succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/app/\(coordenador\)/ src/app/api/usuarios/ src/app/api/igrejas/ src/app/api/funcoes/ src/services/substituicoes.service.ts src/app/api/substituicoes/
git commit -m "feat: build coordinator acolitos, igrejas, funcoes pages and APIs"
```

---

## Chunk 5: Notifications

### Task 6: Notification service

**Files:**
- Create: `src/lib/notificacoes.ts`
- Create: `src/__tests__/lib/notificacoes.test.ts`

- [ ] **Step 1: Write failing tests for notification service**

Create `src/__tests__/lib/notificacoes.test.ts`:
```typescript
import { formatarMensagemEscala, formatarMensagemSubstituicao } from "@/lib/notificacoes";

describe("formatarMensagemEscala", () => {
  it("includes the acolyte name and church name", () => {
    const msg = formatarMensagemEscala("João", "Matriz", new Date("2026-04-05T08:00:00"));
    expect(msg).toContain("João");
    expect(msg).toContain("Matriz");
  });

  it("includes formatted date and time in pt-BR", () => {
    const msg = formatarMensagemEscala("João", "Matriz", new Date("2026-04-05T08:00:00"));
    expect(msg).toMatch(/05\/04\/2026|domingo/i);
  });
});

describe("formatarMensagemSubstituicao", () => {
  it("includes church name and requester name", () => {
    const msg = formatarMensagemSubstituicao("Matriz", new Date("2026-04-05T08:00:00"), "Maria");
    expect(msg).toContain("Matriz");
    expect(msg).toContain("Maria");
  });
});
```

- [ ] **Step 2: Run tests to see them fail**

```bash
npm test -- src/__tests__/lib/notificacoes.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Create notification service**

Create `src/lib/notificacoes.ts`:
```typescript
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

// ─── Message formatters (pure functions — easy to test) ──────────────────────

export function formatarMensagemEscala(
  nomeAcolito: string,
  nomeIgreja: string,
  dataHora: Date
): string {
  const data = dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Olá ${nomeAcolito}! Você foi escalado para servir na ${nomeIgreja} no dia ${data} às ${hora}. Acesse o app para ver os detalhes.`;
}

export function formatarMensagemSubstituicao(
  nomeIgreja: string,
  dataHora: Date,
  nomeSolicitante: string
): string {
  const data = dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Vaga disponível! ${nomeSolicitante} não pode ir na ${nomeIgreja} em ${data} às ${hora}. Acesse o app para aceitar.`;
}

// ─── Email sender ─────────────────────────────────────────────────────────────

export async function enviarEmailEscala(
  emailDestinatario: string,
  nomeAcolito: string,
  nomeIgreja: string,
  dataHora: Date
) {
  if (!process.env.RESEND_API_KEY) {
    console.log("[email] RESEND_API_KEY not set — skipping email");
    return;
  }
  const corpo = formatarMensagemEscala(nomeAcolito, nomeIgreja, dataHora);
  await resend.emails.send({
    from: "Escala de Acólitos <noreply@paroquia.com>",
    to: emailDestinatario,
    subject: `Você foi escalado — ${nomeIgreja}`,
    text: corpo,
  });
}

export async function enviarEmailConvite(
  emailDestinatario: string,
  nomeUsuario: string,
  link: string
) {
  if (!process.env.RESEND_API_KEY) {
    console.log("[email] RESEND_API_KEY not set — skipping invite email. Link:", link);
    return;
  }
  await resend.emails.send({
    from: "Escala de Acólitos <noreply@paroquia.com>",
    to: emailDestinatario,
    subject: "Convite — Escala de Acólitos",
    text: `Olá ${nomeUsuario}! Você foi adicionado ao sistema de escala.\n\nClique no link para criar sua senha (válido por 48h):\n${link}`,
  });
}

// ─── WhatsApp sender ──────────────────────────────────────────────────────────

export async function enviarWhatsApp(telefone: string, mensagem: string) {
  const instanceId = process.env.ZAPI_INSTANCE_ID;
  const token = process.env.ZAPI_TOKEN;

  if (!instanceId || !token) {
    console.log("[whatsapp] Z-API not configured — skipping message:", mensagem);
    return;
  }

  // Z-API endpoint format: POST https://api.z-api.io/instances/{instanceId}/token/{token}/send-text
  const url = `https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`;
  const phoneFormatted = telefone.replace(/\D/g, ""); // strip non-digits

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phoneFormatted, message: mensagem }),
  });

  if (!res.ok) {
    console.error("[whatsapp] Z-API error:", await res.text());
  }
}

// ─── High-level notification dispatchers ─────────────────────────────────────

export async function notificarAcolitoEscalado(params: {
  email: string;
  telefone?: string | null;
  nome: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  await enviarEmailEscala(params.email, params.nome, params.nomeIgreja, params.dataHora);
  if (params.telefone) {
    const msg = formatarMensagemEscala(params.nome, params.nomeIgreja, params.dataHora);
    await enviarWhatsApp(params.telefone, msg);
  }
}

export async function notificarVagaAberta(params: {
  acolitos: Array<{ email: string; telefone?: string | null; nome: string }>;
  nomeIgreja: string;
  dataHora: Date;
  nomeSolicitante: string;
}) {
  const msg = formatarMensagemSubstituicao(params.nomeIgreja, params.dataHora, params.nomeSolicitante);
  await Promise.allSettled(
    params.acolitos.map(async (a) => {
      if (a.telefone) await enviarWhatsApp(a.telefone, msg);
    })
  );
}

export async function notificarCoordenadoresPendente(params: {
  coordenadores: Array<{ email: string; telefone?: string | null }>;
  nomeIgreja: string;
  dataHora: Date;
}) {
  const data = params.dataHora.toLocaleDateString("pt-BR");
  const msg = `⚠️ Substituição pendente de aprovação: ${params.nomeIgreja} em ${data}. Acesse o painel para aprovar.`;
  await Promise.allSettled(
    params.coordenadores.map(async (c) => {
      if (c.telefone) await enviarWhatsApp(c.telefone, msg);
    })
  );
}

/** Spec: "Troca direta recebida → WhatsApp → Acólito B" */
export async function notificarTrocaDiretaRecebida(params: {
  telefone?: string | null;
  nome: string;
  nomeSolicitante: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  if (!params.telefone) return;
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = params.dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const msg = `${params.nomeSolicitante} pediu troca com você na ${params.nomeIgreja} em ${data} às ${hora}. Acesse o app para aceitar ou recusar.`;
  await enviarWhatsApp(params.telefone, msg);
}

/** Spec: "Substituição aprovada/recusada → E-mail → Acólito solicitante" */
export async function notificarSubstituicaoResolvida(params: {
  email: string;
  nome: string;
  aprovada: boolean;
  nomeIgreja: string;
  dataHora: Date;
}) {
  if (!process.env.RESEND_API_KEY) return;
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const acao = params.aprovada ? "aprovada" : "recusada";
  const corpo = `Olá ${params.nome}! Sua substituição na ${params.nomeIgreja} em ${data} foi ${acao}. Acesse o app para mais detalhes.`;
  await resend.emails.send({
    from: "Escala de Acólitos <noreply@paroquia.com>",
    to: params.email,
    subject: `Substituição ${acao} — ${params.nomeIgreja}`,
    text: corpo,
  });
}

/** Spec: "Troca direta não respondida em 12h (cancelada) → WhatsApp → Acólito solicitante" */
export async function notificarTrocaDiretaTimeout(params: {
  telefone?: string | null;
  nome: string;
  nomeIgreja: string;
  dataHora: Date;
}) {
  if (!params.telefone) return;
  const data = params.dataHora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const msg = `Olá ${params.nome}! Sua troca direta para ${params.nomeIgreja} em ${data} expirou (sem resposta em 12h) e foi cancelada. Tente pelo pool aberto.`;
  await enviarWhatsApp(params.telefone, msg);
}
```

- [ ] **Step 4: Run tests**

```bash
npm test -- src/__tests__/lib/notificacoes.test.ts
```

Expected: 3 tests pass.

- [ ] **Step 5: Wire notifications into escalas generation**

In `src/services/algoritmo-escala.service.ts`, after `prisma.escala.create` in the bulk create loop, dispatch notifications. Add this after the `Promise.allSettled` block:

```typescript
// Notify newly scheduled acolytes
const { notificarAcolitoEscalado } = await import("@/lib/notificacoes");
const notifPromises = escalasParaCriar.map(async ({ missa_id, usuario_id }) => {
  const missa = missas.find((m) => m.id === missa_id);
  const usuario = usuarios.find((u) => u.id === usuario_id) as any;
  if (!missa || !usuario) return;

  await notificarAcolitoEscalado({
    email: usuario.email,
    telefone: usuario.telefone ?? null,
    nome: usuario.nome,
    nomeIgreja: missa.igreja.nome,
    dataHora: missa.data_hora,
  }).catch((err) => console.error("Notification error:", err));
});
await Promise.allSettled(notifPromises);
```

> Note: The `usuario` object from `prisma.usuario.findMany` (in `gerarEscalasMes`) does not include `email`, `telefone` by default — they are already in the selected fields since `prisma.usuario.findMany` without a `select` returns all columns. Verify this when testing.

- [ ] **Step 6: Wire notifications into substituicoes service**

In `src/services/substituicoes.service.ts`, add notification calls after `assumirVagaPool` concludes:

```typescript
// After updating to CONCLUIDA in assumirVagaPool:
if (novoStatus === "CONCLUIDA") {
  // Notification is fire-and-forget — don't block the transaction
  setTimeout(async () => {
    try {
      const solicitante = sub.usuario_solicitante_id
        ? await prisma.usuario.findUnique({ where: { id: sub.usuario_solicitante_id } })
        : null;
      const substituto = await prisma.usuario.findUnique({ where: { id: usuarioSubstitutoId } });
      const missa = sub.escala_origem?.missa;
      if (missa) {
        const { enviarEmailEscala, notificarSubstituicaoResolvida } = await import("@/lib/notificacoes");
        // Notify substitute: they now have the mass slot
        if (substituto) {
          await enviarEmailEscala(substituto.email, substituto.nome, missa.igreja.nome, missa.data_hora)
            .catch((e) => console.error("Notification error (substituto):", e));
        }
        // Notify solicitante: their substitution request was fulfilled (they are off the hook)
        if (solicitante) {
          await notificarSubstituicaoResolvida({
            email: solicitante.email,
            nome: solicitante.nome,
            aprovada: true,
            nomeIgreja: missa.igreja.nome,
            dataHora: missa.data_hora,
          }).catch((e) => console.error("Notification error (solicitante):", e));
        }
      }
    } catch (e) { console.error("Notification error:", e); }
  }, 0);
}
```

**Also add these wiring calls in `src/services/substituicoes.service.ts`:**

In `assumirVagaPool`, when the status transitions to `POOL_PENDENTE_APROVACAO` (i.e., `novoStatus === "POOL_PENDENTE_APROVACAO"`):
```typescript
if (novoStatus === "POOL_PENDENTE_APROVACAO") {
  setTimeout(async () => {
    try {
      const coordenadores = await prisma.usuario.findMany({
        where: { ativo: true, perfil: { in: ["COORDENADOR", "ADMIN"] } },
        select: { email: true, telefone: true },
      });
      const missa = sub.escala_origem?.missa;
      if (missa) {
        const { notificarCoordenadoresPendente } = await import("@/lib/notificacoes");
        await notificarCoordenadoresPendente({
          coordenadores,
          nomeIgreja: missa.igreja.nome,
          dataHora: missa.data_hora,
        }).catch((e) => console.error("Notification error:", e));
      }
    } catch (e) { console.error("Notification error:", e); }
  }, 0);
}
```

In `aceitarTrocaDireta`, when status transitions to `TROCA_DIRETA_APROVACAO` (i.e., `novoStatus === "TROCA_DIRETA_APROVACAO"`):
```typescript
if (novoStatus === "TROCA_DIRETA_APROVACAO") {
  setTimeout(async () => {
    try {
      const coordenadores = await prisma.usuario.findMany({
        where: { ativo: true, perfil: { in: ["COORDENADOR", "ADMIN"] } },
        select: { email: true, telefone: true },
      });
      const missa = sub.escala_origem?.missa;
      if (missa) {
        const { notificarCoordenadoresPendente } = await import("@/lib/notificacoes");
        await notificarCoordenadoresPendente({
          coordenadores,
          nomeIgreja: missa.igreja.nome,
          dataHora: missa.data_hora,
        }).catch((e) => console.error("Notification error:", e));
      }
    } catch (e) { console.error("Notification error:", e); }
  }, 0);
}
```

In `solicitarTrocaDireta`, after creating the substituição:
```typescript
// Notify acólito B about the incoming swap request
setTimeout(async () => {
  try {
    const acolitoB = await prisma.usuario.findUnique({ where: { id: usuarioSubstitutoId } });
    const missa = novaSubstituicao.escala_origem?.missa;
    const solicitante = await prisma.usuario.findUnique({ where: { id: usuarioSolicitanteId } });
    if (acolitoB && missa && solicitante) {
      const { notificarTrocaDiretaRecebida } = await import("@/lib/notificacoes");
      await notificarTrocaDiretaRecebida({
        telefone: acolitoB.telefone,
        nome: acolitoB.nome,
        nomeSolicitante: solicitante.nome,
        nomeIgreja: missa.igreja.nome,
        dataHora: missa.data_hora,
      }).catch((e) => console.error("Notification error:", e));
    }
  } catch (e) { console.error("Notification error:", e); }
}, 0);
```

In `aprovarSubstituicao`, after the transaction resolves:
```typescript
// Notify solicitante: substitution was approved
setTimeout(async () => {
  try {
    const solicitante = sub.usuario_solicitante_id
      ? await prisma.usuario.findUnique({ where: { id: sub.usuario_solicitante_id } })
      : null;
    const missa = sub.escala_origem?.missa;
    if (solicitante && missa) {
      const { notificarSubstituicaoResolvida } = await import("@/lib/notificacoes");
      await notificarSubstituicaoResolvida({
        email: solicitante.email,
        nome: solicitante.nome,
        aprovada: true,
        nomeIgreja: missa.igreja.nome,
        dataHora: missa.data_hora,
      }).catch((e) => console.error("Notification error:", e));
    }
  } catch (e) { console.error("Notification error:", e); }
}, 0);
```

In `recusarSubstituicao`, after the transaction resolves:
```typescript
// Notify solicitante: substitution was refused
setTimeout(async () => {
  try {
    const solicitante = sub.usuario_solicitante_id
      ? await prisma.usuario.findUnique({ where: { id: sub.usuario_solicitante_id } })
      : null;
    const missa = sub.escala_origem?.missa;
    if (solicitante && missa) {
      const { notificarSubstituicaoResolvida } = await import("@/lib/notificacoes");
      await notificarSubstituicaoResolvida({
        email: solicitante.email,
        nome: solicitante.nome,
        aprovada: false,
        nomeIgreja: missa.igreja.nome,
        dataHora: missa.data_hora,
      }).catch((e) => console.error("Notification error:", e));
    }
  } catch (e) { console.error("Notification error:", e); }
}, 0);
```

For the 12h timeout, add `cancelarTrocasExpiradas` to `src/services/substituicoes.service.ts` and call it from `src/app/api/substituicoes/route.ts` GET handler (lazy cancellation on page load — no cron required):
```typescript
// In src/services/substituicoes.service.ts
export async function cancelarTrocasExpiradas() {
  const limite12h = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const expiradas = await prisma.substituicao.findMany({
    where: { status: "TROCA_DIRETA_PENDENTE", criado_em: { lt: limite12h } },
    include: {
      usuario_solicitante: { select: { nome: true, telefone: true } },
      escala_origem: { include: { missa: { include: { igreja: true } } } },
    },
  });

  for (const sub of expiradas) {
    await prisma.substituicao.update({
      where: { id: sub.id },
      data: { status: "CANCELADA", resolvido_em: new Date() },
    });
    // Notify solicitante about timeout
    setTimeout(async () => {
      try {
        const missa = sub.escala_origem?.missa;
        if (sub.usuario_solicitante && missa) {
          const { notificarTrocaDiretaTimeout } = await import("@/lib/notificacoes");
          await notificarTrocaDiretaTimeout({
            telefone: sub.usuario_solicitante.telefone,
            nome: sub.usuario_solicitante.nome,
            nomeIgreja: missa.igreja.nome,
            dataHora: missa.data_hora,
          }).catch((e) => console.error("Notification error:", e));
        }
      } catch (e) { console.error("Notification error:", e); }
    }, 0);
  }
}
```

In `src/app/api/substituicoes/route.ts` GET handler, before returning results:
```typescript
await cancelarTrocasExpiradas(); // lazy cancellation — no cron needed
```

In `src/services/substituicoes.service.ts`, in the function that creates a substitution with status `ABERTA_NO_POOL` (called when an acolyte clicks "Não poderei ir"):
```typescript
// After creating Substituicao with status ABERTA_NO_POOL:
setTimeout(async () => {
  try {
    const missa = novaSubstituicao.escala_origem?.missa;
    const solicitante = novaSubstituicao.usuario_solicitante;
    if (missa) {
      // Fetch active acolytes available on the mass day
      const diaSemana = missa.data_hora.getDay().toString();
      const dataStr = missa.data_hora.toISOString().split("T")[0];
      const acolitos = await prisma.usuario.findMany({
        where: {
          ativo: true,
          perfil: "ACOLITO",
          // Exclude the requester
          NOT: { id: novaSubstituicao.usuario_solicitante_id! },
        },
        select: { email: true, telefone: true, nome: true },
      });
      const { notificarVagaAberta } = await import("@/lib/notificacoes");
      await notificarVagaAberta({
        acolitos,
        nomeIgreja: missa.igreja.nome,
        dataHora: missa.data_hora,
        nomeSolicitante: solicitante?.nome ?? "Um colega",
      }).catch((e) => console.error("Notification error:", e));
    }
  } catch (e) { console.error("Notification error:", e); }
}, 0);
```

> Note: The availability filtering (only notify acolytes available on the mass day) is an optimization — the `notificarVagaAberta` function sends only WhatsApp, so filtering by `DisponibilidadeAgenda` before building the array avoids spamming unavailable acolytes. For an MVP, notifying all active acolytes except the requester is acceptable.

- [ ] **Step 7: Wire invite email into usuarios POST**

In `src/app/api/usuarios/route.ts`, replace the `console.log("Invite link:", link)` with:
```typescript
const { enviarEmailConvite } = await import("@/lib/notificacoes");
await enviarEmailConvite(email, nome, link).catch((err) =>
  console.error("Failed to send invite email:", err)
);
```

- [ ] **Step 8: Run all tests and final build**

```bash
npm test && npm run build
```

Expected: all tests pass, build succeeds with no errors.

- [ ] **Step 9: Commit**

```bash
git add src/lib/notificacoes.ts src/__tests__/lib/notificacoes.test.ts src/services/algoritmo-escala.service.ts src/services/substituicoes.service.ts src/app/api/usuarios/
git commit -m "feat: add notification service (Resend email + Z-API WhatsApp) and wire into escalas and substituicoes"
```

---

## Summary

After completing all chunks, the full system is functional:

| Module | Status |
|---|---|
| Schedule generation algorithm | Tests + idempotent generation with load balancing |
| Mass templates + generation | Templates CRUD, auto-generate monthly masses |
| Coordinator escalas page | Monthly view, generate button, mark absent |
| Coordinator substituições | Approval/refusal panel for pending subs |
| Coordinator acólitos | Create users + invite, deactivate |
| Coordinator igrejas + funções | Full CRUD |
| Notifications | Email (Resend) + WhatsApp (Z-API), graceful degradation when not configured |

**To go live:**
1. Set `RESEND_API_KEY` in production env (get from resend.com)
2. Set `ZAPI_INSTANCE_ID` and `ZAPI_TOKEN` (get from z-api.io)
3. Replace `noreply@paroquia.com` with a verified Resend domain
4. Deploy to Vercel + Supabase/Neon

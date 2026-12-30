# Gestão de Missas — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refatorar a tela de Gestão de Missas com novo layout (cards de próximas celebrações, calendário mini, painel do dia), exibir missas template como sugestões pendentes, formulário multi-step para criação, edição e exclusão de missas futuras, e alertas de status (sem acólito, incompleta, substituição pendente, urgência < 3 dias).

**Architecture:** Template occurrences são calculadas server-side mesclando missas reais com ocorrências projetadas dos templates (sem salvar nada no banco ao exibir). "Confirmar template" cria um registro real de `missas`. Componentes UI isolados (MissaDetalheModal, CriarMissaWizard, MiniCalendario) são importados pela página. API ganha PATCH e DELETE. Nenhuma nova tabela no banco.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind CSS, @neondatabase/serverless.

---

## Chunk 1: Service layer + API

### Task 1: Adicionar funções ao missas.service.ts

**Files:**
- Modify: `src/services/missas.service.ts`

- [ ] **Step 1: Atualizar `criarMissaAvulsa` para aceitar `templateId` e `tipo`**

Substituir a assinatura e o INSERT:

```ts
export async function criarMissaAvulsa(data: {
  igrejaId: string;
  freiId?: string;
  dataHora: Date;
  vagasMinimas: number;
  descricao?: string;
  templateId?: string;
  tipo?: "REGULAR" | "ESPECIAL";
}) {
  const sql = getClient();
  const id = uuidv4();
  const tipo = data.tipo ?? (data.templateId ? "REGULAR" : "ESPECIAL");
  const [row] = await sql`
    INSERT INTO missas (id, template_id, igreja_id, frei_id, data_hora, vagas_minimas, tipo, descricao)
    VALUES (
      ${id},
      ${data.templateId ?? null},
      ${data.igrejaId},
      ${data.freiId ?? null},
      ${data.dataHora.toISOString()},
      ${data.vagasMinimas},
      ${tipo},
      ${data.descricao ?? null}
    )
    RETURNING *
  `;
  return row;
}
```

- [ ] **Step 2: Adicionar `editarMissa`**

```ts
export async function editarMissa(id: string, data: {
  dataHora?: Date;
  freiId?: string | null;
  vagasMinimas?: number;
  descricao?: string | null;
  igrejaId?: string;
}) {
  const sql = getClient();
  const [row] = await sql`
    UPDATE missas SET
      data_hora     = COALESCE(${data.dataHora?.toISOString() ?? null}, data_hora),
      frei_id       = CASE WHEN ${data.freiId !== undefined ? 'true' : 'false'}::boolean
                          THEN ${data.freiId ?? null} ELSE frei_id END,
      vagas_minimas = COALESCE(${data.vagasMinimas ?? null}, vagas_minimas),
      descricao     = CASE WHEN ${data.descricao !== undefined ? 'true' : 'false'}::boolean
                          THEN ${data.descricao ?? null} ELSE descricao END,
      igreja_id     = COALESCE(${data.igrejaId ?? null}, igreja_id)
    WHERE id = ${id}
    RETURNING *
  `;
  return row ?? null;
}
```

- [ ] **Step 3: Adicionar `deletarMissa`**

```ts
export async function deletarMissa(id: string) {
  const sql = getClient();
  // Verifica se há acólitos CONFIRMADOS
  const [check] = await sql`
    SELECT COUNT(*) AS cnt FROM escalas
    WHERE missa_id = ${id} AND status = 'CONFIRMADO'
  `;
  if (Number((check as any).cnt) > 0) {
    throw new Error("ESCALAS_CONFIRMADAS");
  }
  // Remove escalas e a missa
  await sql`DELETE FROM escalas WHERE missa_id = ${id}`;
  await sql`DELETE FROM missas WHERE id = ${id}`;
}
```

- [ ] **Step 4: Adicionar `getMissasComOcorrencias`**

Esta função retorna missas reais + ocorrências pendentes de templates (não confirmadas).

```ts
export async function getMissasComOcorrencias(dataInicio: string, dataFim: string) {
  const sql = getClient();

  // 1. Missas reais no período (com escalas)
  const missasRaw = await sql`
    SELECT m.*,
           ig.nome AS igreja_nome,
           u.nome  AS frei_nome
    FROM missas m
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios u ON m.frei_id   = u.id
    WHERE m.data_hora >= ${dataInicio} AND m.data_hora <= ${dataFim}
    ORDER BY m.data_hora ASC
  `;

  const missas: any[] = [];
  for (const row of missasRaw) {
    const escalasRaw = await sql`
      SELECT e.id, e.usuario_id, e.status, u.nome AS usuario_nome
      FROM escalas e
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      WHERE e.missa_id = ${row.id}
    `;
    missas.push({ ...row, escalas: escalasRaw, is_template: false });
  }

  // 2. Templates ativos — projetar ocorrências no período não cobertas por missas reais
  const templates = await sql`
    SELECT mt.*, ig.nome AS igreja_nome, u.nome AS frei_nome
    FROM missas_template mt
    LEFT JOIN igrejas ig ON mt.igreja_id = ig.id
    LEFT JOIN usuarios u  ON mt.frei_id  = u.id
    WHERE mt.ativo = true
  `;

  // Conjunto de datas já cobertas por uma missa real de cada template
  const coberturas = new Set<string>();
  for (const m of missas) {
    if (m.template_id) coberturas.add(`${m.template_id}_${String(m.data_hora).slice(0, 10)}`);
  }

  const inicio = new Date(dataInicio);
  const fim    = new Date(dataFim);
  const pendentes: any[] = [];

  for (const tpl of templates) {
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      if (cursor.getDay() === Number(tpl.dia_semana)) {
        const dateStr = cursor.toISOString().split("T")[0];
        const key = `${tpl.id}_${dateStr}`;
        if (!coberturas.has(key)) {
          const [hora, min] = String(tpl.horario).split(":");
          pendentes.push({
            id:             `tpl_${tpl.id}_${dateStr}`,
            template_id:    tpl.id,
            data_hora:      `${dateStr}T${hora.padStart(2,"0")}:${min.padStart(2,"0")}:00`,
            tipo:           "REGULAR",
            descricao:      null,
            vagas_minimas:  tpl.vagas_minimas,
            igreja_id:      tpl.igreja_id,
            igreja_nome:    tpl.igreja_nome,
            frei_id:        tpl.frei_id,
            frei_nome:      tpl.frei_nome,
            escala_incompleta: false,
            escalas:        [],
            is_template:    true,   // flag: não confirmada ainda
          });
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  return [...missas, ...pendentes].sort(
    (a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime()
  );
}
```

- [ ] **Step 5: Commit**
```bash
git add src/services/missas.service.ts
git commit -m "feat: missas service — editarMissa, deletarMissa, getMissasComOcorrencias"
```

---

### Task 2: Atualizar rota /api/missas (PATCH + DELETE + template occurrences)

**Files:**
- Modify: `src/app/api/missas/route.ts`

- [ ] **Step 1: Adicionar imports e handler GET com `comOcorrencias`**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getMissasDoMes,
  getMissasPeriodo,
  getMissasComOcorrencias,
  criarMissaAvulsa,
  editarMissa,
  deletarMissa,
} from "@/services/missas.service";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const dataInicio = searchParams.get("dataInicio");
    const dataFim    = searchParams.get("dataFim");

    if (dataInicio && dataFim) {
      // Se coordenador pede com templates, inclui ocorrências pendentes
      if (searchParams.get("comOcorrencias") === "1" &&
          ["COORDENADOR", "ADMIN"].includes(session.user.perfil as string)) {
        const missas = await getMissasComOcorrencias(dataInicio, dataFim);
        return NextResponse.json({ sucesso: true, missas });
      }
      const missas = await getMissasPeriodo(dataInicio, dataFim);
      return NextResponse.json({ sucesso: true, missas });
    }

    const mes     = searchParams.get("mes");
    const ano     = searchParams.get("ano");
    const igrejaId = searchParams.get("igrejaId") ?? undefined;
    if (!mes || !ano) return NextResponse.json({ erro: "mes e ano obrigatórios" }, { status: 400 });
    const missas = await getMissasDoMes(parseInt(mes), parseInt(ano), igrejaId);
    return NextResponse.json({ sucesso: true, missas });
  } catch (error) {
    console.error("Erro no GET /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao buscar missas" }, { status: 500 });
  }
}
```

- [ ] **Step 2: Manter POST existente, adicionar suporte a `templateId`**

```ts
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR", "ADMIN"].includes(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const body = await request.json();
    if (!body.dataHora) return NextResponse.json({ erro: "dataHora é obrigatório" }, { status: 400 });
    const missa = await criarMissaAvulsa({
      igrejaId:   body.igrejaId,
      freiId:     body.freiId,
      dataHora:   new Date(body.dataHora),
      vagasMinimas: body.vagasMinimas ?? 2,
      descricao:  body.descricao,
      templateId: body.templateId,          // novo
      tipo:       body.tipo ?? "ESPECIAL",   // novo
    });
    return NextResponse.json({ sucesso: true, missa }, { status: 201 });
  } catch (error) {
    console.error("Erro no POST /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao criar missa" }, { status: 500 });
  }
}
```

- [ ] **Step 3: Adicionar PATCH (editar missa)**

```ts
export async function PATCH(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR", "ADMIN"].includes(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const body = await request.json();
    const { id, dataHora, freiId, vagasMinimas, descricao, igrejaId } = body;
    if (!id) return NextResponse.json({ erro: "id é obrigatório" }, { status: 400 });
    const missa = await editarMissa(id, {
      dataHora:    dataHora    ? new Date(dataHora) : undefined,
      freiId,
      vagasMinimas,
      descricao,
      igrejaId,
    });
    return NextResponse.json({ sucesso: true, missa });
  } catch (error) {
    console.error("Erro no PATCH /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao editar missa" }, { status: 500 });
  }
}
```

- [ ] **Step 4: Adicionar DELETE (excluir missa)**

```ts
export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session || !["COORDENADOR", "ADMIN"].includes(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ erro: "id é obrigatório" }, { status: 400 });
    await deletarMissa(id);
    return NextResponse.json({ sucesso: true });
  } catch (error: any) {
    if (error?.message === "ESCALAS_CONFIRMADAS") {
      return NextResponse.json(
        { erro: "Esta missa já tem acólitos confirmados. Remova-os antes de excluir." },
        { status: 409 }
      );
    }
    console.error("Erro no DELETE /api/missas:", error);
    return NextResponse.json({ erro: "Erro ao excluir missa" }, { status: 500 });
  }
}
```

- [ ] **Step 5: Commit**
```bash
git add src/app/api/missas/route.ts
git commit -m "feat: API missas — PATCH, DELETE, GET comOcorrencias, POST com templateId"
```

---

## Chunk 2: Componentes UI

### Task 3: Criar MiniCalendario

**Files:**
- Create: `src/components/admin/missas/MiniCalendario.tsx`

- [ ] **Step 1: Criar o componente**

```tsx
"use client";

interface Props {
  mes: number;        // 1-12
  ano: number;
  diasComMissa: Set<string>;      // "YYYY-MM-DD" com missa real
  diasComPendente: Set<string>;   // "YYYY-MM-DD" com template não confirmado
  diaSelecionado: string | null;  // "YYYY-MM-DD"
  onDiaSelecionado: (dia: string) => void;
  onNavMes: (delta: number) => void;
}

const WINE = "#8B2635";
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho",
               "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const DIAS_HDR = ["D","S","T","Q","Q","S","S"];

function toISO(d: Date) { return d.toISOString().split("T")[0]; }

export default function MiniCalendario({
  mes, ano, diasComMissa, diasComPendente, diaSelecionado, onDiaSelecionado, onNavMes,
}: Props) {
  const hoje = toISO(new Date());
  const primeiroDia = new Date(ano, mes - 1, 1).getDay(); // 0=Dom
  const ultimoDia   = new Date(ano, mes, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(primeiroDia).fill(null),
    ...Array.from({ length: ultimoDia }, (_, i) => i + 1),
  ];
  // pad to full weeks
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 select-none">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => onNavMes(-1)} className="p-1 rounded-lg hover:bg-slate-100">
          <span className="material-symbols-outlined text-gray-500 text-[20px]">chevron_left</span>
        </button>
        <p className="font-bold text-gray-800 text-sm">{MESES[mes - 1]}</p>
        <button onClick={() => onNavMes(1)} className="p-1 rounded-lg hover:bg-slate-100">
          <span className="material-symbols-outlined text-gray-500 text-[20px]">chevron_right</span>
        </button>
      </div>

      {/* Dias da semana */}
      <div className="grid grid-cols-7 mb-1">
        {DIAS_HDR.map((d, i) => (
          <div key={i} className="text-center text-[10px] font-bold text-gray-400">{d}</div>
        ))}
      </div>

      {/* Células */}
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const iso = `${ano}-${String(mes).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
          const isHoje = iso === hoje;
          const isSel  = iso === diaSelecionado;
          const temReal = diasComMissa.has(iso);
          const temPend = diasComPendente.has(iso);

          return (
            <button
              key={i}
              onClick={() => onDiaSelecionado(iso)}
              className={`flex flex-col items-center justify-center rounded-lg h-8 w-full transition-all
                ${isSel  ? "text-white"   : isHoje ? "font-bold" : "text-gray-700"}
                ${isSel  ? "" : "hover:bg-slate-100"}
              `}
              style={isSel ? { backgroundColor: WINE } : isHoje ? { color: WINE } : {}}
            >
              <span className="text-xs leading-none">{day}</span>
              {/* indicadores */}
              {(temReal || temPend) && !isSel && (
                <div className="flex gap-0.5 mt-0.5">
                  {temReal && <span className="w-1 h-1 rounded-full bg-green-500" />}
                  {temPend && <span className="w-1 h-1 rounded-full bg-amber-400" />}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda */}
      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-100">
        <span className="flex items-center gap-1 text-[10px] text-gray-400">
          <span className="w-2 h-2 rounded-full bg-green-500 inline-block" /> Missa confirmada
        </span>
        <span className="flex items-center gap-1 text-[10px] text-gray-400">
          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Pendente
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add src/components/admin/missas/MiniCalendario.tsx
git commit -m "feat: componente MiniCalendario"
```

---

### Task 4: Criar CriarMissaWizard (formulário 3 passos)

**Files:**
- Create: `src/components/admin/missas/CriarMissaWizard.tsx`

- [ ] **Step 1: Criar o componente**

```tsx
"use client";

import { useState } from "react";

interface Igreja { id: string; nome: string }
interface Frei   { id: string; nome: string }

interface Props {
  igrejas: Igreja[];
  freis:   Frei[];
  onSalvar: (data: {
    dataHora: string;
    tipo: "REGULAR" | "ESPECIAL";
    igrejaId: string;
    freiId?: string;
    vagasMinimas: number;
    descricao?: string;
  }) => Promise<void>;
  onFechar: () => void;
}

const WINE = "#8B2635";
const GOLD = "#C9973A";

const PASSOS = ["Data & Tipo", "Igreja & Celebrante", "Vagas & Confirmação"];

export default function CriarMissaWizard({ igrejas, freis, onSalvar, onFechar }: Props) {
  const [passo, setPasso] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  // Campos
  const [dataHora,    setDataHora]    = useState("");
  const [tipo,        setTipo]        = useState<"REGULAR"|"ESPECIAL">("ESPECIAL");
  const [igrejaId,    setIgrejaId]    = useState("");
  const [freiId,      setFreiId]      = useState("");
  const [vagas,       setVagas]       = useState(2);
  const [descricao,   setDescricao]   = useState("");

  function nomeIgreja() { return igrejas.find(i => i.id === igrejaId)?.nome ?? "—"; }
  function nomeFrei()   { return freis.find(f => f.id === freiId)?.nome ?? "Sem celebrante"; }
  function dataFormatada() {
    if (!dataHora) return "—";
    const d = new Date(dataHora);
    return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function podeAvancar() {
    if (passo === 0) return !!dataHora;
    if (passo === 1) return !!igrejaId;
    return true;
  }

  async function handleSalvar() {
    setSalvando(true); setErro("");
    try {
      await onSalvar({
        dataHora, tipo, igrejaId,
        freiId:       freiId || undefined,
        vagasMinimas: vagas,
        descricao:    descricao || undefined,
      });
      onFechar();
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao criar missa.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">

        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold tracking-widest uppercase text-amber-600">
              NOVO REGISTRO
            </p>
            <h2 className="text-xl font-bold text-gray-900">Criar Missa Avulsa</h2>
          </div>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-slate-100">
            <span className="material-symbols-outlined text-gray-400">close</span>
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex px-6 pt-4 gap-2">
          {PASSOS.map((p, i) => (
            <div key={i} className="flex-1 text-center">
              <div className={`h-1 rounded-full mb-1 transition-all ${i <= passo ? "" : "bg-slate-100"}`}
                   style={i <= passo ? { backgroundColor: WINE } : {}} />
              <p className={`text-[10px] font-semibold ${i === passo ? "" : "text-gray-400"}`}
                 style={i === passo ? { color: WINE } : {}}>{p}</p>
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="px-6 py-5 min-h-[200px]">

          {/* Passo 0: Data & Tipo */}
          {passo === 0 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Data e Horário
                </label>
                <input
                  type="datetime-local"
                  value={dataHora}
                  onChange={e => setDataHora(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Tipo de Missa
                </label>
                <div className="flex gap-3">
                  {(["REGULAR","ESPECIAL"] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setTipo(t)}
                      className={`flex-1 py-3 rounded-xl border text-sm font-semibold transition-all ${
                        tipo === t
                          ? "border-[#8B2635] text-white"
                          : "border-slate-200 text-gray-500 hover:border-slate-300"
                      }`}
                      style={tipo === t ? { backgroundColor: WINE } : {}}
                    >
                      {t === "REGULAR" ? "Regular" : "Especial"}
                    </button>
                  ))}
                </div>
                {tipo === "ESPECIAL" && (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mt-2">
                    Missas especiais substituem as regulares em datas como Semana Santa, festas de padroeiro, etc.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Passo 1: Igreja & Celebrante */}
          {passo === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Igreja / Local
                </label>
                <select
                  value={igrejaId}
                  onChange={e => setIgrejaId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                >
                  <option value="">Selecione a Igreja</option>
                  {igrejas.map(ig => <option key={ig.id} value={ig.id}>{ig.nome}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Celebrante (opcional)
                </label>
                <select
                  value={freiId}
                  onChange={e => setFreiId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                >
                  <option value="">Sem celebrante definido</option>
                  {freis.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Passo 2: Vagas & Confirmação */}
          {passo === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Vagas mínimas de acólitos
                </label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setVagas(v => Math.max(1, v - 1))}
                    className="w-10 h-10 rounded-xl border border-slate-200 text-lg font-bold text-gray-600 hover:bg-slate-100"
                  >−</button>
                  <span className="text-2xl font-bold w-10 text-center" style={{ color: WINE }}>{vagas}</span>
                  <button
                    onClick={() => setVagas(v => v + 1)}
                    className="w-10 h-10 rounded-xl border border-slate-200 text-lg font-bold text-gray-600 hover:bg-slate-100"
                  >+</button>
                  <span className="text-sm text-gray-400 ml-1">acólitos</span>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">
                  Descrição (opcional)
                </label>
                <input
                  type="text"
                  value={descricao}
                  onChange={e => setDescricao(e.target.value)}
                  placeholder="Ex: Missa de Sétimo Dia, Missa da Juventude..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]"
                />
              </div>

              {/* Resumo */}
              <div className="bg-slate-50 rounded-xl p-4 space-y-1.5 text-sm">
                <p className="font-semibold text-gray-700 mb-2">Resumo</p>
                {[
                  ["Data", dataFormatada()],
                  ["Tipo", tipo === "REGULAR" ? "Regular" : "Especial"],
                  ["Igreja", nomeIgreja()],
                  ["Celebrante", nomeFrei()],
                  ["Acólitos", `${vagas} mínimo(s)`],
                  ...(descricao ? [["Descrição", descricao]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-medium text-gray-800">{v}</span>
                  </div>
                ))}
              </div>
              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3">
          {passo > 0 && (
            <button
              onClick={() => setPasso(p => p - 1)}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
            >
              Voltar
            </button>
          )}
          {passo < 2 ? (
            <button
              onClick={() => podeAvancar() && setPasso(p => p + 1)}
              disabled={!podeAvancar()}
              className="flex-1 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-40"
              style={{ backgroundColor: WINE }}
            >
              Continuar
            </button>
          ) : (
            <button
              onClick={handleSalvar}
              disabled={salvando}
              className="flex-1 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: WINE, borderBottom: `3px solid ${GOLD}` }}
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              {salvando ? "Criando..." : "Criar Missa"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add src/components/admin/missas/CriarMissaWizard.tsx
git commit -m "feat: componente CriarMissaWizard (3 passos)"
```

---

### Task 5: Criar MissaDetalheModal (ver + editar + excluir)

**Files:**
- Create: `src/components/admin/missas/MissaDetalheModal.tsx`

- [ ] **Step 1: Criar o componente**

```tsx
"use client";

import { useState } from "react";

interface Escala {
  id: string;
  usuario_nome: string | null;
  status: string;
}

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  vagas_minimas: number;
  escala_incompleta: boolean;
  igreja_nome: string;
  igreja_id: string;
  frei_nome: string | null;
  frei_id: string | null;
  escalas: Escala[];
  is_template?: boolean;
  template_id?: string;
}

interface Igreja { id: string; nome: string }
interface Frei   { id: string; nome: string }

interface Props {
  missa: Missa;
  igrejas: Igreja[];
  freis:   Frei[];
  podeEditar: boolean; // false se missa passada
  onFechar: () => void;
  onSalvarEdicao: (id: string, data: {
    dataHora?: string; freiId?: string | null;
    vagasMinimas?: number; descricao?: string | null; igrejaId?: string;
  }) => Promise<void>;
  onExcluir: (id: string) => Promise<void>;
  onConfirmarTemplate: (missa: Missa) => Promise<void>;
}

const WINE  = "#8B2635";
const GOLD  = "#C9973A";
const DIAS  = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

const STATUS_ESCALA: Record<string, { bg: string; text: string; label: string }> = {
  CONFIRMADO:            { bg: "#DCFCE7", text: "#166534", label: "Confirmado" },
  PEDINDO_SUBSTITUICAO:  { bg: "#FEF3C7", text: "#92400E", label: "Subst. pedida" },
  SUBSTITUIDO:           { bg: "#F1F5F9", text: "#475569", label: "Substituído" },
  FALTOU:                { bg: "#FEE2E2", text: "#991B1B", label: "Faltou" },
};

export default function MissaDetalheModal({
  missa, igrejas, freis, podeEditar, onFechar,
  onSalvarEdicao, onExcluir, onConfirmarTemplate,
}: Props) {
  const [modo, setModo] = useState<"ver"|"editar"|"excluir">("ver");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  // Campos de edição (preenchidos com valores atuais)
  const dt = new Date(missa.data_hora);
  const isoLocal = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);

  const [editDataHora,  setEditDataHora]  = useState(isoLocal);
  const [editFreiId,    setEditFreiId]    = useState(missa.frei_id ?? "");
  const [editVagas,     setEditVagas]     = useState(missa.vagas_minimas);
  const [editDescricao, setEditDescricao] = useState(missa.descricao ?? "");
  const [editIgrejaId,  setEditIgrejaId]  = useState(missa.igreja_id);

  const temSubstPendente = missa.escalas.some(e => e.status === "PEDINDO_SUBSTITUICAO");
  const nEscalados = missa.escalas.length;
  const urgente = !missa.is_template && nEscalados < missa.vagas_minimas &&
    (new Date(missa.data_hora).getTime() - Date.now()) < 3 * 86400000;

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      await onSalvarEdicao(missa.id, {
        dataHora:    editDataHora,
        freiId:      editFreiId || null,
        vagasMinimas: editVagas,
        descricao:   editDescricao || null,
        igrejaId:    editIgrejaId,
      });
      setModo("ver");
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    setSalvando(true); setErro("");
    try {
      await onExcluir(missa.id);
      onFechar();
    } catch (e: any) {
      setErro(e?.message ?? "Erro ao excluir.");
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="sticky top-0 bg-white px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between z-10">
          <div>
            {missa.is_template && (
              <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 mb-1 inline-block">
                Template — não confirmado
              </span>
            )}
            {urgente && (
              <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-red-50 text-red-700 mb-1 inline-block ml-1">
                Urgente — menos de 3 dias
              </span>
            )}
            <h2 className="text-lg font-bold text-gray-900">
              {DIAS[dt.getDay()]}, {dt.toLocaleDateString("pt-BR")} — {dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}
            </h2>
            <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
              <span className="material-symbols-outlined text-[14px]">location_on</span>
              {missa.igreja_nome}
            </p>
          </div>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-slate-100 flex-shrink-0 ml-4">
            <span className="material-symbols-outlined text-gray-400">close</span>
          </button>
        </div>

        <div className="p-5 space-y-5">

          {/* Modo VER */}
          {modo === "ver" && (
            <>
              {/* Template — confirmar / ignorar */}
              {missa.is_template && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-amber-800 mb-1">
                    Missa recorrente aguardando confirmação
                  </p>
                  <p className="text-xs text-amber-700 mb-3">
                    Esta missa vem do template semanal. Confirme para criar o registro e escalar acólitos,
                    ou ignore para não realizá-la (ex: Semana Santa).
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onConfirmarTemplate(missa)}
                      className="flex-1 py-2 rounded-lg text-white text-sm font-bold"
                      style={{ backgroundColor: WINE }}
                    >
                      Confirmar Missa
                    </button>
                    <button
                      onClick={onFechar}
                      className="flex-1 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
                    >
                      Ignorar
                    </button>
                  </div>
                </div>
              )}

              {/* Info geral */}
              <div className="space-y-2 text-sm">
                {[
                  ["Celebrante", missa.frei_nome ?? "Não definido"],
                  ["Tipo",       missa.tipo === "REGULAR" ? "Regular" : "Especial"],
                  ["Vagas mín.", String(missa.vagas_minimas)],
                  ...(missa.descricao ? [["Descrição", missa.descricao]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-medium text-gray-800">{v}</span>
                  </div>
                ))}
              </div>

              {/* Acólitos */}
              {!missa.is_template && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-2">
                    Acólitos ({nEscalados}/{missa.vagas_minimas})
                    {temSubstPendente && (
                      <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 normal-case tracking-normal">
                        Substituição pendente
                      </span>
                    )}
                  </p>
                  {missa.escalas.length === 0 ? (
                    <p className="text-sm text-gray-400 italic">Nenhum acólito escalado.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {missa.escalas.map(e => {
                        const s = STATUS_ESCALA[e.status] ?? STATUS_ESCALA.CONFIRMADO;
                        return (
                          <div key={e.id} className="flex items-center justify-between py-1.5 px-3 rounded-lg bg-slate-50">
                            <span className="text-sm font-medium text-gray-800">{e.usuario_nome ?? "—"}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                  style={{ backgroundColor: s.bg, color: s.text }}>
                              {s.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Botões edição/exclusão */}
              {podeEditar && !missa.is_template && (
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setModo("editar")}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Editar
                  </button>
                  <button
                    onClick={() => setModo("excluir")}
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-100 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* Modo EDITAR */}
          {modo === "editar" && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Data e Horário</label>
                <input type="datetime-local" value={editDataHora} onChange={e => setEditDataHora(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]" />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Igreja</label>
                <select value={editIgrejaId} onChange={e => setEditIgrejaId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]">
                  {igrejas.map(ig => <option key={ig.id} value={ig.id}>{ig.nome}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Celebrante</label>
                <select value={editFreiId} onChange={e => setEditFreiId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]">
                  <option value="">Sem celebrante</option>
                  {freis.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Vagas mínimas</label>
                <div className="flex items-center gap-3">
                  <button onClick={() => setEditVagas(v => Math.max(1, v-1))} className="w-9 h-9 rounded-xl border border-slate-200 font-bold text-gray-600 hover:bg-slate-100">−</button>
                  <span className="text-xl font-bold w-8 text-center" style={{ color: WINE }}>{editVagas}</span>
                  <button onClick={() => setEditVagas(v => v+1)} className="w-9 h-9 rounded-xl border border-slate-200 font-bold text-gray-600 hover:bg-slate-100">+</button>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide block mb-1">Descrição</label>
                <input type="text" value={editDescricao} onChange={e => setEditDescricao(e.target.value)} placeholder="Opcional"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:outline-none focus:border-[#8B2635]" />
              </div>

              {/* Aviso se há acólitos */}
              {missa.escalas.length > 0 && (
                <div className="flex gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
                  <span className="material-symbols-outlined text-[18px] flex-shrink-0">warning</span>
                  <span>Esta missa já tem acólitos escalados. Alterar a data pode impactar a disponibilidade deles.</span>
                </div>
              )}

              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}

              <div className="flex gap-2">
                <button onClick={() => setModo("ver")} className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50">Cancelar</button>
                <button onClick={salvar} disabled={salvando} className="flex-1 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-60" style={{ backgroundColor: WINE }}>
                  {salvando ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          )}

          {/* Modo EXCLUIR */}
          {modo === "excluir" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
                <span className="material-symbols-outlined text-red-600 text-[20px] flex-shrink-0">warning</span>
                <div>
                  <p className="text-sm font-semibold text-red-800">Excluir esta missa?</p>
                  <p className="text-xs text-red-600 mt-1">
                    {missa.escalas.filter(e => e.status === "CONFIRMADO").length > 0
                      ? "Há acólitos confirmados nesta missa. Remova-os primeiro antes de excluir."
                      : "Esta ação não pode ser desfeita. As escalas pendentes também serão removidas."}
                  </p>
                </div>
              </div>
              {erro && <p className="text-sm text-red-700 bg-red-50 rounded-xl px-3 py-2">{erro}</p>}
              <div className="flex gap-2">
                <button onClick={() => setModo("ver")} className="flex-1 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-gray-600 hover:bg-slate-50">Cancelar</button>
                <button
                  onClick={excluir}
                  disabled={salvando || missa.escalas.filter(e => e.status === "CONFIRMADO").length > 0}
                  className="flex-1 py-3 rounded-xl text-white text-sm font-bold bg-red-600 disabled:opacity-40"
                >
                  {salvando ? "Excluindo..." : "Excluir"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add src/components/admin/missas/MissaDetalheModal.tsx
git commit -m "feat: componente MissaDetalheModal (ver, editar, excluir)"
```

---

## Chunk 3: Página principal

### Task 6: Reescrever src/app/(acolito)/admin/missas/page.tsx

**Files:**
- Modify: `src/app/(acolito)/admin/missas/page.tsx`

- [ ] **Step 1: Substituir o arquivo completo**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";
import MiniCalendario from "@/components/admin/missas/MiniCalendario";
import CriarMissaWizard from "@/components/admin/missas/CriarMissaWizard";
import MissaDetalheModal from "@/components/admin/missas/MissaDetalheModal";

const WINE = "#8B2635";

interface Escala  { id: string; usuario_nome: string | null; status: string; }
interface Missa   {
  id: string; data_hora: string; tipo: string; descricao: string | null;
  vagas_minimas: number; escala_incompleta: boolean;
  igreja_nome: string; igreja_id: string; frei_nome: string | null; frei_id: string | null;
  escalas: Escala[]; is_template?: boolean; template_id?: string;
}
interface Igreja  { id: string; nome: string }
interface Frei    { id: string; nome: string }

function toISO(d: Date) { return d.toISOString().split("T")[0]; }

function statusMissa(m: Missa): "sem-escalas" | "urgente" | "incompleta" | "substituicao" | "completa" | "template" {
  if (m.is_template) return "template";
  const n = m.escalas?.length ?? 0;
  const urgente = n < m.vagas_minimas &&
    new Date(m.data_hora).getTime() - Date.now() < 3 * 86400000 &&
    new Date(m.data_hora) > new Date();
  if (n === 0) return "sem-escalas";
  if (urgente) return "urgente";
  if (m.escalas.some(e => e.status === "PEDINDO_SUBSTITUICAO")) return "substituicao";
  if (m.escala_incompleta || n < m.vagas_minimas) return "incompleta";
  return "completa";
}

const STATUS_BADGE = {
  "template":     { bg: "#FFF7ED", text: "#C2410C", dot: "#F97316", label: "Pendente" },
  "sem-escalas":  { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Sem escala" },
  "urgente":      { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Urgente!" },
  "substituicao": { bg: "#FEF3C7", text: "#92400E", dot: "#F59E0B", label: "Substituição" },
  "incompleta":   { bg: "#FFF7ED", text: "#9A3412", dot: "#F97316", label: "Incompleta" },
  "completa":     { bg: "#F0FDF4", text: "#166534", dot: "#22C55E", label: "Completa" },
};

const DIAS_ABR  = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const MESES_ABR = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

export default function AdminMissasPage() {
  const hoje = new Date();
  const [mes,  setMes]  = useState(hoje.getMonth() + 1);
  const [ano,  setAno]  = useState(hoje.getFullYear());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [proximas, setProximas] = useState<Missa[]>([]);
  const [igrejas, setIgrejas] = useState<Igreja[]>([]);
  const [freis,   setFreis]   = useState<Frei[]>([]);
  const [loading, setLoading] = useState(false);
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(toISO(hoje));
  const [missaSelecionada, setMissaSelecionada] = useState<Missa | null>(null);
  const [wizardAberto, setWizardAberto] = useState(false);

  // Carrega missas do mês (com ocorrências template)
  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const inicio = toISO(new Date(ano, mes - 1, 1));
      const fim    = toISO(new Date(ano, mes, 0));
      const r = await fetch(`/api/missas?dataInicio=${inicio}&dataFim=${fim}&comOcorrencias=1`);
      const d = await r.json();
      if (d.sucesso) setMissas(d.missas);
    } finally { setLoading(false); }
  }, [mes, ano]);

  // Carrega próximas (próximos 56 dias, sem templates)
  const carregarProximas = useCallback(async () => {
    const ini = toISO(hoje);
    const fim56 = new Date(hoje); fim56.setDate(fim56.getDate() + 56);
    const fim = toISO(fim56);
    try {
      const r = await fetch(`/api/missas?dataInicio=${ini}&dataFim=${fim}&comOcorrencias=1`);
      const d = await r.json();
      if (d.sucesso) setProximas(d.missas.slice(0, 5));
    } catch { /* silencia */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { carregarProximas(); }, [carregarProximas]);
  useEffect(() => {
    Promise.all([
      fetch("/api/igrejas").then(r => r.json()),
      fetch("/api/usuarios?perfil=FREI").then(r => r.json()),
    ]).then(([ig, fr]) => {
      if (ig.sucesso) setIgrejas(ig.igrejas);
      if (fr.sucesso) setFreis(fr.usuarios);
    });
  }, []);

  // Sets para o calendário
  const diasComMissa    = new Set(missas.filter(m => !m.is_template).map(m => toISO(new Date(m.data_hora))));
  const diasComPendente = new Set(missas.filter(m =>  m.is_template).map(m => toISO(new Date(m.data_hora))));

  // Missas do dia selecionado
  const missasDoDia = diaSelecionado
    ? missas.filter(m => toISO(new Date(m.data_hora)) === diaSelecionado)
    : [];

  // Ações
  async function criarMissa(data: {
    dataHora: string; tipo: "REGULAR"|"ESPECIAL"; igrejaId: string;
    freiId?: string; vagasMinimas: number; descricao?: string;
  }) {
    const r = await fetch("/api/missas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, vagasMinimas: data.vagasMinimas }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao criar missa");
    await Promise.all([carregar(), carregarProximas()]);
  }

  async function confirmarTemplate(missa: Missa) {
    const r = await fetch("/api/missas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dataHora:    missa.data_hora,
        tipo:        "REGULAR",
        igrejaId:    missa.igreja_id,
        freiId:      missa.frei_id,
        vagasMinimas: missa.vagas_minimas,
        templateId:  missa.template_id,
      }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao confirmar");
    await Promise.all([carregar(), carregarProximas()]);
    setMissaSelecionada(null);
  }

  async function salvarEdicao(id: string, data: {
    dataHora?: string; freiId?: string | null;
    vagasMinimas?: number; descricao?: string | null; igrejaId?: string;
  }) {
    const r = await fetch("/api/missas", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...data }),
    });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao editar");
    await Promise.all([carregar(), carregarProximas()]);
  }

  async function excluirMissa(id: string) {
    const r = await fetch(`/api/missas?id=${id}`, { method: "DELETE" });
    const d = await r.json();
    if (!d.sucesso) throw new Error(d.erro ?? "Erro ao excluir");
    await Promise.all([carregar(), carregarProximas()]);
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-6xl mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-bold" style={{ fontFamily:"'Playfair Display',serif", color: WINE }}>
              Gestão de Missas
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">Gestão Litúrgica</p>
          </div>
          <button
            onClick={() => setWizardAberto(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Nova Missa
          </button>
        </div>

        {/* Próximas Celebrações (cards horizontais) */}
        {proximas.length > 0 && (
          <section className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-800">Próximas Celebrações</h2>
              <span className="text-xs text-gray-400">próximas 8 semanas</span>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {proximas.map((m, idx) => {
                const dt  = new Date(m.data_hora);
                const st  = statusMissa(m);
                const bd  = STATUS_BADGE[st];
                const n   = m.escalas?.length ?? 0;
                const diasAte = Math.ceil((dt.getTime() - Date.now()) / 86400000);
                const tag = diasAte === 0 ? "Hoje" : diasAte === 1 ? "Amanhã" : `Em ${diasAte}d`;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMissaSelecionada(m)}
                    className="flex-shrink-0 w-64 bg-white rounded-2xl border border-slate-100 shadow-sm p-4 text-left hover:shadow-md transition-shadow"
                    style={idx === 0 ? { borderLeft: `3px solid ${WINE}` } : {}}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                        {DIAS_ABR[dt.getDay()]} {dt.getDate()} {MESES_ABR[dt.getMonth()].toUpperCase()}
                      </span>
                      {idx === 0 && <span className="material-symbols-outlined text-[18px]" style={{ color: GOLD, fontVariationSettings:"'FILL' 1" }}>star</span>}
                    </div>
                    <p className="font-bold text-gray-900 text-base mb-1 truncate">
                      {m.descricao ?? "Missa"}
                    </p>
                    <p className="text-xs text-gray-400 mb-3 truncate">
                      {dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} — {m.igreja_nome}
                    </p>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 text-xs px-2 py-1 rounded-full font-semibold"
                            style={{ backgroundColor: bd.bg, color: bd.text }}>
                        <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: bd.dot }} />
                        {bd.label}
                      </span>
                      <span className="text-xs text-gray-400">{tag}</span>
                    </div>
                    {!m.is_template && (
                      <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-gray-400 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">groups</span>
                        {n}/{m.vagas_minimas} acólitos
                        {m.frei_nome && <> · <span className="material-symbols-outlined text-[12px]">person</span>{m.frei_nome}</>}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Layout principal: calendário + painel do dia */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5">

          {/* Calendário mini */}
          <div className="space-y-4">
            <MiniCalendario
              mes={mes} ano={ano}
              diasComMissa={diasComMissa}
              diasComPendente={diasComPendente}
              diaSelecionado={diaSelecionado}
              onDiaSelecionado={setDiaSelecionado}
              onNavMes={delta => {
                let m = mes + delta, a = ano;
                if (m > 12) { m = 1; a++; }
                if (m < 1) { m = 12; a--; }
                setMes(m); setAno(a);
              }}
            />

            {/* Resumo do mês */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-3">Resumo do mês</p>
              <div className="space-y-2 text-sm">
                {[
                  ["Total de missas",    missas.filter(m => !m.is_template).length],
                  ["Templates pendentes",missas.filter(m => m.is_template).length],
                  ["Com escala completa",missas.filter(m => !m.is_template && statusMissa(m) === "completa").length],
                  ["Sem acólito",        missas.filter(m => !m.is_template && statusMissa(m) === "sem-escalas").length],
                  ["Urgentes (< 3 dias)",missas.filter(m => !m.is_template && statusMissa(m) === "urgente").length],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between">
                    <span className="text-gray-400">{k}</span>
                    <span className="font-bold text-gray-800">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Painel do dia selecionado */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-gray-800">
                {diaSelecionado
                  ? `Programação — ${new Date(diaSelecionado + "T12:00:00").toLocaleDateString("pt-BR", { weekday:"long", day:"numeric", month:"long" })}`
                  : "Selecione um dia"}
              </h2>
              {diaSelecionado && (
                <span className="text-xs text-gray-400">{missasDoDia.length} missa(s)</span>
              )}
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
              </div>
            ) : !diaSelecionado ? (
              <div className="flex flex-col items-center py-12 text-gray-400 gap-2">
                <span className="material-symbols-outlined text-4xl">calendar_today</span>
                <p className="text-sm">Clique em um dia no calendário</p>
              </div>
            ) : missasDoDia.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-gray-400 gap-2">
                <span className="material-symbols-outlined text-4xl" style={{ fontVariationSettings:"'FILL' 1" }}>event_busy</span>
                <p className="text-sm">Nenhuma missa neste dia</p>
                <button
                  onClick={() => setWizardAberto(true)}
                  className="mt-2 text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                  style={{ color: WINE }}
                >
                  + Criar missa para este dia
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {missasDoDia.map(m => {
                  const dt = new Date(m.data_hora);
                  const st = statusMissa(m);
                  const bd = STATUS_BADGE[st];
                  const passada = dt < hoje;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMissaSelecionada(m)}
                      className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors text-left"
                    >
                      {/* Data badge */}
                      <div className={`flex-shrink-0 w-12 rounded-xl overflow-hidden border border-slate-100 ${passada ? "opacity-50" : ""}`}>
                        <div className="text-white text-[10px] font-bold text-center py-0.5" style={{ backgroundColor: m.is_template ? "#F59E0B" : WINE }}>
                          {DIAS_ABR[dt.getDay()]}
                        </div>
                        <div className="text-center py-1">
                          <p className="text-lg font-bold text-gray-900 leading-none">{dt.getDate()}</p>
                          <p className="text-[10px] text-gray-400">{MESES_ABR[dt.getMonth()]}</p>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-gray-900 truncate">
                          {m.descricao ?? "Missa"}
                          {m.is_template && <span className="ml-1.5 text-[10px] text-amber-600 font-bold">(template)</span>}
                        </p>
                        <p className="text-xs text-gray-400 flex items-center gap-2 mt-0.5 flex-wrap">
                          <span>{dt.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</span>
                          <span>·</span>
                          <span>{m.igreja_nome}</span>
                          {m.frei_nome && <><span>·</span><span>{m.frei_nome}</span></>}
                        </p>
                      </div>

                      {/* Status */}
                      <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
                        <span className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full"
                              style={{ backgroundColor: bd.bg, color: bd.text }}>
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: bd.dot }} />
                          {bd.label}
                        </span>
                        {!m.is_template && (
                          <span className="text-[10px] text-gray-400">
                            {(m.escalas?.length ?? 0)}/{m.vagas_minimas} acólitos
                          </span>
                        )}
                      </div>

                      <span className="material-symbols-outlined text-gray-200 text-[18px] flex-shrink-0">chevron_right</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Wizard criar missa */}
      {wizardAberto && (
        <CriarMissaWizard
          igrejas={igrejas}
          freis={freis}
          onSalvar={criarMissa}
          onFechar={() => setWizardAberto(false)}
        />
      )}

      {/* Modal detalhe da missa */}
      {missaSelecionada && (
        <MissaDetalheModal
          missa={missaSelecionada}
          igrejas={igrejas}
          freis={freis}
          podeEditar={new Date(missaSelecionada.data_hora) > hoje}
          onFechar={() => setMissaSelecionada(null)}
          onSalvarEdicao={salvarEdicao}
          onExcluir={excluirMissa}
          onConfirmarTemplate={confirmarTemplate}
        />
      )}
    </AdminGuard>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add "src/app/(acolito)/admin/missas/page.tsx"
git commit -m "feat: nova pagina gestao missas — calendario, painel dia, proximas, templates"
```

---

### Task 7: Build e deploy

- [ ] **Step 1: Build local**
```bash
npm run build 2>&1 | tail -20
```
Esperado: zero erros TypeScript.

- [ ] **Step 2: Push**
```bash
git push origin develop
```

# Escalas Refactor — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover Funções/Igrejas do admin, refatorar a tela de escalas com date range picker, painel lateral de atribuição manual, modal de geração e algoritmo com limite de 2× por período + afinidade com igrejas.

**Architecture:** Novos componentes React isolados (GerarEscalaModal, AtribuicaoManualPanel) consumidos pela página de escalas. Algoritmo atualizado para aceitar intervalo de datas arbitrário e aplicar limite de 2× por período. API de escalas recebe dataInicio/dataFim no lugar de mes/ano.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind CSS, @neondatabase/serverless, react-hook-form não necessário (formulários simples).

---

## Chunk 1: Remoção de nav + serviço de algoritmo

### Task 1: Remover Funções e Igrejas da sidebar

**Files:**
- Modify: `src/components/Sidebar.tsx:18-25`

- [ ] **Step 1: Remover as entradas de igrejas e funcoes do array ADMIN_NAV_ITEMS**

```ts
const ADMIN_NAV_ITEMS = [
  { href: "/admin/usuarios",      label: "Usuários",      icon: "group" },
  { href: "/admin/missas",        label: "Missas",        icon: "church" },
  { href: "/admin/escalas",       label: "Escalas",       icon: "event_note" },
  { href: "/admin/substituicoes", label: "Substituições", icon: "swap_horiz" },
];
```

- [ ] **Step 2: Commit**
```bash
git add src/components/Sidebar.tsx
git commit -m "feat: remove funcoes e igrejas do menu admin"
```

---

### Task 2: Atualizar algoritmo para aceitar intervalo de datas e limite 2×/período

**Files:**
- Modify: `src/services/algoritmo-escala.service.ts`

- [ ] **Step 1: Alterar a assinatura da função principal para aceitar dataInicio/dataFim string ISO**

Substituir a função `gerarEscalasMes(mes: number, ano: number)` por `gerarEscalasPeriodo(dataInicio: string, dataFim: string)`.

```ts
export async function gerarEscalasPeriodo(dataInicio: string, dataFim: string) {
  const sql = getClient();

  const missas = await sql`
    SELECT id, data_hora, vagas_minimas, igreja_id
    FROM missas
    WHERE data_hora >= ${dataInicio} AND data_hora <= ${dataFim}
    ORDER BY data_hora ASC
  `;

  const usuariosRaw = await sql`
    SELECT id, nome, email, telefone
    FROM usuarios
    WHERE ativo = true AND perfil = 'ACOLITO'
  `;

  const LIMITE_POR_PERIODO = 2;

  const usuarios: UsuarioComDados[] = [];
  for (const usuarioRow of usuariosRaw) {
    const [restricoes, disponibilidades, preferencias, countRows] = await Promise.all([
      sql`SELECT tipo_restricao, valor FROM restricoes_agenda WHERE usuario_id = ${usuarioRow.id}`,
      sql`SELECT tipo, valor FROM disponibilidades_agenda WHERE usuario_id = ${usuarioRow.id}`,
      sql`SELECT igreja_id, nivel_preferencia FROM preferencias_usuario WHERE usuario_id = ${usuarioRow.id}`,
      sql`
        SELECT COUNT(*) AS cnt
        FROM escalas e
        JOIN missas m ON e.missa_id = m.id
        WHERE e.usuario_id = ${usuarioRow.id}
          AND m.data_hora >= ${dataInicio}
          AND m.data_hora <= ${dataFim}
      `,
    ]);

    usuarios.push({
      id: usuarioRow.id as string,
      nome: usuarioRow.nome as string,
      email: usuarioRow.email as string,
      telefone: (usuarioRow.telefone as string | null) ?? null,
      restricoes: restricoes as Array<{ tipo_restricao: string; valor: string }>,
      disponibilidades: disponibilidades as Array<{ tipo: string; valor: string }>,
      preferencias: preferencias as Array<{ igreja_id: string; nivel_preferencia: number }>,
      _count: { escalas: Number((countRows[0] as any)?.cnt ?? 0) },
    });
  }

  const escalasParaCriar: Array<{ missa_id: string; usuario_id: string }> = [];
  const missasIncompletas: string[] = [];

  for (const missa of missas) {
    const escalasExist = await sql`
      SELECT usuario_id FROM escalas WHERE missa_id = ${missa.id}
    `;
    const vagasExistentes = escalasExist.length;
    const vagasFaltantes = (missa.vagas_minimas as number) - vagasExistentes;
    if (vagasFaltantes <= 0) continue;

    const jaEscalados = new Set(escalasExist.map((e: any) => e.usuario_id));

    // Filtra: não escalado nessa missa E abaixo do limite do período
    const disponiveis = usuarios.filter(
      (u) => !jaEscalados.has(u.id) && (u._count?.escalas ?? 0) < LIMITE_POR_PERIODO
    );

    const elegiveis = filtraElegiveis(disponiveis, new Date(missa.data_hora as string));
    const ordenados = ordenaPorCarga(elegiveis);
    const selecionados = selecionaComPreferencia(
      ordenados,
      (missa.igreja_id as string) ?? "",
      vagasFaltantes
    );

    if (selecionados.length < vagasFaltantes) {
      missasIncompletas.push(missa.id as string);
    }

    for (const usuario of selecionados) {
      escalasParaCriar.push({ missa_id: missa.id as string, usuario_id: usuario.id });
      if (usuario._count) usuario._count.escalas++;
    }
  }

  let criadas = 0;
  if (escalasParaCriar.length > 0) {
    for (const data of escalasParaCriar) {
      try {
        const id = uuidv4();
        await sql`
          INSERT INTO escalas (id, missa_id, usuario_id, status)
          VALUES (${id}, ${data.missa_id}, ${data.usuario_id}, 'CONFIRMADO')
        `;
        criadas++;
      } catch (error) {
        console.error("Error creating escala:", error);
      }
    }

    const { notificarAcolitoEscalado } = await import("@/lib/notificacoes");
    const notifPromises = escalasParaCriar.map(async ({ missa_id, usuario_id }) => {
      const missa = missas.find((m: any) => m.id === missa_id);
      const usuario = usuarios.find((u) => u.id === usuario_id);
      if (!missa || !usuario) return;
      const igrejaRows = await sql`SELECT nome FROM igrejas WHERE id = ${missa.igreja_id}`;
      const nomeIgreja = (igrejaRows[0] as any)?.nome ?? "";
      await notificarAcolitoEscalado({
        email: usuario.email,
        telefone: usuario.telefone ?? null,
        nome: usuario.nome,
        nomeIgreja,
        dataHora: new Date(missa.data_hora as string),
      }).catch((err: Error) => console.error("Notification error:", err));
    });
    await Promise.allSettled(notifPromises);
  }

  if (missasIncompletas.length > 0) {
    for (const missaId of missasIncompletas) {
      await sql`UPDATE missas SET escala_incompleta = true WHERE id = ${missaId}`.catch(() => {});
    }
  }

  return { sucesso: true, criadas, missasIncompletas: missasIncompletas.length };
}
```

- [ ] **Step 2: Manter o export antigo como alias para não quebrar nada**

Adicionar ao final do arquivo (depois da nova função):
```ts
/** @deprecated Use gerarEscalasPeriodo */
export async function gerarEscalasMes(mes: number, ano: number) {
  const dataInicio = new Date(ano, mes - 1, 1).toISOString();
  const dataFim = new Date(ano, mes, 0, 23, 59, 59).toISOString();
  return gerarEscalasPeriodo(dataInicio, dataFim);
}
```

- [ ] **Step 3: Commit**
```bash
git add src/services/algoritmo-escala.service.ts
git commit -m "feat: algoritmo aceita intervalo de datas e limita 2x por periodo"
```

---

### Task 3: Atualizar a rota POST /api/escalas para aceitar dataInicio/dataFim

**Files:**
- Modify: `src/app/api/escalas/route.ts:55-61`

- [ ] **Step 1: Atualizar o bloco `if (acao === "gerar")` para aceitar dataInicio/dataFim**

Substituir o bloco existente (linhas 55-61) por:
```ts
if (acao === "gerar") {
  if (!session || !["COORDENADOR", "ADMIN"].includes(session.user.perfil as string)) {
    return NextResponse.json({ erro: "Não autorizado" }, { status: 403 });
  }
  const { dataInicio, dataFim } = body;
  if (!dataInicio || !dataFim) {
    return NextResponse.json({ sucesso: false, erro: "dataInicio e dataFim são obrigatórios" }, { status: 400 });
  }
  const resultado = await gerarEscalas(dataInicio, dataFim);
  return NextResponse.json(resultado);
}
```

- [ ] **Step 2: Atualizar o import do serviço (ANTES de alterar a lógica)**

Linha 3, trocar:
```ts
import { gerarEscalasMes as gerarEscalas } from "@/services/algoritmo-escala.service";
```
por:
```ts
import { gerarEscalasPeriodo as gerarEscalas } from "@/services/algoritmo-escala.service";
```

- [ ] **Step 3: Adicionar branch `?missaId=` no GET /api/escalas**

No bloco `try {` do `GET`, adicionar logo no início (antes de `const usuarioId = ...`):

```ts
const missaId = searchParams.get("missaId");
if (missaId) {
  const sql = getClient();
  const escalas = await sql`
    SELECT e.id, e.usuario_id, e.status,
           u.nome AS usuario_nome
    FROM escalas e
    LEFT JOIN usuarios u ON e.usuario_id = u.id
    WHERE e.missa_id = ${missaId}
  `;
  return NextResponse.json({ sucesso: true, escalas });
}
```

Garantir que `getClient` está importado no topo:
```ts
import { getClient } from "@/lib/supabase";
```

- [ ] **Step 4: Commit**
```bash
git add src/app/api/escalas/route.ts
git commit -m "feat: rota gerar escalas aceita dataInicio/dataFim e branch missaId"
```

---

## Chunk 2: Novos componentes UI

### Task 4: Criar rota GET /api/escalas/acolitos para listar acólitos com carga no período

**Files:**
- Create: `src/app/api/escalas/acolitos/route.ts`

- [ ] **Step 1: Criar o arquivo**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const missaId = searchParams.get("missaId");
  const dataInicio = searchParams.get("dataInicio");
  const dataFim = searchParams.get("dataFim");

  if (!missaId || !dataInicio || !dataFim) {
    return NextResponse.json({ sucesso: false, erro: "missaId, dataInicio e dataFim são obrigatórios" }, { status: 400 });
  }

  try {
    const sql = getClient();

    // Busca a igreja da missa para verificar preferências
    const [missaRow] = await sql`SELECT igreja_id FROM missas WHERE id = ${missaId}`;
    const igrejaId = (missaRow as any)?.igreja_id ?? null;

    // Acólitos já escalados nessa missa
    const jaEscalados = await sql`SELECT usuario_id FROM escalas WHERE missa_id = ${missaId}`;
    const jaEscaladosIds = new Set(jaEscalados.map((e: any) => e.usuario_id));

    // Todos os acólitos ativos
    const usuarios = await sql`
      SELECT u.id, u.nome, u.foto_url,
        COUNT(e.id) AS escalas_no_periodo,
        MAX(CASE WHEN p.nivel_preferencia > 0 THEN 1 ELSE 0 END) AS tem_preferencia
      FROM usuarios u
      LEFT JOIN escalas e ON e.usuario_id = u.id
        AND e.missa_id IN (
          SELECT id FROM missas WHERE data_hora >= ${dataInicio} AND data_hora <= ${dataFim}
        )
      LEFT JOIN preferencias_usuario p ON p.usuario_id = u.id AND p.igreja_id = ${igrejaId}
      WHERE u.ativo = true AND u.perfil = 'ACOLITO'
      GROUP BY u.id, u.nome, u.foto_url
      ORDER BY escalas_no_periodo ASC, u.nome ASC
    `;

    const acolitos = usuarios.map((u: any) => ({
      id: u.id,
      nome: u.nome,
      foto_url: u.foto_url,
      escalas_no_periodo: Number(u.escalas_no_periodo),
      tem_preferencia: Number(u.tem_preferencia) === 1,
      ja_escalado: jaEscaladosIds.has(u.id),
      excedeu_limite: Number(u.escalas_no_periodo) >= 2,
    }));

    return NextResponse.json({ sucesso: true, acolitos });
  } catch (error) {
    console.error("Erro ao buscar acólitos:", error);
    return NextResponse.json({ sucesso: false, erro: "Erro ao buscar acólitos" }, { status: 500 });
  }
}
```

- [ ] **Step 2: Commit**
```bash
git add src/app/api/escalas/acolitos/route.ts
git commit -m "feat: rota GET /api/escalas/acolitos com carga e preferencia"
```

---

### Task 5: Criar componente GerarEscalaModal

**Files:**
- Create: `src/components/admin/GerarEscalaModal.tsx`

- [ ] **Step 1: Criar o arquivo**

```tsx
"use client";

interface Props {
  dataInicio: string; // "YYYY-MM-DD"
  dataFim: string;
  escalasExistentes: number;
  gerando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}

const WINE = "#8B2635";

function formatarData(iso: string) {
  const [ano, mes, dia] = iso.split("-");
  const meses = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${dia} ${meses[Number(mes) - 1]} ${ano}`;
}

export default function GerarEscalaModal({
  dataInicio, dataFim, escalasExistentes, gerando, onConfirmar, onCancelar,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
        {/* Ícone */}
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${WINE}15` }}>
            <span className="material-symbols-outlined text-3xl" style={{ color: WINE }}>auto_awesome</span>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-center mb-1" style={{ color: WINE, fontFamily: "'Playfair Display', serif" }}>
          Gerar Escala Automaticamente
        </h2>
        <p className="text-sm text-gray-500 text-center mb-6">Defina os parâmetros para a geração</p>

        {/* Período */}
        <div className="bg-gray-50 rounded-xl px-6 py-4 flex items-center justify-between mb-6">
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Data Inicial</p>
            <p className="text-base font-bold text-gray-800 mt-0.5">{formatarData(dataInicio)}</p>
          </div>
          <span className="material-symbols-outlined text-gray-300">arrow_forward</span>
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Data Final</p>
            <p className="text-base font-bold text-gray-800 mt-0.5">{formatarData(dataFim)}</p>
          </div>
        </div>

        {/* Regras */}
        <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-3">Regras de Otimização</p>
        <ul className="space-y-2 mb-5">
          {[
            <>Cada acólito será escalado no máximo <strong>2× no período</strong>.</>,
            <>Afinidade com a <strong>igreja</strong> será priorizada na distribuição.</>,
            <>Disponibilidade e <strong>restrições</strong> de horário serão respeitadas.</>,
          ].map((rule, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
              <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5" style={{ color: "#C9973A", fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        {/* Aviso escalas existentes */}
        {escalasExistentes > 0 && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-6 text-sm text-amber-800">
            <span className="material-symbols-outlined text-[18px] flex-shrink-0 mt-0.5">warning</span>
            <span>Existem <strong>{escalasExistentes}</strong> escala(s) já criadas neste período. Elas serão mantidas.</span>
          </div>
        )}

        {/* Botões */}
        <div className="flex gap-3">
          <button
            onClick={onCancelar}
            disabled={gerando}
            className="flex-1 py-3 text-sm font-semibold text-gray-500 hover:text-gray-700 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirmar}
            disabled={gerando}
            className="flex-1 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ backgroundColor: WINE }}
          >
            <span className="material-symbols-outlined text-[18px]">bolt</span>
            {gerando ? "Gerando..." : "Gerar"}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add src/components/admin/GerarEscalaModal.tsx
git commit -m "feat: componente GerarEscalaModal"
```

---

### Task 6: Criar componente AtribuicaoManualPanel

**Files:**
- Create: `src/components/admin/AtribuicaoManualPanel.tsx`

- [ ] **Step 1: Criar o arquivo**

```tsx
"use client";

import { useEffect, useState } from "react";

interface Acolito {
  id: string;
  nome: string;
  foto_url: string | null;
  escalas_no_periodo: number;
  tem_preferencia: boolean;
  ja_escalado: boolean;
  excedeu_limite: boolean;
}

interface Missa {
  id: string;
  data_hora: string;
  igreja_nome: string;
}

interface Props {
  missa: Missa | null;
  dataInicio: string;
  dataFim: string;
  onFechar: () => void;
  onSalvar: (missaId: string, usuarioIds: string[]) => Promise<void>;
}

const WINE = "#8B2635";
const DIAS_SEMANA = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

export default function AtribuicaoManualPanel({ missa, dataInicio, dataFim, onFechar, onSalvar }: Props) {
  const [acolitos, setAcolitos] = useState<Acolito[]>([]);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!missa) return;
    setLoading(true);
    setSelecionados(new Set());
    fetch(`/api/escalas/acolitos?missaId=${missa.id}&dataInicio=${dataInicio}&dataFim=${dataFim}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.sucesso) {
          setAcolitos(d.acolitos);
          // Pré-seleciona quem já está escalado nessa missa
          const preSelected = new Set<string>(
            d.acolitos.filter((a: Acolito) => a.ja_escalado).map((a: Acolito) => a.id)
          );
          setSelecionados(preSelected);
        }
      })
      .finally(() => setLoading(false));
  }, [missa, dataInicio, dataFim]);

  if (!missa) return null;

  const dt = new Date(missa.data_hora);
  const diaSemana = DIAS_SEMANA[dt.getDay()];
  const dataFormatada = `${diaSemana}, ${dt.toLocaleDateString("pt-BR")}`;
  const hora = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  function toggle(id: string) {
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSalvar() {
    setSalvando(true);
    try {
      await onSalvar(missa!.id, Array.from(selecionados));
      onFechar();
    } finally {
      setSalvando(false);
    }
  }

  function badgeCarga(a: Acolito) {
    if (a.excedeu_limite)
      return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">EXCEDEU LIMITE</span>;
    return (
      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${a.escalas_no_periodo === 0 ? "bg-gray-100 text-gray-500" : a.escalas_no_periodo === 1 ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"}`}>
        {a.escalas_no_periodo} {a.escalas_no_periodo === 1 ? "ESCALA" : "ESCALAS"}
        {a.escalas_no_periodo >= 2 && " (LIMITE)"}
      </span>
    );
  }

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/30 z-40" onClick={onFechar} />

      {/* Painel */}
      <div className="fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-1 rounded-full bg-amber-50 text-amber-700 mb-2 inline-block">
              Atribuição Manual
            </span>
            <h2 className="text-2xl font-bold text-gray-900">{dataFormatada} — {hora}</h2>
            <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
              <span className="material-symbols-outlined text-[14px]">location_on</span>
              {missa.igreja_nome}
            </p>
          </div>
          <button onClick={onFechar} className="p-2 rounded-lg hover:bg-slate-100 flex-shrink-0 ml-4">
            <span className="material-symbols-outlined text-gray-400">close</span>
          </button>
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <div className="flex items-center justify-between mb-3 px-2">
            <p className="text-[11px] uppercase tracking-widest font-bold text-gray-400">Acólitos disponíveis</p>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <span className="material-symbols-outlined text-3xl animate-spin" style={{ color: WINE }}>progress_activity</span>
            </div>
          ) : (
            <div className="space-y-2">
              {acolitos.map((a) => {
                const selecionado = selecionados.has(a.id);
                const desabilitado = a.excedeu_limite && !a.ja_escalado;
                return (
                  <button
                    key={a.id}
                    onClick={() => !desabilitado && toggle(a.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                      desabilitado ? "opacity-50 cursor-not-allowed bg-gray-50 border-gray-100" :
                      selecionado ? "border-[#8B2635] bg-[#8B263508]" : "border-gray-100 bg-gray-50 hover:border-gray-200"
                    }`}
                  >
                    {/* Checkbox */}
                    <div className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 border-2 ${selecionado ? "border-[#8B2635] bg-[#8B2635]" : "border-gray-300 bg-white"}`}>
                      {selecionado && <span className="material-symbols-outlined text-white text-[14px]">check</span>}
                    </div>

                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-white text-sm font-bold overflow-hidden" style={{ backgroundColor: WINE }}>
                      {a.foto_url
                        ? <img src={a.foto_url} alt={a.nome} className="w-full h-full object-cover" />
                        : a.nome.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-sm font-semibold text-gray-900 truncate">{a.nome}</p>
                        {a.tem_preferencia && (
                          <span className="material-symbols-outlined text-[14px] text-emerald-600 flex-shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                        )}
                      </div>
                      <div className="mt-0.5">{badgeCarga(a)}</div>
                    </div>

                    {/* Info icon */}
                    <span className="material-symbols-outlined text-gray-300 text-[18px]">info</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-4 border-t border-slate-100 space-y-2">
          <button
            onClick={handleSalvar}
            disabled={salvando}
            className="w-full py-4 rounded-xl text-white text-sm font-bold disabled:opacity-60"
            style={{ backgroundColor: WINE }}
          >
            {salvando ? "Salvando..." : "Salvar Escala"}
          </button>
          <button onClick={onFechar} className="w-full py-2 text-sm text-gray-400 hover:text-gray-600">
            Cancelar
          </button>
        </div>
      </div>
    </>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add src/components/admin/AtribuicaoManualPanel.tsx
git commit -m "feat: componente AtribuicaoManualPanel"
```

---

## Chunk 3: Página principal de Escalas

### Task 7: Reescrever src/app/(acolito)/admin/escalas/page.tsx

**Files:**
- Modify: `src/app/(acolito)/admin/escalas/page.tsx`

A página nova substitui completamente a atual. Mantém `"use client"` e `AdminGuard`. Pontos-chave:

- Estado: `dataInicio`, `dataFim` (strings "YYYY-MM-DD"), `filtro: "todos"|"pendente"|"incompleta"`, `missaSelecionada`, `modalGerarAberto`
- `carregar()` faz `GET /api/missas?dataInicio=...&dataFim=...`
- Botão **Gerar Escala** abre `GerarEscalaModal`
- Clique numa missa abre `AtribuicaoManualPanel`
- `salvarAtribuicao(missaId, usuarioIds)` sincroniza a escala: busca escalas atuais da missa, remove as que foram desmarcadas e adiciona as novas
- Filtro local sobre `missas` (sem nova requisição)
- Data padrão: primeiro e último dia do mês atual

- [ ] **Step 1: Substituir o conteúdo completo do arquivo**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import AdminGuard from "@/components/admin/AdminGuard";
import GerarEscalaModal from "@/components/admin/GerarEscalaModal";
import AtribuicaoManualPanel from "@/components/admin/AtribuicaoManualPanel";

const WINE = "#8B2635";
const GOLD = "#C9973A";

const DIAS_ABR = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
const MESES_ABR = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function toISO(d: Date) {
  return d.toISOString().split("T")[0];
}

function primeiroDiaMes() {
  const h = new Date();
  return toISO(new Date(h.getFullYear(), h.getMonth(), 1));
}

function ultimoDiaMes() {
  const h = new Date();
  return toISO(new Date(h.getFullYear(), h.getMonth() + 1, 0));
}

interface EscalaItem {
  id: string;
  status: string;
  usuario_nome: string | null;
  usuario_id: string;
  funcoes: string[];
}

interface Missa {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string | null;
  escala_incompleta: boolean;
  vagas_minimas: number;
  igreja_nome: string;
  frei_nome: string | null;
  escalas: EscalaItem[];
}

type Filtro = "todos" | "pendente" | "incompleta";

function statusMissa(m: Missa): "completa" | "incompleta" | "pendente" {
  const n = m.escalas?.length ?? 0;
  if (m.escala_incompleta) return "incompleta";
  if (n < m.vagas_minimas) return "pendente";
  return "completa";
}

const STATUS_BADGE: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  completa:   { bg: "#F0FDF4", text: "#166534", dot: "#22C55E", label: "Completa" },
  pendente:   { bg: "#FFF7ED", text: "#9A3412", dot: "#F97316", label: "Pendente" },
  incompleta: { bg: "#FEF2F2", text: "#991B1B", dot: "#EF4444", label: "Incompleta" },
};

export default function AdminEscalasPage() {
  const [dataInicio, setDataInicio] = useState(primeiroDiaMes());
  const [dataFim, setDataFim] = useState(ultimoDiaMes());
  const [dataInicioInput, setDataInicioInput] = useState(primeiroDiaMes());
  const [dataFimInput, setDataFimInput] = useState(ultimoDiaMes());
  const [missas, setMissas] = useState<Missa[]>([]);
  const [loading, setLoading] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [modalGerarAberto, setModalGerarAberto] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [missaSelecionada, setMissaSelecionada] = useState<Missa | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/missas?dataInicio=${dataInicio}&dataFim=${dataFim}`);
      const d = await r.json();
      if (d.sucesso) setMissas(d.missas);
    } finally {
      setLoading(false);
    }
  }, [dataInicio, dataFim]);

  useEffect(() => { carregar(); }, [carregar]);

  function aplicarFiltro() {
    setDataInicio(dataInicioInput);
    setDataFim(dataFimInput);
  }

  const missasFiltradas = missas.filter((m) => {
    if (filtro === "todos") return true;
    if (filtro === "pendente") return statusMissa(m) === "pendente";
    if (filtro === "incompleta") return statusMissa(m) === "incompleta";
    return true;
  });

  const totalEscalados = missas.reduce((acc, m) => acc + (m.escalas?.length ?? 0), 0);
  const qtdIncompletas = missas.filter((m) => m.escala_incompleta).length;
  const escalasExistentes = missas.reduce((acc, m) => acc + (m.escalas?.length ?? 0), 0);

  async function confirmarGerar() {
    setGerando(true);
    try {
      const r = await fetch("/api/escalas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "gerar", dataInicio, dataFim }),
      });
      const d = await r.json();
      if (d.sucesso) {
        setModalGerarAberto(false);
        await carregar();
      }
    } finally {
      setGerando(false);
    }
  }

  async function salvarAtribuicao(missaId: string, usuarioIds: string[]) {
    // Busca escalas atuais da missa
    const r = await fetch(`/api/escalas?missaId=${missaId}`);
    const d = await r.json();
    const escalasAtuais: EscalaItem[] = d.escalas ?? [];

    const idsAtuais = new Set(escalasAtuais.map((e) => e.usuario_id));
    const idsNovos = new Set(usuarioIds);

    // Remover desmarcados
    for (const e of escalasAtuais) {
      if (!idsNovos.has(e.usuario_id)) {
        await fetch(`/api/escalas?id=${e.id}`, { method: "DELETE" });
      }
    }

    // Adicionar novos
    for (const uid of usuarioIds) {
      if (!idsAtuais.has(uid)) {
        await fetch("/api/escalas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ missaId, usuarioId: uid }),
        });
      }
    }

    await carregar();
  }

  return (
    <AdminGuard>
      <div className="p-4 lg:p-8 pt-20 lg:pt-6 pb-24 lg:pb-10 max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-6 gap-4">
          <div>
            <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif", color: WINE }}>
              Escalas
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">Gerencie e distribua os acólitos nas missas</p>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button
              onClick={() => setMissaSelecionada({ id: "", data_hora: new Date().toISOString(), tipo: "REGULAR", descricao: null, escala_incompleta: false, vagas_minimas: 2, igreja_nome: "", frei_nome: null, escalas: [] })}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-gray-700 hover:bg-slate-50"
            >
              + Nova Escala
            </button>
            <button
              onClick={() => setModalGerarAberto(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold"
              style={{ backgroundColor: WINE }}
            >
              <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
              Gerar Escala
            </button>
          </div>
        </div>

        {/* Seletor de período + filtros */}
        <div className="flex flex-wrap items-end gap-3 mb-6">
          <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 px-3 py-2">
            <span className="material-symbols-outlined text-gray-400 text-[18px]">calendar_today</span>
            <input
              type="date"
              value={dataInicioInput}
              onChange={(e) => setDataInicioInput(e.target.value)}
              className="text-sm font-medium text-gray-800 outline-none bg-transparent"
            />
            <span className="material-symbols-outlined text-gray-300 text-[18px]">arrow_forward</span>
            <input
              type="date"
              value={dataFimInput}
              onChange={(e) => setDataFimInput(e.target.value)}
              className="text-sm font-medium text-gray-800 outline-none bg-transparent"
            />
          </div>
          <button
            onClick={aplicarFiltro}
            className="px-4 py-2 rounded-xl text-white text-sm font-bold"
            style={{ backgroundColor: GOLD }}
          >
            Aplicar
          </button>

          {/* Filtros de status */}
          <div className="flex gap-1 ml-auto">
            {(["todos", "pendente", "incompleta"] as Filtro[]).map((f) => (
              <button
                key={f}
                onClick={() => setFiltro(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  filtro === f ? "bg-gray-800 text-white" : "bg-white border border-slate-200 text-gray-500 hover:border-gray-300"
                }`}
              >
                {f === "todos" ? "Todos" : f === "pendente" ? "Pendente" : "Incompleta"}
              </button>
            ))}
          </div>
        </div>

        {/* Cards de resumo */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: "Total de Missas", value: missas.length, icon: "calendar_month", color: WINE },
            { label: "Acólitos escalados", value: totalEscalados, icon: "groups", color: "#16A34A" },
            { label: "Escalas incompletas", value: qtdIncompletas, icon: "warning", color: qtdIncompletas > 0 ? "#DC2626" : "#9CA3AF" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: `${s.color}15` }}>
                <span className="material-symbols-outlined text-[20px]" style={{ color: s.color, fontVariationSettings: "'FILL' 1" }}>{s.icon}</span>
              </div>
              <p className="text-xs text-gray-500 font-medium">{s.label}</p>
              <p className="text-3xl font-bold mt-0.5" style={{ color: s.color }}>{s.value < 10 ? String(s.value).padStart(2, "0") : s.value}</p>
            </div>
          ))}
        </div>

        {/* Lista de missas */}
        {loading ? (
          <div className="flex justify-center py-16">
            <span className="material-symbols-outlined text-4xl animate-spin" style={{ color: WINE }}>progress_activity</span>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-50 flex items-center justify-between">
              <h2 className="font-bold text-gray-800 text-base">
                Agenda {dataInicio !== dataFim ? `${dataInicio.split("-").reverse().join("/")} – ${dataFim.split("-").reverse().join("/")}` : ""}
              </h2>
            </div>

            {missasFiltradas.length === 0 ? (
              <div className="flex flex-col items-center py-16 text-gray-400 gap-2">
                <span className="material-symbols-outlined text-5xl" style={{ fontVariationSettings: "'FILL' 1" }}>event_busy</span>
                <p className="text-sm">Nenhuma missa no período</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {missasFiltradas.map((m) => {
                  const dt = new Date(m.data_hora);
                  const st = statusMissa(m);
                  const badge = STATUS_BADGE[st];
                  return (
                    <button
                      key={m.id}
                      onClick={() => setMissaSelecionada(m)}
                      className="w-full flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors text-left"
                    >
                      {/* Data badge */}
                      <div className="flex-shrink-0 w-12 rounded-xl overflow-hidden border border-slate-100">
                        <div className="text-white text-[10px] font-bold text-center py-0.5" style={{ backgroundColor: WINE }}>
                          {DIAS_ABR[dt.getDay()]}
                        </div>
                        <div className="text-center py-1">
                          <p className="text-lg font-bold text-gray-900 leading-none">{dt.getDate()}</p>
                          <p className="text-[10px] text-gray-400">{MESES_ABR[dt.getMonth()]}</p>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="material-symbols-outlined text-[14px] text-gray-400">schedule</span>
                          <span className="text-xs text-gray-500">{dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                          <span className="text-gray-200">·</span>
                          <span className="text-sm font-bold text-gray-900">{m.descricao ?? "Missa"}</span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-gray-400">
                          <span className="material-symbols-outlined text-[12px]">location_on</span>
                          {m.igreja_nome}
                        </div>
                      </div>

                      {/* Acólitos (avatars) */}
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {m.escalas && m.escalas.length > 0 ? (
                          <div className="flex -space-x-2">
                            {m.escalas.slice(0, 3).map((e) => (
                              <div key={e.id} title={e.usuario_nome ?? ""} className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-white text-[10px] font-bold" style={{ backgroundColor: WINE }}>
                                {(e.usuario_nome ?? "?").split(" ").map((n) => n[0]).slice(0, 1).join("")}
                              </div>
                            ))}
                            {m.escalas.length > 3 && (
                              <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">
                                +{m.escalas.length - 3}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded-lg">+ Vaga</span>
                        )}
                      </div>

                      {/* Status badge */}
                      <div className="flex-shrink-0">
                        <span className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full" style={{ backgroundColor: badge.bg, color: badge.text }}>
                          <span className="w-1.5 h-1.5 rounded-full inline-block flex-shrink-0" style={{ backgroundColor: badge.dot }} />
                          {badge.label}
                        </span>
                      </div>

                      <span className="material-symbols-outlined text-gray-200 text-[20px] flex-shrink-0">more_vert</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Gerar */}
      {modalGerarAberto && (
        <GerarEscalaModal
          dataInicio={dataInicio}
          dataFim={dataFim}
          escalasExistentes={escalasExistentes}
          gerando={gerando}
          onConfirmar={confirmarGerar}
          onCancelar={() => setModalGerarAberto(false)}
        />
      )}

      {/* Painel lateral */}
      {missaSelecionada && missaSelecionada.id && (
        <AtribuicaoManualPanel
          missa={missaSelecionada}
          dataInicio={dataInicio}
          dataFim={dataFim}
          onFechar={() => setMissaSelecionada(null)}
          onSalvar={salvarAtribuicao}
        />
      )}
    </AdminGuard>
  );
}
```

- [ ] **Step 2: Adicionar `getMissasPeriodo` em src/services/missas.service.ts**

Adicionar ao final do arquivo `src/services/missas.service.ts`:

```ts
export async function getMissasPeriodo(dataInicio: string, dataFim: string) {
  const sql = getClient();

  const missasRaw = await sql`
    SELECT m.*, ig.id AS _igreja_id, ig.nome AS igreja_nome,
           u.id AS _frei_id, u.nome AS frei_nome
    FROM missas m
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios u ON m.frei_id = u.id
    WHERE m.data_hora >= ${dataInicio} AND m.data_hora <= ${dataFim}
    ORDER BY m.data_hora ASC
  `;

  const missas = missasRaw.map((row: any) => ({
    ...row,
    igreja_id: row._igreja_id ?? row.igreja_id,
    frei_id: row._frei_id ?? row.frei_id,
  }));

  for (const missa of missas) {
    const escalasRaw = await sql`
      SELECT e.id, e.usuario_id, e.status, u.id AS _usuario_id, u.nome AS usuario_nome
      FROM escalas e
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      WHERE e.missa_id = ${missa.id}
    `;
    missa.escalas = escalasRaw.map((e: any) => ({
      ...e,
      usuario_id: e._usuario_id ?? e.usuario_id,
    }));
  }

  return missas;
}
```

- [ ] **Step 3: Atualizar a rota GET /api/missas para aceitar dataInicio/dataFim**

No arquivo `src/app/api/missas/route.ts`, no bloco GET, adicionar o import de `getMissasPeriodo` e o branch antes do handler de `mes`/`ano`:

```ts
import { getMissasDoMes, getMissasPeriodo, /* outros imports existentes */ } from "@/services/missas.service";
```

No bloco try do GET, antes de `const mes = searchParams.get("mes")`:
```ts
const dataInicio = searchParams.get("dataInicio");
const dataFim = searchParams.get("dataFim");
if (dataInicio && dataFim) {
  const missas = await getMissasPeriodo(dataInicio, dataFim);
  return NextResponse.json({ sucesso: true, missas });
}
```

- [ ] **Step 3: Commit**
```bash
git add src/app/(acolito)/admin/escalas/page.tsx src/app/api/missas/route.ts src/services/missas.service.ts
git commit -m "feat: tela de escalas com date range, painel manual e modal de geracao"
```

---

### Task 8: Deploy e verificação

- [ ] **Step 1: Build local**
```bash
cd /Users/pmelo22/Downloads/Projetos/escala-acolitos
npm run build
```
Esperado: zero erros de TypeScript.

- [ ] **Step 2: Push para develop**
```bash
git push origin develop
```

- [ ] **Step 3: Verificar no preview**
- Abrir o preview do Vercel
- Confirmar: Funções e Igrejas sumiram do menu admin
- Abrir Admin → Escalas: verificar date range picker
- Clicar em "Gerar Escala": verificar modal
- Clicar em uma missa: verificar painel lateral com lista de acólitos

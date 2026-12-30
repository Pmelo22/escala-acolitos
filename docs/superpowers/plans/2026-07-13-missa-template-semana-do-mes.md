# Missa template com regra de "semana do mês" e aviso — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cadastrar a missa recorrente de terça-feira 19h30 na Paróquia Santo Antônio de Pádua, onde a 1ª terça do mês exige 5 acólitos (2 para servir + 3 para liturgia) com aviso, e as demais terças exigem 2 acólitos.

**Architecture:** Adicionar 3 colunas nullable a `missas_template` (`semana_do_mes`, `pular_semana_do_mes`, `aviso`), ensinar a lógica de geração de missas (`gerarMissasDoMes` e `getMissasComOcorrencias`) a filtrar pela ocorrência do dia da semana dentro do mês, e semear os dados (4 funções de liturgia + 2 linhas de template) via script único.

**Tech Stack:** Next.js/TypeScript, `@neondatabase/serverless` (Neon Postgres), Jest.

## Global Constraints

- Banco: Neon Postgres, connection string em `.env.local` → `DATABASE_URL` (não versionado, já existe localmente).
- Convenção de dia da semana: `Date.getDay()` — domingo=0 ... sábado=6. Terça-feira = 2.
- Migração de schema deve ser aditiva/idempotente (`ADD COLUMN IF NOT EXISTS`) — não pode quebrar templates existentes (colunas novas são `NULL` por padrão = comportamento atual preservado).
- Igreja: Paróquia Santo Antônio de Pádua, id `d43aef8f-ae11-4736-bad4-030516e25a66` (confirmado via query direta ao banco em 2026-07-13).
- Testes seguem o padrão já existente em `src/__tests__/services/missas.service.test.ts` (mock de `getClient` retornando uma função `mockSql` que simula o client `sql` tagged-template do Neon).

---

### Task 1: Migração de schema — colunas novas em `missas_template`

**Files:**
- Create: `scripts/2026-07-13-add-semana-do-mes-columns.mjs`

**Interfaces:**
- Produces: colunas `missas_template.semana_do_mes INTEGER NULL`, `missas_template.pular_semana_do_mes INTEGER NULL`, `missas_template.aviso TEXT NULL`, consumidas pelas Tasks 2, 3, 4 e 5.

- [ ] **Step 1: Escrever o script de migração**

```js
// scripts/2026-07-13-add-semana-do-mes-columns.mjs
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
for (const line of envContent.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [key, ...rest] = line.split('=');
  if (!key) continue;
  let value = rest.join('=').trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  process.env[key.trim()] = value;
}

const sql = neon(process.env.DATABASE_URL);

await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS semana_do_mes INTEGER`;
await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS pular_semana_do_mes INTEGER`;
await sql`ALTER TABLE missas_template ADD COLUMN IF NOT EXISTS aviso TEXT`;

const cols = await sql`
  SELECT column_name, data_type
  FROM information_schema.columns
  WHERE table_name = 'missas_template'
    AND column_name IN ('semana_do_mes', 'pular_semana_do_mes', 'aviso')
  ORDER BY column_name
`;
console.log('Colunas confirmadas:', cols);
```

- [ ] **Step 2: Rodar o script**

Run: `node scripts/2026-07-13-add-semana-do-mes-columns.mjs`
Expected: imprime as 3 colunas com seus tipos (`aviso` = `text`, `pular_semana_do_mes` = `integer`, `semana_do_mes` = `integer`), sem erro.

- [ ] **Step 3: Commit**

```bash
git add scripts/2026-07-13-add-semana-do-mes-columns.mjs
git commit -m "feat(db): adiciona colunas semana_do_mes/pular_semana_do_mes/aviso em missas_template"
```

---

### Task 2: `gerarMissasDoMes` respeita semana do mês e propaga aviso

**Files:**
- Modify: `src/services/missas.service.ts:207-244` (função `gerarMissasDoMes`)
- Modify: `src/services/missas.service.ts` (adicionar helper `ocorrenciaNoMes` perto de `localDateStr`, por volta da linha 25)
- Test: `src/__tests__/services/missas.service.test.ts`

**Interfaces:**
- Consumes: colunas `semana_do_mes`, `pular_semana_do_mes`, `aviso` da Task 1.
- Produces: `ocorrenciaNoMes(d: Date): number` — reutilizada pela Task 3.

- [ ] **Step 1: Escrever o teste que falha**

Adicionar ao final de `src/__tests__/services/missas.service.test.ts` (dentro do mesmo arquivo, novo `it` dentro do `describe("gerarMissasDoMes", ...)`):

```ts
  it("respects semana_do_mes and pular_semana_do_mes, and copies aviso into descricao", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([
      {
        id: "tA",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 5,
        igreja_id: "ig1",
        frei_id: null,
        semana_do_mes: 1,
        pular_semana_do_mes: null,
        aviso: "Aviso liturgia",
      },
      {
        id: "tB",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 2,
        igreja_id: "ig1",
        frei_id: null,
        semana_do_mes: null,
        pular_semana_do_mes: 1,
        aviso: null,
      },
    ]);
    mockedGetClient.mockReturnValue(mockSql as never);

    // Julho de 2026: terças nos dias 7 (ocorrência 1), 14 (2), 21 (3), 28 (4)
    const result = await gerarMissasDoMes(7, 2026);

    const insertCalls = mockSql.mock.calls.filter(([strings]) =>
      Array.isArray(strings) && String(strings[0]).includes("INSERT INTO missas")
    );

    expect(result).toEqual({ geradas: 4 });
    expect(insertCalls).toHaveLength(4);

    // insertCalls[i] = [strings, id, template.id, igreja_id, frei_id, dataHora, vagas_minimas, aviso]
    const porTemplate = insertCalls.map((call) => ({
      templateId: call[2],
      vagasMinimas: call[6],
      aviso: call[7],
    }));

    const deTA = porTemplate.filter((c) => c.templateId === "tA");
    const deTB = porTemplate.filter((c) => c.templateId === "tB");

    expect(deTA).toHaveLength(1);
    expect(deTA[0]).toEqual({ templateId: "tA", vagasMinimas: 5, aviso: "Aviso liturgia" });

    expect(deTB).toHaveLength(3);
    expect(deTB.every((c) => c.vagasMinimas === 2 && c.aviso === null)).toBe(true);
  });
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/__tests__/services/missas.service.test.ts -t "respects semana_do_mes"`
Expected: FAIL — `result` não é `{ geradas: 4 }` (hoje o código ignora `semana_do_mes`/`pular_semana_do_mes` e gera 8 missas, 4 de cada template, para as 4 terças).

- [ ] **Step 3: Implementar o helper e a lógica**

Em `src/services/missas.service.ts`, logo após a função `localDateStr` (linha ~25, antes de `localDateTimeStr`), adicionar:

```ts
/**
 * Retorna a ocorrência (1-based) do dia da semana de `d` dentro do mês.
 * Ex.: primeira terça do mês → 1, segunda terça → 2, etc.
 */
function ocorrenciaNoMes(d: Date): number {
  return Math.ceil(d.getDate() / 7);
}
```

Substituir a função `gerarMissasDoMes` inteira (linhas 207-244) por:

```ts
export async function gerarMissasDoMes(mes: number, ano: number) {
  const sql = getClient();
  const templates = await sql`
    SELECT id, dia_semana, horario, igreja_id, frei_id, vagas_minimas,
           semana_do_mes, pular_semana_do_mes, aviso
    FROM missas_template
    WHERE ativo = true
  `;

  const inicio = new Date(ano, mes - 1, 1);
  const fim = new Date(ano, mes, 0);

  let geradas = 0;

  for (const template of templates) {
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      const ocorrencia = ocorrenciaNoMes(cursor);
      const aplicaSemana =
        (template.semana_do_mes == null || Number(template.semana_do_mes) === ocorrencia) &&
        (template.pular_semana_do_mes == null || Number(template.pular_semana_do_mes) !== ocorrencia);

      if (cursor.getDay() === template.dia_semana && aplicaSemana) {
        const [hora, minuto] = (template.horario as string).split(":").map(Number);
        const dataHora = new Date(cursor);
        dataHora.setHours(hora, minuto, 0, 0);
        const id = uuidv4();
        try {
          await sql`
            INSERT INTO missas (id, template_id, igreja_id, frei_id, data_hora, vagas_minimas, tipo, descricao)
            VALUES (${id}, ${template.id}, ${template.igreja_id}, ${template.frei_id ?? null}, ${localDateTimeStr(dataHora)}, ${template.vagas_minimas}, 'REGULAR', ${template.aviso ?? null})
            ON CONFLICT DO NOTHING
          `;
          geradas++;
        } catch {
          // ignore
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  return { geradas };
}
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx jest src/__tests__/services/missas.service.test.ts`
Expected: PASS — os dois testes do `describe("gerarMissasDoMes", ...)` (o já existente e o novo) passam.

- [ ] **Step 5: Commit**

```bash
git add src/services/missas.service.ts src/__tests__/services/missas.service.test.ts
git commit -m "feat(missas): gerarMissasDoMes respeita semana_do_mes/pular_semana_do_mes e propaga aviso"
```

---

### Task 3: `getMissasComOcorrencias` respeita semana do mês e propaga aviso nos "pendentes"

**Files:**
- Modify: `src/services/missas.service.ts:383-462` (função `getMissasComOcorrencias`)
- Test: `src/__tests__/services/missas.service.test.ts`

**Interfaces:**
- Consumes: `ocorrenciaNoMes` (Task 2), colunas `semana_do_mes`/`pular_semana_do_mes`/`aviso` (Task 1). A query `SELECT mt.*, ...` já traz essas colunas automaticamente (usa `mt.*`), não precisa alterar o `SELECT`.
- Produces: nada consumido por outras tasks.

- [ ] **Step 1: Escrever o teste que falha**

Adicionar um novo `describe` ao final de `src/__tests__/services/missas.service.test.ts`:

```ts
import { getMissasComOcorrencias } from "@/services/missas.service";

describe("getMissasComOcorrencias", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("respects semana_do_mes/pular_semana_do_mes and copies aviso into descricao of pendentes", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValueOnce([]); // missasRaw: nenhuma missa concreta no período
    mockSql.mockResolvedValueOnce([
      {
        id: "tA",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 5,
        igreja_id: "ig1",
        igreja_nome: "Igreja X",
        igreja_foto_url: null,
        frei_id: null,
        frei_nome: null,
        semana_do_mes: 1,
        pular_semana_do_mes: null,
        aviso: "Aviso liturgia",
      },
      {
        id: "tB",
        dia_semana: 2,
        horario: "19:30",
        vagas_minimas: 2,
        igreja_id: "ig1",
        igreja_nome: "Igreja X",
        igreja_foto_url: null,
        frei_id: null,
        frei_nome: null,
        semana_do_mes: null,
        pular_semana_do_mes: 1,
        aviso: null,
      },
    ]); // templates
    mockedGetClient.mockReturnValue(mockSql as never);

    const result = await getMissasComOcorrencias("2026-07-01", "2026-07-31");

    const deTA = result.filter((m: any) => m.template_id === "tA");
    const deTB = result.filter((m: any) => m.template_id === "tB");

    expect(deTA).toHaveLength(1);
    expect(deTA[0].data_hora.slice(0, 10)).toBe("2026-07-07");
    expect(deTA[0].vagas_minimas).toBe(5);
    expect(deTA[0].descricao).toBe("Aviso liturgia");

    expect(deTB).toHaveLength(3);
    expect(deTB.map((m: any) => m.data_hora.slice(0, 10)).sort()).toEqual([
      "2026-07-14",
      "2026-07-21",
      "2026-07-28",
    ]);
    expect(deTB.every((m: any) => m.vagas_minimas === 2 && m.descricao === null)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/__tests__/services/missas.service.test.ts -t "respects semana_do_mes/pular_semana_do_mes and copies aviso"`
Expected: FAIL — hoje `deTA` e `deTB` teriam 4 itens cada (uma por terça do mês, sem filtro de semana), e `descricao` seria sempre `null`.

- [ ] **Step 3: Implementar a lógica**

Em `src/services/missas.service.ts`, dentro de `getMissasComOcorrencias`, localizar o loop de `pendentes` (linhas ~428-457):

```ts
  for (const tpl of templates) {
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      if (cursor.getDay() === Number(tpl.dia_semana)) {
```

Substituir por:

```ts
  for (const tpl of templates) {
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      const ocorrencia = ocorrenciaNoMes(cursor);
      const aplicaSemana =
        (tpl.semana_do_mes == null || Number(tpl.semana_do_mes) === ocorrencia) &&
        (tpl.pular_semana_do_mes == null || Number(tpl.pular_semana_do_mes) !== ocorrencia);

      if (cursor.getDay() === Number(tpl.dia_semana) && aplicaSemana) {
```

E, dentro do objeto empurrado em `pendentes.push({...})`, trocar a linha `descricao: null,` por:

```ts
            descricao:      tpl.aviso ?? null,
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx jest src/__tests__/services/missas.service.test.ts`
Expected: PASS — todos os testes do arquivo, incluindo os dois `describe` blocks.

- [ ] **Step 5: Commit**

```bash
git add src/services/missas.service.ts src/__tests__/services/missas.service.test.ts
git commit -m "feat(missas): getMissasComOcorrencias respeita semana_do_mes/pular_semana_do_mes e propaga aviso"
```

---

### Task 4: `criarTemplate` e API aceitam os campos novos (para uso futuro via API)

**Files:**
- Modify: `src/services/missas.service.ts:155-170` (função `criarTemplate`)
- Modify: `src/app/api/missas-template/route.ts:37-44` (handler `POST`)
- Test: `src/__tests__/services/missas.service.test.ts`

**Interfaces:**
- Consumes: colunas da Task 1.
- Produces: `criarTemplate(data: { ..., semanaDoMes?: number; pularSemanaDoMes?: number; aviso?: string })` — assinatura estendida, retrocompatível (todos os campos novos são opcionais).

- [ ] **Step 1: Escrever o teste que falha**

Adicionar ao `src/__tests__/services/missas.service.test.ts`:

```ts
import { criarTemplate } from "@/services/missas.service";

describe("criarTemplate", () => {
  beforeEach(() => {
    mockedGetClient.mockReset();
  });

  it("passes semanaDoMes, pularSemanaDoMes and aviso through to the INSERT", async () => {
    const mockSql = createMockSql();
    mockSql.mockResolvedValue([{ id: "novo-id" }]);
    mockedGetClient.mockReturnValue(mockSql as never);

    await criarTemplate({
      igrejaId: "ig1",
      diaSemana: 2,
      horario: "19:30",
      vagasMinimas: 5,
      semanaDoMes: 1,
      aviso: "Aviso liturgia",
    });

    const insertCall = mockSql.mock.calls.find(([strings]) =>
      Array.isArray(strings) && String(strings[0]).includes("INSERT INTO missas_template")
    );
    expect(insertCall).toBeDefined();
    // call = [strings, id, igrejaId, freiId, diaSemana, horario, vagasMinimas, semanaDoMes, pularSemanaDoMes, aviso]
    expect(insertCall![7]).toBe(1);
    expect(insertCall![8]).toBeNull();
    expect(insertCall![9]).toBe("Aviso liturgia");
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/__tests__/services/missas.service.test.ts -t "passes semanaDoMes"`
Expected: FAIL — `insertCall` é `undefined` ou os índices não correspondem, pois `criarTemplate` ainda não insere essas colunas.

- [ ] **Step 3: Implementar**

Em `src/services/missas.service.ts`, substituir a função `criarTemplate` (linhas 155-170) por:

```ts
export async function criarTemplate(data: {
  igrejaId: string;
  freiId?: string;
  diaSemana: number;
  horario: string;
  vagasMinimas: number;
  semanaDoMes?: number;
  pularSemanaDoMes?: number;
  aviso?: string;
}) {
  const sql = getClient();
  const id = uuidv4();
  const [row] = await sql`
    INSERT INTO missas_template (
      id, igreja_id, frei_id, dia_semana, horario, vagas_minimas,
      semana_do_mes, pular_semana_do_mes, aviso
    )
    VALUES (
      ${id}, ${data.igrejaId}, ${data.freiId ?? null}, ${data.diaSemana}, ${data.horario}, ${data.vagasMinimas},
      ${data.semanaDoMes ?? null}, ${data.pularSemanaDoMes ?? null}, ${data.aviso ?? null}
    )
    RETURNING *
  `;
  return row;
}
```

Em `src/app/api/missas-template/route.ts`, no handler `POST` (linhas 37-44), substituir:

```ts
    const template = await criarTemplate({
      igrejaId: body.igrejaId,
      freiId: body.freiId,
      diaSemana: body.diaSemana,
      horario: body.horario,
      vagasMinimas: body.vagasMinimas ?? 2,
    });
```

por:

```ts
    const template = await criarTemplate({
      igrejaId: body.igrejaId,
      freiId: body.freiId,
      diaSemana: body.diaSemana,
      horario: body.horario,
      vagasMinimas: body.vagasMinimas ?? 2,
      semanaDoMes: body.semanaDoMes,
      pularSemanaDoMes: body.pularSemanaDoMes,
      aviso: body.aviso,
    });
```

- [ ] **Step 4: Rodar os testes e confirmar que passam**

Run: `npx jest src/__tests__/services/missas.service.test.ts`
Expected: PASS — todos os testes do arquivo.

- [ ] **Step 5: Rodar o typecheck do projeto**

Run: `npx tsc --noEmit`
Expected: sem erros novos relacionados a `missas.service.ts` ou `api/missas-template/route.ts`.

- [ ] **Step 6: Commit**

```bash
git add src/services/missas.service.ts src/app/api/missas-template/route.ts src/__tests__/services/missas.service.test.ts
git commit -m "feat(missas-template): aceita semanaDoMes/pularSemanaDoMes/aviso em criarTemplate e na API"
```

---

### Task 5: Seed — 4 funções de liturgia + 2 templates da terça 19h30

**Files:**
- Create: `scripts/2026-07-13-seed-missa-terca-liturgia.mjs`

**Interfaces:**
- Consumes: colunas da Task 1; nenhuma outra task depende deste script.

- [ ] **Step 1: Escrever o script de seed**

```js
// scripts/2026-07-13-seed-missa-terca-liturgia.mjs
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
for (const line of envContent.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [key, ...rest] = line.split('=');
  if (!key) continue;
  let value = rest.join('=').trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  process.env[key.trim()] = value;
}

const sql = neon(process.env.DATABASE_URL);

const IGREJA_ID = 'd43aef8f-ae11-4736-bad4-030516e25a66'; // Paróquia Santo Antônio de Pádua
const AVISO_LITURGIA =
  'Nesta missa, 3 dos 5 acólitos escalados são responsáveis pela liturgia: 1ª leitura, salmo, 2ª leitura e preces.';

// 1. Funções de liturgia
await sql`
  INSERT INTO funcoes (nome, ativo) VALUES
  ('1ª Leitura', true),
  ('Salmo', true),
  ('2ª Leitura', true),
  ('Preces', true)
  ON CONFLICT (nome) DO NOTHING
`;

// 2. Template A: 1ª terça do mês, 5 vagas, aviso de liturgia
await sql`
  INSERT INTO missas_template (igreja_id, dia_semana, horario, vagas_minimas, semana_do_mes, aviso, ativo)
  VALUES (${IGREJA_ID}, 2, '19:30', 5, 1, ${AVISO_LITURGIA}, true)
`;

// 3. Template B: demais terças do mês, 2 vagas
await sql`
  INSERT INTO missas_template (igreja_id, dia_semana, horario, vagas_minimas, pular_semana_do_mes, ativo)
  VALUES (${IGREJA_ID}, 2, '19:30', 2, 1, true)
`;

// Verificação
const funcoes = await sql`
  SELECT nome FROM funcoes
  WHERE nome IN ('1ª Leitura', 'Salmo', '2ª Leitura', 'Preces')
  ORDER BY nome
`;
console.log('Funções de liturgia:', funcoes);

const templates = await sql`
  SELECT id, dia_semana, horario, vagas_minimas, semana_do_mes, pular_semana_do_mes, aviso
  FROM missas_template
  WHERE igreja_id = ${IGREJA_ID} AND dia_semana = 2 AND horario = '19:30'
  ORDER BY semana_do_mes NULLS LAST
`;
console.log('Templates de terça 19h30:', templates);
```

- [ ] **Step 2: Rodar o script uma vez**

Run: `node scripts/2026-07-13-seed-missa-terca-liturgia.mjs`
Expected: imprime as 4 funções de liturgia e os 2 templates (um com `vagas_minimas: 5, semana_do_mes: 1, aviso: "Nesta missa..."`, outro com `vagas_minimas: 2, pular_semana_do_mes: 1, aviso: null`).

- [ ] **Step 3: Confirmar que rodar de novo não duplica**

Run: `node scripts/2026-07-13-seed-missa-terca-liturgia.mjs`
Expected: as 4 funções continuam existindo só uma vez cada (por causa do `ON CONFLICT (nome) DO NOTHING`). **Atenção:** o `INSERT INTO missas_template` não tem `ON CONFLICT` (a tabela não tem constraint única para isso) — rodar o script mais de uma vez duplica os templates. Se isso acontecer, apagar as linhas duplicadas manualmente com uma query `DELETE ... WHERE id = '<id-duplicado>'` antes de seguir. Rode este script **uma única vez**.

- [ ] **Step 4: Commit**

```bash
git add scripts/2026-07-13-seed-missa-terca-liturgia.mjs
git commit -m "feat(db): semeia funções de liturgia e templates de terça 19h30 (Santo Antônio de Pádua)"
```

---

## Verificação final end-to-end

Depois de completar as 5 tasks:

- [ ] Rodar `npx jest src/__tests__/services/missas.service.test.ts` — todos os testes passam.
- [ ] Rodar `node -e "..."` (ou reusar o script da Task 5) confirmando que existem exatamente 2 templates de terça 19h30 para a igreja `d43aef8f-ae11-4736-bad4-030516e25a66`.
- [ ] Chamar `getMissasComOcorrencias` para um mês real (ex.: agosto de 2026, que tem 1ª terça em 04/08) e confirmar que aparece 1 pendente com `vagas_minimas: 5` e `descricao` preenchida em 04/08, e pendentes com `vagas_minimas: 2` e `descricao: null` nas demais terças do mês.

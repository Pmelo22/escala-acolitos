import { getClient } from "@/lib/supabase";
import { fimDoDia } from "@/lib/periodo";
import { v4 as uuidv4 } from "uuid";

/**
 * Cria um Date em meia-noite LOCAL a partir de "YYYY-MM-DD".
 * new Date("YYYY-MM-DD") interpreta como UTC midnight, o que causa
 * offset de +1 dia em fusos negativos (e.g. UTC-3). Usar o construtor
 * com partes numéricas garante meia-noite LOCAL em qualquer fuso.
 */
function parseDateLocal(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Formata Date como "YYYY-MM-DD" usando a data LOCAL (não UTC).
 * cursor.toISOString().split("T")[0] retorna a data UTC, que em
 * UTC-3 pode ser um dia adiantado em relação à data local.
 */
function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Retorna a ocorrência (1-based) do dia da semana de `d` dentro do mês.
 * Ex.: primeira terça do mês → 1, segunda terça → 2, etc.
 */
function ocorrenciaNoMes(d: Date): number {
  return Math.ceil(d.getDate() / 7);
}

/**
 * Formata Date como "YYYY-MM-DDTHH:MM:SS" usando hora LOCAL.
 * Evita que toISOString() (UTC) armazene hora errada em colunas
 * TIMESTAMP WITHOUT TIME ZONE quando o servidor está em UTC-3.
 */
function localDateTimeStr(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${localDateStr(d)}T${hh}:${mm}:00`;
}

/** Normaliza data_hora vinda do banco para "YYYY-MM-DDTHH:MM:SS" (sem Z, sem offset).
 *  O driver retorna como string pura (type parser configurado em supabase.ts);
 *  apenas substituímos espaço por T e truncamos em 19 chars. */
function normalizarDataHora(row: any): any {
  if (!row) return row;
  const dh = row.data_hora;
  if (!dh) return row;
  const s = String(dh).replace(" ", "T").replace(/([+-]\d{2}:?\d{2}|Z)$/, "").slice(0, 19);
  return { ...row, data_hora: s };
}

function normalizarNomeFuncao(nome: string | null | undefined) {
  return (nome ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/°/g, "")
    .trim()
    .toLowerCase();
}

function ordemFuncao(nome: string | null | undefined) {
  const normalizado = normalizarNomeFuncao(nome);
  if (normalizado.includes("cerimoniario 1")) return 1;
  if (normalizado.includes("cerimoniario 2")) return 2;
  return 99;
}

/**
 * Carrega escalas + funções de múltiplas missas de uma só vez (batch).
 * Substitui o padrão N+1 anterior (1 query por missa + 1 por escala).
 * Retorna um Map<missaId, escala[]> com funções já agrupadas e ordenadas.
 */
async function carregarEscalasBatch(
  sql: ReturnType<typeof getClient>,
  missaIds: string[]
): Promise<Map<string, any[]>> {
  if (missaIds.length === 0) return new Map();

  const [escalasRaw, funcoesRaw] = await Promise.all([
    sql`
      SELECT e.id, e.missa_id, e.usuario_id, e.status,
             u.nome AS usuario_nome, u.foto_url
      FROM escalas e
      LEFT JOIN usuarios u ON e.usuario_id = u.id
      WHERE e.missa_id = ANY(${missaIds})
    `,
    sql`
      SELECT ef.escala_id, f.nome
      FROM escala_funcoes ef
      JOIN escalas e ON ef.escala_id = e.id
      LEFT JOIN funcoes f ON ef.funcao_id = f.id
      WHERE e.missa_id = ANY(${missaIds})
      ORDER BY f.nome ASC
    `,
  ]);

  // Agrupa funções por escala_id
  const funcoesPorEscala = new Map<string, string[]>();
  for (const f of funcoesRaw) {
    const list = funcoesPorEscala.get(f.escala_id as string) ?? [];
    if (f.nome) list.push(f.nome as string);
    funcoesPorEscala.set(f.escala_id as string, list);
  }

  // Agrupa escalas por missa_id
  const escalasPorMissa = new Map<string, any[]>();
  for (const e of escalasRaw) {
    const escala = {
      id: e.id,
      missa_id: e.missa_id,
      usuario_id: e.usuario_id,
      status: e.status,
      usuario_nome: e.usuario_nome ?? null,
      foto_url: e.foto_url ?? null,
      funcoes: funcoesPorEscala.get(e.id as string) ?? [],
    };
    const list = escalasPorMissa.get(e.missa_id as string) ?? [];
    list.push(escala);
    escalasPorMissa.set(e.missa_id as string, list);
  }

  // Ordena: Cerimonário 1 → Cerimonário 2 → demais por nome
  for (const escalas of escalasPorMissa.values()) {
    escalas.sort((a: any, b: any) => {
      const oA = ordemFuncao(a.funcoes[0] ?? "");
      const oB = ordemFuncao(b.funcoes[0] ?? "");
      if (oA !== oB) return oA - oB;
      return String(a.usuario_nome ?? "").localeCompare(String(b.usuario_nome ?? ""), "pt-BR");
    });
  }

  return escalasPorMissa;
}

/** Legado — mantido para compatibilidade; prefira carregarEscalasBatch */
async function carregarEscalasDaMissa(sql: ReturnType<typeof getClient>, missaId: string) {
  const map = await carregarEscalasBatch(sql, [missaId]);
  return map.get(missaId) ?? [];
}

export async function getMissasTemplate() {
  const sql = getClient();
  const rows = await sql`
    SELECT mt.*, ig.id AS _igreja_id, ig.nome AS igreja_nome,
           u.id AS _frei_id, u.nome AS frei_nome
    FROM missas_template mt
    LEFT JOIN igrejas ig ON mt.igreja_id = ig.id
    LEFT JOIN usuarios u ON mt.frei_id = u.id
    ORDER BY mt.dia_semana ASC, mt.horario ASC
  `;
  return rows.map((row: any) => ({
    ...row,
    igreja_id: row._igreja_id ?? row.igreja_id,
    frei_id: row._frei_id ?? row.frei_id,
  }));
}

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

export async function atualizarTemplate(id: string, data: Partial<{
  igrejaId: string; freiId: string | null; diaSemana: number;
  horario: string; vagasMinimas: number; ativo: boolean;
}>) {
  const sql = getClient();
  const updates: Record<string, any> = {};
  if (data.igrejaId) updates.igreja_id = data.igrejaId;
  if (data.freiId !== undefined) updates.frei_id = data.freiId;
  if (data.diaSemana !== undefined) updates.dia_semana = data.diaSemana;
  if (data.horario) updates.horario = data.horario;
  if (data.vagasMinimas !== undefined) updates.vagas_minimas = data.vagasMinimas;
  if (data.ativo !== undefined) updates.ativo = data.ativo;

  if (Object.keys(updates).length === 0) return null;

  // Build dynamic SET clause using neon tagged template
  // We use a parameterized approach by building the SET pairs
  const setClauses = Object.keys(updates).map((col) => `${col} = ${updates[col] === null ? 'NULL' : `'${updates[col]}'`}`).join(', ');

  // Use a safe dynamic update approach with explicit columns
  const rows = await sql`
    UPDATE missas_template
    SET
      igreja_id = COALESCE(${updates.igreja_id ?? null}, igreja_id),
      frei_id = CASE WHEN ${updates.hasOwnProperty('frei_id') ? 'true' : 'false'}::boolean THEN ${updates.frei_id ?? null} ELSE frei_id END,
      dia_semana = COALESCE(${updates.dia_semana ?? null}, dia_semana),
      horario = COALESCE(${updates.horario ?? null}, horario),
      vagas_minimas = COALESCE(${updates.vagas_minimas ?? null}, vagas_minimas),
      ativo = COALESCE(${updates.ativo ?? null}, ativo)
    WHERE id = ${id}
    RETURNING *
  `;
  return rows[0] ?? null;
}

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

export async function getMissasDoMes(mes: number, ano: number, igrejaId?: string) {
  const sql = getClient();
  const inicio = new Date(ano, mes - 1, 1).toISOString();
  const fim = new Date(ano, mes, 0, 23, 59, 59).toISOString();

  const missasRaw = igrejaId
    ? await sql`
        SELECT m.*, ig.nome AS igreja_nome, ig.foto_url AS igreja_foto_url, u.nome AS frei_nome
        FROM missas m
        LEFT JOIN igrejas ig ON m.igreja_id = ig.id
        LEFT JOIN usuarios u ON m.frei_id = u.id
        WHERE m.data_hora >= ${inicio} AND m.data_hora <= ${fim}
          AND m.igreja_id = ${igrejaId}
        ORDER BY m.data_hora ASC
      `
    : await sql`
        SELECT m.*, ig.nome AS igreja_nome, ig.foto_url AS igreja_foto_url, u.nome AS frei_nome
        FROM missas m
        LEFT JOIN igrejas ig ON m.igreja_id = ig.id
        LEFT JOIN usuarios u ON m.frei_id = u.id
        WHERE m.data_hora >= ${inicio} AND m.data_hora <= ${fim}
        ORDER BY m.data_hora ASC
      `;

  if (missasRaw.length === 0) return [];

  const missaIds = missasRaw.map((m: any) => m.id as string);

  // 3 queries em paralelo em vez de N×M queries sequenciais
  const [escalasPorMissa, instrucoesRaw] = await Promise.all([
    carregarEscalasBatch(sql, missaIds),
    sql`
      SELECT DISTINCT ON (missa_id) missa_id, conteudo, frei_id
      FROM instrucoes_missa
      WHERE missa_id = ANY(${missaIds})
      ORDER BY missa_id, criado_em DESC
    `,
  ]);

  const instrucoesPorMissa = new Map<string, any>();
  for (const i of instrucoesRaw) {
    instrucoesPorMissa.set(i.missa_id as string, i);
  }

  return missasRaw.map((row: any) => {
    const missa = normalizarDataHora({ ...row });
    missa.escalas = escalasPorMissa.get(row.id) ?? [];
    missa.instrucoes = instrucoesPorMissa.has(row.id)
      ? [instrucoesPorMissa.get(row.id)]
      : [];
    return missa;
  });
}

export async function getMissasPeriodo(dataInicio: string, dataFim: string) {
  const sql = getClient();

  const missasRaw = await sql`
    SELECT m.*, ig.nome AS igreja_nome, ig.foto_url AS igreja_foto_url, u.nome AS frei_nome
    FROM missas m
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios u ON m.frei_id = u.id
    WHERE m.data_hora >= ${dataInicio} AND m.data_hora <= ${fimDoDia(dataFim)}
    ORDER BY m.data_hora ASC
  `;

  if (missasRaw.length === 0) return [];

  const missaIds = missasRaw.map((m: any) => m.id as string);
  const escalasPorMissa = await carregarEscalasBatch(sql, missaIds);

  return missasRaw.map((row: any) => {
    const missa = normalizarDataHora({ ...row });
    missa.escalas = escalasPorMissa.get(row.id) ?? [];
    missa.instrucoes = [];
    return missa;
  });
}

export async function criarMissaAvulsa(data: {
  igrejaId: string;
  freiId?: string;
  dataHora: string;   // ISO local sem timezone, ex: "2026-03-22T17:00:00"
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
      ${data.dataHora},
      ${data.vagasMinimas},
      ${tipo},
      ${data.descricao ?? null}
    )
    RETURNING *
  `;
  return row;
}

export async function editarMissa(id: string, data: {
  dataHora?: string;  // ISO local sem timezone
  freiId?: string | null;
  vagasMinimas?: number;
  descricao?: string | null;
  igrejaId?: string;
}) {
  const sql = getClient();
  const [row] = await sql`
    UPDATE missas SET
      data_hora     = COALESCE(${data.dataHora ?? null}, data_hora),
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

export async function deletarMissa(id: string) {
  const sql = getClient();
  await sql`DELETE FROM escalas WHERE missa_id = ${id}`;
  await sql`DELETE FROM missas WHERE id = ${id}`;
}

export async function getMissasComOcorrencias(dataInicio: string, dataFim: string) {
  const sql = getClient();

  const missasRaw = await sql`
    SELECT m.*,
           ig.nome AS igreja_nome,
           ig.foto_url AS igreja_foto_url,
           u.nome  AS frei_nome
    FROM missas m
    LEFT JOIN igrejas ig ON m.igreja_id = ig.id
    LEFT JOIN usuarios u ON m.frei_id   = u.id
    WHERE m.data_hora >= ${dataInicio} AND m.data_hora <= ${fimDoDia(dataFim)}
    ORDER BY m.data_hora ASC
  `;

  const missaIds = missasRaw.map((r: any) => r.id as string);
  const escalasPorMissa = await carregarEscalasBatch(sql, missaIds);

  const missas: any[] = missasRaw.map((row: any) =>
    normalizarDataHora({
      ...row,
      escalas: escalasPorMissa.get(row.id) ?? [],
      is_template: false,
    })
  );

  const templates = await sql`
    SELECT mt.*, ig.nome AS igreja_nome, ig.foto_url AS igreja_foto_url, u.nome AS frei_nome
    FROM missas_template mt
    LEFT JOIN igrejas ig ON mt.igreja_id = ig.id
    LEFT JOIN usuarios u  ON mt.frei_id  = u.id
    WHERE mt.ativo = true
  `;

  const coberturas = new Set<string>();
  for (const m of missas) {
    if (m.template_id) coberturas.add(`${m.template_id}_${String(m.data_hora).slice(0, 10)}`);
  }

  // Usar parseDateLocal evita que "YYYY-MM-DD" seja interpretado como UTC midnight,
  // o que causaria offset de +1 dia em cursor.getDay() em fusos negativos (UTC-3).
  const inicio = parseDateLocal(dataInicio);
  const fim    = parseDateLocal(dataFim);
  const pendentes: any[] = [];

  for (const tpl of templates) {
    const cursor = new Date(inicio);
    while (cursor <= fim) {
      const ocorrencia = ocorrenciaNoMes(cursor);
      const aplicaSemana =
        (tpl.semana_do_mes == null || Number(tpl.semana_do_mes) === ocorrencia) &&
        (tpl.pular_semana_do_mes == null || Number(tpl.pular_semana_do_mes) !== ocorrencia);

      if (cursor.getDay() === Number(tpl.dia_semana) && aplicaSemana) {
        // Usar data LOCAL, não UTC, para que o dateStr seja consistente com getDay()
        const dateStr = localDateStr(cursor);
        const key = `${tpl.id}_${dateStr}`;
        if (!coberturas.has(key)) {
          const [hora, min] = String(tpl.horario).split(":");
          pendentes.push({
            id:             `tpl_${tpl.id}_${dateStr}`,
            template_id:    tpl.id,
            data_hora:      `${dateStr}T${hora.padStart(2,"0")}:${min.padStart(2,"0")}:00`,
            tipo:           "REGULAR",
            descricao:      tpl.aviso ?? null,
            vagas_minimas:  tpl.vagas_minimas,
            igreja_id:      tpl.igreja_id,
            igreja_nome:    tpl.igreja_nome,
            igreja_foto_url: tpl.igreja_foto_url ?? null,
            frei_id:        tpl.frei_id,
            frei_nome:      tpl.frei_nome,
            escala_incompleta: false,
            escalas:        [],
            is_template:    true,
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

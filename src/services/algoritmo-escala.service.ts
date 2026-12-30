import { getClient } from "@/lib/supabase";
import { v4 as uuidv4 } from "uuid";

type UsuarioComDados = {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  restricoes: Array<{ tipo_restricao: string; valor: string; turno?: string | null }>;
  disponibilidades: Array<{ tipo: string; valor: string }>;
  preferencias: Array<{ igreja_id: string; nivel_preferencia: number }>;
  _count?: { escalas: number };
};

type Turno = "MANHA" | "TARDE" | "NOITE";

function getTurno(hora: number): Turno {
  if (hora < 12) return "MANHA";
  if (hora < 18) return "TARDE";
  return "NOITE";
}

/** Shuffle an array in-place using Fisher-Yates */
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Remove users blocked by restrictions or availability windows */
export function filtraElegiveis(
  usuarios: UsuarioComDados[],
  dataHora: Date
): UsuarioComDados[] {
  const diaSemana = dataHora.getDay();
  // Usa componentes locais para evitar discrepância UTC vs. horário local
  const dataStr = `${dataHora.getFullYear()}-${String(dataHora.getMonth() + 1).padStart(2, "0")}-${String(dataHora.getDate()).padStart(2, "0")}`;
  const turnoMissa = getTurno(dataHora.getHours());

  return usuarios.filter((u) => {
    const temRestricao = u.restricoes.some((r) => {
      // Check if day matches
      let diaMatch = false;
      if (r.tipo_restricao === "DIA_SEMANA") diaMatch = Number(r.valor) === diaSemana;
      else if (r.tipo_restricao === "DATA_ESPECIFICA") diaMatch = r.valor === dataStr;
      if (!diaMatch) return false;
      // null turno = full-day restriction; specific turno = only that shift
      return !r.turno || r.turno === turnoMissa;
    });
    if (temRestricao) return false;

    if (u.disponibilidades.length === 0) return true;
    return u.disponibilidades.some((d) => {
      if (d.tipo === "DIA_SEMANA") return Number(d.valor) === diaSemana;
      if (d.tipo === "DATA_ESPECIFICA") return d.valor === dataStr;
      return false;
    });
  });
}

/** Sort ascending by number of escalas; shuffle within equal-load groups for randomness */
export function ordenaPorCarga(usuarios: UsuarioComDados[]): UsuarioComDados[] {
  const sorted = [...usuarios].sort(
    (a, b) => (a._count?.escalas ?? 0) - (b._count?.escalas ?? 0)
  );

  const result: UsuarioComDados[] = [];
  let i = 0;
  while (i < sorted.length) {
    const carga = sorted[i]._count?.escalas ?? 0;
    let j = i;
    while (j < sorted.length && (sorted[j]._count?.escalas ?? 0) === carga) j++;
    result.push(...shuffle(sorted.slice(i, j)));
    i = j;
  }
  return result;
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
    (u) => !u.preferencias.some((p) => p.igreja_id === igrejaId && p.nivel_preferencia > 0)
  );
  return [...comPreferencia, ...semPreferencia].slice(0, n);
}

/** Main entry point: generate escalas for all masses in a given date range */
export async function gerarEscalasPeriodo(
  dataInicio: string,
  dataFim: string
) {
  const sql = getClient();

  const LIMITE_POR_PERIODO = 2;

  // Busca IDs das funções por nome (resiliente a diferentes ambientes/seeds)
  const funcoes = await sql`SELECT id, nome FROM funcoes`;
  const cerimonario1Id = (funcoes.find((f: any) =>
    f.nome?.toLowerCase().includes("cerimoniário 1") || f.nome?.toLowerCase().includes("cerimonario 1")
  ) as any)?.id ?? null;
  const cerimonario2Id = (funcoes.find((f: any) =>
    f.nome?.toLowerCase().includes("cerimoniário 2") || f.nome?.toLowerCase().includes("cerimonario 2")
  ) as any)?.id ?? null;

  const missas = await sql`
    SELECT id, data_hora, vagas_minimas, igreja_id
    FROM missas
    WHERE data_hora >= ${dataInicio} AND data_hora <= ${dataFim}
    ORDER BY data_hora ASC
  `;

  const usuariosRaw = await sql`
    SELECT id, nome, email, telefone
    FROM usuarios
    WHERE ativo = true
      AND perfil IN ('ACOLITO', 'ADMIN', 'COORDENADOR')
      AND excluir_geracao_auto = FALSE
  `;

  const usuarios: UsuarioComDados[] = [];
  for (const usuarioRow of usuariosRaw) {

    const [restricoes, disponibilidades, preferencias, countRows] = await Promise.all([
      sql`SELECT tipo_restricao, valor, turno FROM restricoes_agenda WHERE usuario_id = ${usuarioRow.id}`,
      sql`SELECT tipo, valor FROM disponibilidades_agenda WHERE usuario_id = ${usuarioRow.id}`,
      sql`SELECT igreja_id, nivel_preferencia FROM preferencias_usuario WHERE usuario_id = ${usuarioRow.id}`,
      sql`
        SELECT COUNT(*) AS cnt
        FROM escalas e
        JOIN missas m ON e.missa_id = m.id
        WHERE e.usuario_id = ${usuarioRow.id}
          AND e.status IN ('CONFIRMADO', 'PRESENTE')
          AND m.data_hora >= ${dataInicio}
          AND m.data_hora <= ${dataFim}
      `,
    ]);

    usuarios.push({
      id: usuarioRow.id as string,
      nome: usuarioRow.nome as string,
      email: usuarioRow.email as string,
      telefone: (usuarioRow.telefone as string | null) ?? null,
      restricoes: restricoes as Array<{ tipo_restricao: string; valor: string; turno?: string | null }>,
      disponibilidades: disponibilidades as Array<{ tipo: string; valor: string }>,
      preferencias: preferencias as Array<{ igreja_id: string; nivel_preferencia: number }>,
      _count: { escalas: Number((countRows[0] as any)?.cnt ?? 0) },
    });
  }

  // IDs das funções resolvidos dinamicamente acima

  const escalasParaCriar: Array<{ missa_id: string; usuario_id: string; posicao: number }> = [];
  const missasIncompletas: string[] = [];

  for (const missa of missas) {
    const escalasExist = await sql`
      SELECT usuario_id FROM escalas WHERE missa_id = ${missa.id}
    `;
    const vagasExistentes = escalasExist.length;
    const vagasFaltantes = (missa.vagas_minimas as number) - vagasExistentes;
    if (vagasFaltantes <= 0) continue;

    const jaEscalados = new Set(escalasExist.map((e: any) => e.usuario_id));

    const disponiveis = usuarios.filter((u) => !jaEscalados.has(u.id));
    const elegiveis = filtraElegiveis(disponiveis, new Date(missa.data_hora as string));
    const ordenados = ordenaPorCarga(elegiveis);
    const abaixoMeta = ordenados.filter((u) => (u._count?.escalas ?? 0) < LIMITE_POR_PERIODO);
    const acimaMeta = ordenados.filter((u) => (u._count?.escalas ?? 0) >= LIMITE_POR_PERIODO);

    const selecionadosMeta = selecionaComPreferencia(
      abaixoMeta,
      (missa.igreja_id as string) ?? "",
      vagasFaltantes
    );
    const restantes = vagasFaltantes - selecionadosMeta.length;
    const selecionadosExtras =
      restantes > 0
        ? selecionaComPreferencia(acimaMeta, (missa.igreja_id as string) ?? "", restantes)
        : [];
    const selecionados = [...selecionadosMeta, ...selecionadosExtras];

    if (selecionados.length < vagasFaltantes) {
      missasIncompletas.push(missa.id as string);
    }

    for (let i = 0; i < selecionados.length; i++) {
      const usuario = selecionados[i];
      const posicao = vagasExistentes + i + 1;
      escalasParaCriar.push({ missa_id: missa.id as string, usuario_id: usuario.id, posicao });
      if (usuario._count) usuario._count.escalas++;
    }
  }

  let criadas = 0;
  const escalasCriadas: Array<{ missa_id: string; usuario_id: string }> = [];

  if (escalasParaCriar.length > 0) {
    for (const data of escalasParaCriar) {
      try {
        const id = uuidv4();
        await sql`
          INSERT INTO escalas (id, missa_id, usuario_id, status, gerado_automaticamente)
          VALUES (${id}, ${data.missa_id}, ${data.usuario_id}, 'CONFIRMADO', TRUE)
        `;
        if (data.posicao === 1 && cerimonario1Id) {
          await sql`INSERT INTO escala_funcoes (escala_id, funcao_id) VALUES (${id}, ${cerimonario1Id}) ON CONFLICT DO NOTHING`;
        } else if (data.posicao === 2 && cerimonario2Id) {
          await sql`INSERT INTO escala_funcoes (escala_id, funcao_id) VALUES (${id}, ${cerimonario2Id}) ON CONFLICT DO NOTHING`;
        }
        criadas++;
        escalasCriadas.push({ missa_id: data.missa_id, usuario_id: data.usuario_id });
      } catch (error) {
        console.error("Error creating escala:", error);
      }
    }

    // Notifica apenas escalas que foram efetivamente criadas
    const { notificarAcolitoEscalado } = await import("@/lib/notificacoes");
    const notifPromises = escalasCriadas.map(async ({ missa_id, usuario_id }) => {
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

/** @deprecated Use gerarEscalasPeriodo */
export async function gerarEscalasMes(mes: number, ano: number) {
  const dataInicio = new Date(ano, mes - 1, 1).toISOString();
  const dataFim = new Date(ano, mes, 0, 23, 59, 59).toISOString();
  return gerarEscalasPeriodo(dataInicio, dataFim);
}


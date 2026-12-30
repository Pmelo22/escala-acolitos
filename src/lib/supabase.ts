import postgres from "postgres";

// Uma conexão por processo (o servidor do PC-mesa é um processo só, de longa duração).
// Datas TIMESTAMP/TIMESTAMPTZ voltam como texto cru, como o código sempre esperou;
// undefined vira NULL.
let raw: postgres.Sql | undefined;

function conexao() {
  raw ??= postgres(process.env.DATABASE_URL!, {
    max: 10,
    transform: { undefined: null },
    types: {
      timestampCru: {
        to: 1184,
        from: [1114, 1184],
        serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : x),
        parse: (x: string) => x,
      },
    },
  });
  return raw;
}

type Linhas = Record<string, any>[];

export interface Sql {
  (strings: TemplateStringsArray, ...values: unknown[]): Promise<Linhas>;
  /** Consulta montada em tempo de execução, com parâmetros $1, $2... */
  query(text: string, params?: unknown[]): Promise<Linhas>;
}

export function getClient(): Sql {
  const db = conexao();
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) =>
    db(strings, ...(values as never[]))) as unknown as Sql;
  sql.query = (text, params = []) => db.unsafe(text, params as never[]) as unknown as Promise<Linhas>;
  return sql;
}

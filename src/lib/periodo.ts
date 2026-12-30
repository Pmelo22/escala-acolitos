/**
 * Normaliza o fim de um período para incluir o dia inteiro.
 * No SQL, `data_hora <= '2026-12-31'` equivale a `<= '2026-12-31 00:00:00'`
 * e deixa de fora todas as missas do último dia.
 */
export function fimDoDia(data: string): string {
  return data.includes("T") ? data : `${data}T23:59:59`;
}

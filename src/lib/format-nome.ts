/**
 * Formata o nome de um acólito para exibição em listas/rosters:
 * primeiro nome + último sobrenome, ambos completos (descarta nomes do meio).
 *
 * "João Guilherme Ferreira" → "João Ferreira"
 * "Maria"                   → "Maria"   (nome único, sem sobrenome)
 */
export function formatarNomeAcolito(nome: string): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

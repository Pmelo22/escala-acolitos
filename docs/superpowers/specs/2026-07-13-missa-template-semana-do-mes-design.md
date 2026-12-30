# Missa template com regra de "semana do mês" e aviso

## Contexto

Precisamos cadastrar uma missa recorrente de terça-feira, 19h30, na Igreja/Paróquia
Santo Antônio de Pádua, com uma particularidade: na **1ª terça do mês** são
necessários 5 acólitos (2 para servir + 3 para a liturgia: 1ª leitura, salmo,
2ª leitura e preces), enquanto nas **demais terças** bastam 2 acólitos.

Hoje `missas_template` gera uma missa em **toda** ocorrência do `dia_semana`
configurado, com um `vagas_minimas` fixo — não há como um template variar sua
exigência conforme a semana do mês, nem como comunicar um aviso específico
daquela ocorrência aos acólitos.

## Modelo de dados

Adicionar 3 colunas nullable a `missas_template` (migração aditiva, não quebra
templates existentes, que continuam com essas colunas `NULL` = comportamento
atual):

- `semana_do_mes INTEGER NULL` — se preenchido (1 a 5), o template só gera
  missa na Nª ocorrência daquele dia da semana no mês.
- `pular_semana_do_mes INTEGER NULL` — se preenchido, o template gera em
  **todas** as ocorrências, exceto a Nª.
- `aviso TEXT NULL` — texto opcional. Ao gerar uma missa a partir desse
  template, esse texto é copiado para `missas.descricao` (campo que já é
  exibido em itálico no card do acólito em `celebracoes/page.tsx`, e também
  aparece no modal de detalhe do admin). Não requer novo componente de UI.

Um template nunca deve ter `semana_do_mes` e `pular_semana_do_mes`
preenchidos simultaneamente (são mutuamente exclusivos).

### Dados a inserir

Duas linhas em `missas_template`, igreja = Paróquia Santo Antônio de Pádua
(`d43aef8f-ae11-4736-bad4-030516e25a66`), `dia_semana = 2` (terça, convenção
`Date.getDay()`), `horario = '19:30'`:

| # | semana_do_mes | pular_semana_do_mes | vagas_minimas | aviso |
|---|---|---|---|---|
| A | 1 | NULL | 5 | "Nesta missa, 3 dos 5 acólitos escalados são responsáveis pela liturgia: 1ª leitura, salmo, 2ª leitura e preces." |
| B | NULL | 1 | 2 | NULL |

Quatro novas linhas em `funcoes` (mesmo padrão dos registros existentes, id
gerado, `ativo = true`): **1ª Leitura**, **Salmo**, **2ª Leitura**, **Preces**.
Isso permite ao admin, ao montar a escala dos 5 acólitos da 1ª terça,
atribuir essas funções via `escala_funcoes` (tabela já suporta múltiplas
funções por acólito escalado, então um dos 3 de liturgia pode acumular 2
papéis, ex.: 2ª leitura + preces).

## Lógica de geração

Dois pontos do código iteram dia a dia por um período e comparam
`cursor.getDay() === template.dia_semana`:

- `gerarMissasDoMes` (`src/services/missas.service.ts:207`)
- `getMissasComOcorrencias` — loop de "pendentes" (`src/services/missas.service.ts:428`)

Adicionar um helper `ocorrenciaNoMes(cursor: Date): number` que retorna a
ocorrência (1-based) daquele dia da semana dentro do mês:
`Math.ceil(cursor.getDate() / 7)`.

Em ambos os loops, ao decidir se um template se aplica à data do `cursor`,
além do match de `dia_semana`, aplicar:

```
const ocorrencia = ocorrenciaNoMes(cursor);
const aplica =
  (template.semana_do_mes == null || template.semana_do_mes === ocorrencia) &&
  (template.pular_semana_do_mes == null || template.pular_semana_do_mes !== ocorrencia);
```

Ao inserir a missa gerada (`gerarMissasDoMes`) ou montar o item "pendente"
(`getMissasComOcorrencias`), se `template.aviso` estiver preenchido e a missa
ainda não tiver `descricao` própria, usar `template.aviso` como `descricao`.

## Camada de serviço/API

`criarTemplate` (`missas.service.ts:155`) e o `POST /api/missas-template`
passam a aceitar `semanaDoMes?`, `pularSemanaDoMes?` e `aviso?` opcionais,
repassados 1:1 para as novas colunas. Não há tela de admin para criar
templates hoje (só a API), então os dois registros da terça-feira serão
inseridos via script único de migração de dados — não é necessário construir
UI nova para isso.

## Fora de escopo

- Não há UI nova para exibir/editar `semana_do_mes`/`pular_semana_do_mes`/
  `aviso` em formulário de admin (a feature nasce via dado direto no banco;
  a lógica de geração e o schema é que precisam suportar).
- Não há validação/enforcement de que os 3 acólitos de liturgia
  efetivamente recebam as 4 funções — isso continua manual, via a tela de
  montagem de escala já existente (`escala_funcoes`).

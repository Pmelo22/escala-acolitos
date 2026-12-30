# Design Spec: Sistema de Escala de Acólitos

**Data:** 2026-03-16
**Status:** Aprovado

---

## Visão Geral

Sistema web para gerenciamento de escala de acólitos de uma paróquia. Acólitos são "coroinhas" que servem nas missas ao lado dos Freis. Coordenadores organizam as escalas, atribuem funções e gerenciam substituições. O sistema é acessado via web, instalável como PWA no celular.

**Escala típica:** ~38 acólitos, 7 igrejas, 3 Freis, ~35-45 missas/mês com acólitos (sábados, domingos e datas especiais).

---

## Seção 1: Arquitetura

### Stack
- **Frontend + Backend:** Next.js 15 (App Router)
- **Banco de dados:** PostgreSQL via Prisma ORM
- **Autenticação:** NextAuth.js v5 (e-mail + senha)
- **Estilo:** Tailwind CSS
- **Notificações:** Resend (e-mail) + Z-API (WhatsApp)
- **Deploy:** Vercel + Supabase/Neon (PostgreSQL gerenciado)
- **PWA:** `next-pwa` para manifesto e service worker

### Estrutura de Pastas
```
src/
  app/
    (auth)/
      login/
      cadastro/
    (acolito)/
      dashboard/
      escalas/
      disponibilidade/
      vagas/          ← pool aberto + trocas diretas recebidas
      perfil/
    (coordenador)/
      escalas/
      missas/
      acolitos/
      igrejas/
      substituicoes/
      funcoes/
    (frei)/
      agenda/
    (admin)/
  api/
    auth/
    escalas/
    missas/
    missas-template/
    usuarios/
    igrejas/
    substituicoes/
    disponibilidade/
    notificacoes/
    funcoes/
  services/       ← lógica de negócio isolada
  lib/
    db.ts         ← Prisma client
    auth.ts       ← NextAuth config
    notificacoes.ts ← Resend + Z-API
  components/     ← componentes compartilhados
```

### Proteção de Rotas
- Middleware do Next.js protege todas as rotas autenticadas
- Redireciona para `/login` se não autenticado
- Após login, redireciona por perfil:
  - `ACOLITO` → `/dashboard`
  - `COORDENADOR` → `/coordenador/escalas`
  - `FREI` → `/frei/agenda`
  - `ADMIN` → `/admin`

---

## Seção 2: Modelo de Dados

### Alterações em Modelos Existentes

**Usuario** — adicionar:
```prisma
email       String   @unique @db.VarChar(150)
senha_hash  String?  @db.VarChar(255)
foto_url    String?  @db.VarChar(500)

disponibilidades DisponibilidadeAgenda[]
instrucoes       InstrucaoMissa[]
```

> Usuários são apenas desativados (`ativo = false`), nunca deletados, para preservar histórico de escalas e substituições.

**Missa** — adicionar:
```prisma
tipo        TipoMissa @default(REGULAR)
descricao   String?   @db.VarChar(255)   // para eventos especiais
template_id String?   @db.Uuid           // referência ao template gerador
frei_id     String?   @db.Uuid           // Frei que presidirá a missa

template    MissaTemplate? @relation(...)
instrucoes  InstrucaoMissa[]
frei        Usuario?  @relation("missas_frei", fields: [frei_id], references: [id])
```

```prisma
enum TipoMissa {
  REGULAR
  ESPECIAL
}
```

**Substituicao** — adicionar:
```prisma
resolvido_em DateTime?   // timestamp de quando foi aprovada, recusada ou concluída
```

**StatusSubstituicao** — atualizar enum:
```prisma
enum StatusSubstituicao {
  ABERTA_NO_POOL           // pool público, >24h — qualquer acólito pode aceitar
  POOL_PENDENTE_APROVACAO  // pool público, <24h — alguém aceitou, aguarda coordenador
  TROCA_DIRETA_PENDENTE    // troca direta — aguarda o colega aceitar (qualquer hora)
  TROCA_DIRETA_APROVACAO   // troca direta aceita, <24h — aguarda coordenador
  CONCLUIDA
  CANCELADA
}
```

> Regra de transição:
> - Pool + aceite > 24h → `CONCLUIDA` automaticamente
> - Pool + aceite < 24h → `POOL_PENDENTE_APROVACAO` → coordenador aprova → `CONCLUIDA`
> - Troca direta → `TROCA_DIRETA_PENDENTE` → colega aceita:
>   - Se > 24h → `CONCLUIDA` automaticamente
>   - Se < 24h → `TROCA_DIRETA_APROVACAO` → coordenador aprova → `CONCLUIDA`

### Novos Modelos

**MissaTemplate** — missas recorrentes semanais:
```prisma
model MissaTemplate {
  id            String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  igreja_id     String   @db.Uuid
  frei_id       String?  @db.Uuid  // Frei padrão para esse template (opcional)
  dia_semana    Int      // 0=Domingo, 6=Sábado
  horario       String   @db.VarChar(5)  // formato "HH:MM", ex: "08:00"
  vagas_minimas Int      @default(2)
  ativo         Boolean  @default(true)
  criado_em     DateTime @default(now())

  igreja  Igreja   @relation(...)
  frei    Usuario? @relation(...)
  missas  Missa[]

  @@map("missas_template")
}
```

**Funcao** — funções configuráveis pelo coordenador:
```prisma
model Funcao {
  id    String  @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  nome  String  @db.VarChar(50)   // "Cerimoniário 1°", "Librífero", etc.
  ativo Boolean @default(true)

  escala_funcoes EscalaFuncao[]

  @@map("funcoes")
}
```

Funções iniciais (seed): Cerimoniário 1°, Cerimoniário 2°, Librífero, Sineta, Credencia, Naveta, Turíbulo, Aspersão.

**EscalaFuncao** — função do acólito por missa (N:N):
```prisma
model EscalaFuncao {
  escala_id String @db.Uuid
  funcao_id String @db.Uuid

  escala Escala @relation(...)
  funcao Funcao @relation(...)

  @@id([escala_id, funcao_id])
  @@map("escala_funcoes")
}
```

**DisponibilidadeAgenda** — dias em que o acólito PODE servir:
```prisma
model DisponibilidadeAgenda {
  id         String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  usuario_id String        @db.Uuid
  tipo       TipoRestricao // DIA_SEMANA | DATA_ESPECIFICA
  valor      String        @db.VarChar(20)
  criado_em  DateTime      @default(now())

  usuario Usuario @relation(...)

  @@map("disponibilidades_agenda")
}
```

> Encoding do campo `valor`:
> - `DIA_SEMANA`: string numérica "0"–"6" (0=Domingo, 6=Sábado)
> - `DATA_ESPECIFICA`: string no formato `"YYYY-MM-DD"`, ex: `"2026-06-13"`
>
> Mesma convenção se aplica a `RestricaoAgenda.valor`.
>
> Se o acólito tem entradas aqui → algoritmo só o escala nesses dias.
> Se não tem entradas → disponível qualquer dia (limitado pelas `RestricaoAgenda`).

**InstrucaoMissa** — recados do Frei para os acólitos:
```prisma
model InstrucaoMissa {
  id        String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  missa_id  String   @db.Uuid
  frei_id   String   @db.Uuid
  conteudo  String   @db.Text
  criado_em DateTime @default(now())

  missa Missa   @relation(...)
  frei  Usuario @relation(...)

  @@map("instrucoes_missa")
}
```

**ConviteUsuario** — token de convite para criação de senha:
```prisma
model ConviteUsuario {
  id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  usuario_id String   @db.Uuid
  token      String   @unique @db.VarChar(255)
  expira_em  DateTime  // now() + 48h
  usado      Boolean  @default(false)
  criado_em  DateTime @default(now())

  usuario Usuario @relation(...)

  @@map("convites_usuario")
}
```

---

## Seção 3: Módulos por Perfil

### Acólito
- **Dashboard:** próxima escala, estatísticas do mês (total, confirmadas, substituições), ações rápidas
- **Minhas Escalas:** lista de escalas com data, hora, igreja, funções atribuídas, botão "Não poderei ir"; instruções do Frei visíveis por missa
- **Disponibilidade:** configurar restrições (não pode) e disponibilidades (só pode) por dia da semana ou data específica; preferência de igreja (nível 1-3)
- **Vagas:** duas abas — "Pool Aberto" (qualquer vaga disponível) e "Trocas Diretas" (pedidos recebidos de colegas); botão "Aceitar" em ambos
- **Perfil:** atualizar nome, e-mail, telefone (WhatsApp), senha

### Coordenador
- **Gestão de Escalas:** visualização mensal, gerar escala automática, ajuste manual (atribuir/remover acólitos por missa), atribuir funções por acólito, marcar acólito como `FALTOU` após a missa
- **Missas:** gerenciar templates recorrentes (com Frei padrão); criar/editar missas avulsas e eventos especiais; gerar missas do mês a partir dos templates
- **Acólitos:** cadastrar (dispara convite por e-mail), editar, desativar, ver histórico de participação por mês
- **Igrejas:** cadastrar e gerenciar igrejas
- **Substituições:** painel de substituições pendentes de aprovação (`POOL_PENDENTE_APROVACAO` e `TROCA_DIRETA_APROVACAO`); aprovar ou recusar com um clique
- **Funções:** gerenciar lista de funções disponíveis (ativar/desativar/criar)

### Frei
- **Agenda:** ver apenas missas onde `missa.frei_id = frei.id`, com acólitos escalados (nome + funções). Dados de contato dos acólitos não são exibidos ao Frei.
- **Instruções:** escrever/editar recados por missa (visíveis apenas aos acólitos daquela escala)

### Admin
- Tudo acima + gestão de usuários/perfis e configurações globais do sistema

---

## Seção 4: Autenticação

**Fluxo de cadastro:**
1. Coordenador/Admin cadastra acólito (nome, e-mail, perfil)
2. Sistema cria `ConviteUsuario` com token único e expiração de 48h; envia e-mail com link `https://sistema.com/cadastro?token=<token>`
3. Acólito acessa o link, define sua senha, token é marcado como `usado = true`
4. Links expirados ou já utilizados redirecionam para página de erro com opção de solicitar novo convite

**Fluxo de login:**
- E-mail + senha com hash bcrypt
- Sessão JWT gerenciada pelo NextAuth.js v5
- Token armazena: `id`, `nome`, `perfil`
- Rate limit de 5 tentativas de login por IP em 15 minutos (NextAuth built-in ou middleware customizado)

**Autorização nas APIs:**
- Cada route handler verifica o perfil da sessão
- Apenas `COORDENADOR` e `ADMIN` podem criar/editar missas, escalas e usuários
- `FREI` tem acesso somente leitura das próprias missas + criação/edição de instruções das próprias missas
- `ACOLITO` acessa apenas seus próprios dados; não vê dados pessoais de outros acólitos

---

## Seção 5: Algoritmo de Geração de Escalas

Executado quando o coordenador clica em "Gerar Escala" para um mês:

1. **Busca** todas as missas do mês onde `count(escalas) < vagas_minimas` (idempotente: não toca slots já preenchidos)
2. **Para cada missa, para cada vaga faltante:**
   a. Filtra acólitos ativos que ainda não estão nessa missa
   b. Remove acólitos com **restrição** (`RestricaoAgenda`) para aquela data ou dia da semana
   c. Remove acólitos que possuem **disponibilidade configurada** (`DisponibilidadeAgenda`) e o dia/data não bate
   d. Ordena restantes por **menor número de escalas no mês** (equilíbrio de carga)
   e. Dá **preferência** a acólitos com `PreferenciaUsuario` de maior nível para a igreja da missa (desempate)
   f. Seleciona o primeiro da lista e cria a escala
3. **Missas incompletas:** se `count(elegíveis) < vagas_faltantes`, preenche parcialmente e marca a missa com flag `escala_incompleta = true`; o coordenador vê um alerta e deve completar manualmente
4. **Salva** escalas com status `CONFIRMADO`
5. **Notifica** cada acólito recém-escalado via e-mail e/ou WhatsApp

> Re-execução do algoritmo no mesmo mês é segura: apenas preenche vagas ainda não atribuídas, sem sobrescrever ajustes manuais.

---

## Seção 6: Substituições

### Fluxo — Pool Público

1. Acólito clica em "Não poderei ir" → cria `Substituicao` com status `ABERTA_NO_POOL`
2. Sistema notifica acólitos disponíveis no dia via WhatsApp
3. Outro acólito vê em "Vagas → Pool Aberto" e clica "Aceitar"
4. Sistema verifica tempo restante:
   - **> 24h:** substitui automaticamente → status `CONCLUIDA`; notifica ambos por e-mail; atualiza `Escala.status = SUBSTITUIDO`
   - **< 24h:** status → `POOL_PENDENTE_APROVACAO`; notifica coordenadores via WhatsApp; coordenador aprova ou recusa no painel

### Fluxo — Troca Direta

1. Acólito A clica em "Não poderei ir" → escolhe colega B → cria `Substituicao` com `usuario_substituto_id = B` e status `TROCA_DIRETA_PENDENTE`
2. Acólito B vê o pedido em "Vagas → Trocas Diretas" e clica "Aceitar" ou "Recusar"
3. Se B recusar → status `CANCELADA`
4. Se B aceitar → mesma regra das 24h:
   - **> 24h:** status `CONCLUIDA` automaticamente
   - **< 24h:** status → `TROCA_DIRETA_APROVACAO` → coordenador aprova ou recusa
5. **Timeout:** pedidos de troca direta sem resposta após 12h são automaticamente cancelados (`CANCELADA`); notifica A para tentar novamente via pool

### Regras Gerais
- Um acólito desativado não pode ser substituto; registros existentes com `usuario_substituto_id` nulo e status `CONCLUIDA` exibem "Acólito desativado"
- Campo `resolvido_em` é preenchido ao atingir `CONCLUIDA` ou `CANCELADA`

---

## Seção 7: Notificações

| Evento | Canal | Destinatário |
|---|---|---|
| Acólito escalado no mês | E-mail + WhatsApp | Acólito |
| Vaga aberta no pool | WhatsApp | Acólitos disponíveis no dia |
| Troca direta recebida | WhatsApp | Acólito B (destinatário) |
| Substituição concluída automaticamente (>24h) | E-mail | Solicitante + substituto |
| Substituição pendente de aprovação (<24h) | WhatsApp | Coordenadores |
| Substituição aprovada/recusada pelo coordenador | E-mail | Acólito solicitante |
| Troca direta não respondida em 12h (cancelada) | WhatsApp | Acólito solicitante |
| Convite de cadastro | E-mail | Novo usuário |

**Providers:**
- **E-mail:** Resend (plano gratuito: 3.000 e-mails/mês — suficiente)
- **WhatsApp:** Z-API (solução brasileira, custo-benefício para este volume)

---

## Seção 8: Status `FALTOU`

O status `FALTOU` na `Escala` é definido manualmente pelo coordenador após a missa, via painel de gestão de escalas (detalhe de uma missa passada). Não há definição automática. Fica visível no histórico de participação do acólito.

---

## PWA

Configurar `next-pwa` com:
- `manifest.json`: nome, ícone, cor, orientação portrait
- Service worker para cache offline das páginas principais
- Meta tag `theme-color` para barra de status nativa no mobile

Instrução para usuários: "Abra o site no Chrome/Safari → Menu → Adicionar à tela inicial"

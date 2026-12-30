-- ============================================================
-- Esquema inicial do banco (março de 2026).
-- ATENÇÃO: desatualizado. Colunas e tabelas criadas depois (turno, excluir_geracao_auto,
-- gerado_automaticamente, semana_do_mes, contestacoes_falta...) não estão aqui.
-- ============================================================

-- Tipos ENUM
DO $$ BEGIN
  CREATE TYPE perfil AS ENUM ('ACOLITO','COORDENADOR','COORDENADOR_VISITANTE','FREI','ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE tipo_missa AS ENUM ('REGULAR','ESPECIAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE status_escala AS ENUM ('CONFIRMADO','PEDINDO_SUBSTITUICAO','SUBSTITUIDO','FALTOU');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE status_substituicao AS ENUM ('ABERTA_NO_POOL','POOL_PENDENTE_APROVACAO','TROCA_DIRETA_PENDENTE','TROCA_DIRETA_APROVACAO','CONCLUIDA','CANCELADA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE tipo_restricao AS ENUM ('DIA_SEMANA','DATA_ESPECIFICA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- Tabelas
-- ============================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                VARCHAR NOT NULL,
  email               VARCHAR NOT NULL UNIQUE,
  senha_hash          VARCHAR,
  foto_url            VARCHAR,
  telefone            VARCHAR,
  perfil              perfil NOT NULL,
  data_inicio_servico DATE,
  ativo               BOOLEAN NOT NULL DEFAULT true,
  criado_em           TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS igrejas (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome        VARCHAR NOT NULL,
  localizacao VARCHAR,
  criado_em   TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funcoes (
  id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome  VARCHAR NOT NULL UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS missas_template (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  igreja_id    UUID NOT NULL REFERENCES igrejas(id),
  frei_id      UUID REFERENCES usuarios(id),
  dia_semana   INTEGER NOT NULL,
  horario      VARCHAR NOT NULL,
  vagas_minimas INTEGER NOT NULL DEFAULT 2,
  ativo        BOOLEAN NOT NULL DEFAULT true,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS missas (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  igreja_id        UUID REFERENCES igrejas(id),
  frei_id          UUID REFERENCES usuarios(id),
  template_id      UUID REFERENCES missas_template(id),
  data_hora        TIMESTAMPTZ NOT NULL,
  vagas_minimas    INTEGER NOT NULL DEFAULT 2,
  tipo             tipo_missa NOT NULL DEFAULT 'REGULAR',
  descricao        VARCHAR,
  escala_incompleta BOOLEAN NOT NULL DEFAULT false,
  criado_em        TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS escalas (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  missa_id   UUID REFERENCES missas(id),
  usuario_id UUID REFERENCES usuarios(id),
  status     status_escala NOT NULL DEFAULT 'CONFIRMADO',
  criado_em  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS substituicoes (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  escala_origem_id      UUID REFERENCES escalas(id),
  usuario_solicitante_id UUID REFERENCES usuarios(id),
  usuario_substituto_id  UUID REFERENCES usuarios(id),
  status                status_substituicao NOT NULL DEFAULT 'ABERTA_NO_POOL',
  resolvido_em          TIMESTAMPTZ,
  criado_em             TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS restricoes_agenda (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     UUID REFERENCES usuarios(id),
  tipo_restricao tipo_restricao NOT NULL,
  valor          VARCHAR NOT NULL,
  motivo         VARCHAR,
  criado_em      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS disponibilidades_agenda (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES usuarios(id),
  tipo       tipo_restricao NOT NULL,
  valor      VARCHAR NOT NULL,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS preferencias_usuario (
  usuario_id       UUID NOT NULL REFERENCES usuarios(id),
  igreja_id        UUID NOT NULL REFERENCES igrejas(id),
  nivel_preferencia INTEGER NOT NULL,
  PRIMARY KEY (usuario_id, igreja_id)
);

CREATE TABLE IF NOT EXISTS escala_funcoes (
  escala_id UUID NOT NULL REFERENCES escalas(id),
  funcao_id UUID NOT NULL REFERENCES funcoes(id),
  PRIMARY KEY (escala_id, funcao_id)
);

CREATE TABLE IF NOT EXISTS instrucoes_missa (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  missa_id  UUID NOT NULL REFERENCES missas(id),
  frei_id   UUID NOT NULL REFERENCES usuarios(id),
  conteudo  TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS convites_usuario (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES usuarios(id),
  token      VARCHAR NOT NULL UNIQUE,
  expira_em  TIMESTAMPTZ NOT NULL,
  usado      BOOLEAN NOT NULL DEFAULT false,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

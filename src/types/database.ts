/**
 * Database Table Types
 * Auto-generated from PostgreSQL schema
 */

export type Perfil = "ACOLITO" | "COORDENADOR" | "COORDENADOR_VISITANTE" | "FREI" | "ADMIN";
export type TipoMissa = "REGULAR" | "ESPECIAL";
export type StatusEscala = "CONFIRMADO" | "PEDINDO_SUBSTITUICAO" | "SUBSTITUIDO" | "FALTOU" | "PRESENTE";
export type StatusSubstituicao =
  | "ABERTA_NO_POOL"
  | "POOL_PENDENTE_APROVACAO"
  | "TROCA_DIRETA_PENDENTE"
  | "TROCA_DIRETA_APROVACAO"
  | "CONCLUIDA"
  | "CANCELADA";
export type TipoRestricao = "DIA_SEMANA" | "DATA_ESPECIFICA";

export interface Usuario {
  id?: string;
  nome: string;
  email: string;
  senha_hash?: string;
  foto_url?: string | null;
  telefone?: string | null;
  perfil: Perfil;
  data_inicio_servico?: Date | string | null;
  ativo?: boolean;
  criado_em?: Date | string;
}

export interface Funcao {
  id?: string;
  nome: string;
  ativo?: boolean;
}

export interface Igreja {
  id?: string;
  nome: string;
  localizacao?: string | null;
  criado_em?: Date | string;
}

export interface Missa {
  id?: string;
  igreja_id?: string | null;
  frei_id?: string | null;
  template_id?: string | null;
  data_hora: Date | string;
  vagas_minimas?: number;
  tipo?: TipoMissa;
  descricao?: string | null;
  escala_incompleta?: boolean;
  criado_em?: Date | string;
}

export interface MissaTemplate {
  id?: string;
  igreja_id: string;
  frei_id?: string | null;
  dia_semana: number;
  horario: string;
  vagas_minimas?: number;
  ativo?: boolean;
  criado_em?: Date | string;
}

export interface InstrucaoMissa {
  id?: string;
  missa_id: string;
  frei_id: string;
  conteudo: string;
  criado_em?: Date | string;
}

export interface Escala {
  id?: string;
  missa_id: string;
  usuario_id?: string | null;
  status?: StatusEscala;
  criado_em?: Date | string;
}

export interface EscalaFuncao {
  escala_id: string;
  funcao_id: string;
}

export interface Substituicao {
  id?: string;
  escala_origem_id: string;
  usuario_solicitante_id: string;
  usuario_substituto_id?: string | null;
  status: StatusSubstituicao;
  resolvido_em?: Date | string | null;
  criado_em?: Date | string;
}

export interface DisponibilidadeAgenda {
  id?: string;
  usuario_id: string;
  tipo: TipoRestricao;
  valor: string;
  criado_em?: Date | string;
}

export interface RestricaoAgenda {
  id?: string;
  usuario_id: string;
  tipo_restricao: TipoRestricao;
  valor: string;
  motivo?: string;
  criado_em?: Date | string;
}

export interface PreferenciaUsuario {
  usuario_id: string;
  igreja_id: string;
  nivel_preferencia: number;
}

export interface ConviteUsuario {
  id?: string;
  usuario_id: string;
  token: string;
  expira_em: Date | string;
  usado?: boolean;
  criado_em?: Date | string;
}

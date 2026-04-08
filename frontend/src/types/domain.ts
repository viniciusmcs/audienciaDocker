export type NivelAcesso = "ADMIN_GLOBAL" | "UNIDADE";
export type StatusInterno = "ATIVO" | "INATIVO";

export interface UsuarioResumo {
  id_usuario: number;
  nome: string;
  email: string;
  id_grupo: number | null;
  nivel_acesso: NivelAcesso | "";
  id_unidade: number | null;
  is_admin_global: boolean;
}

export interface UnidadePenal {
  id_unidade: number;
  nome_unidade: string;
  sigla: string;
}

export interface Grupo {
  id_grupo: number;
  nome_grupo: string;
  nivel_acesso: NivelAcesso;
  id_unidade: number | null;
  unidade_nome: string;
}

export interface Interno {
  id_interno: number;
  nome_completo: string;
  id_unidade: number;
  unidade_nome: string;
  status: StatusInterno;
}

export interface VaraComarca {
  id_vara_comarca: number;
  nome: string;
  comarca: string;
  entrancia: string;
  competencia: string;
  label: string;
}

export interface TipoAudiencia {
  id_tipo_audiencia: number;
  descricao: string;
}

export interface Audiencia {
  id_audiencia: number;
  id_interno: number;
  interno_nome: string;
  id_unidade: number;
  unidade_nome: string;
  id_vara_comarca: number;
  vara_nome: string;
  comarca: string;
  data_audiencia: string;
  horario: string;
  presidio_origem: string;
  tipo_audiencia: string;
  link_whatsapp: string;
  em_andamento: boolean;
  status_realizacao: boolean | null;
  status_label: "AGENDADA" | "EM_ANDAMENTO" | "REALIZADA" | "NAO_REALIZADA";
  observacoes: string;
  comprovante_url: string;
  comprovante_nome: string;
  comprovante_download_url: string;
  data_upload: string | null;
  justificada: boolean;
}

export interface HistoricoAudiencia {
  id_historico: number;
  id_audiencia: number;
  id_usuario: number | null;
  usuario_nome: string;
  usuario_email: string;
  acao: string;
  status_realizacao: boolean | null;
  observacoes: string;
  comprovante_url: string;
  criado_em: string;
}

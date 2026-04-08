import { api } from "./api";
import type { Audiencia, Grupo, HistoricoAudiencia, Interno, TipoAudiencia, UnidadePenal, UsuarioResumo, VaraComarca } from "../types/domain";

export interface PresidioOption {
  id_unidade: number;
  nome_unidade: string;
  sigla: string;
  label: string;
}

export interface AudienciaFilters {
  data_inicio?: string;
  data_fim?: string;
  status_realizacao?: "true" | "false" | "null";
  id_unidade?: number;
}

export interface CreateGrupoPayload {
  nome_grupo: string;
  nivel_acesso: "ADMIN_GLOBAL" | "UNIDADE";
  id_unidade: number | null;
}

export interface CreateUsuarioPayload {
  nome: string;
  email: string;
  password: string;
  id_grupo: number;
  is_active: boolean;
}

export interface CreateInternoPayload {
  nome_completo: string;
  id_unidade: number;
  status: "ATIVO" | "INATIVO";
}

export interface CreateAudienciaPayload {
  id_interno: number;
  id_vara_comarca: number;
  data_audiencia: string;
  horario: string;
  presidio_origem: string;
  tipo_audiencia: string;
  link_whatsapp: string;
  status_realizacao?: boolean | null;
  observacoes?: string;
}

export interface CreateVaraComarcaPayload {
  nome: string;
  comarca: string;
  entrancia: string;
  competencia: string;
}

export async function listarAudiencias(filters: AudienciaFilters = {}): Promise<Audiencia[]> {
  const response = await api.get<Audiencia[]>("/api/audiencias/", { params: filters });
  return response.data;
}

export async function obterHistoricoAudiencia(idAudiencia: number): Promise<HistoricoAudiencia[]> {
  const response = await api.get<HistoricoAudiencia[]>(`/api/audiencias/${idAudiencia}/historico/`);
  return response.data;
}

export async function atualizarStatusAudiencia(
  idAudiencia: number,
  payload: { status_realizacao: boolean; observacoes?: string }
): Promise<Audiencia> {
  const response = await api.patch<Audiencia>(`/api/audiencias/${idAudiencia}/atualizar-status/`, payload);
  return response.data;
}

export async function iniciarAndamentoAudiencia(idAudiencia: number): Promise<Audiencia> {
  const response = await api.post<Audiencia>(`/api/audiencias/${idAudiencia}/iniciar-andamento/`);
  return response.data;
}

export async function uploadComprovanteAudiencia(idAudiencia: number, arquivo: File): Promise<Audiencia> {
  const formData = new FormData();
  formData.append("arquivo", arquivo);

  const response = await api.post<Audiencia>(`/api/audiencias/${idAudiencia}/upload-comprovante/`, formData);
  return response.data;
}

export async function baixarComprovanteAudiencia(idAudiencia: number): Promise<{ blob: Blob; filename: string }> {
  const response = await api.get<Blob>(`/api/audiencias/${idAudiencia}/download-comprovante/`, {
    responseType: "blob",
  });

  const disposition = response.headers["content-disposition"] as string | undefined;
  const filename = obterNomeArquivo(disposition) ?? `comprovante_${idAudiencia}`;
  return { blob: response.data, filename };
}

export async function criarAudiencia(payload: CreateAudienciaPayload): Promise<Audiencia> {
  const response = await api.post<Audiencia>("/api/audiencias/", payload);
  return response.data;
}

export async function listarUnidades(): Promise<UnidadePenal[]> {
  const response = await api.get<UnidadePenal[]>("/api/unidades/");
  return response.data;
}

export async function autocompletePresidioOrigem(query: string): Promise<PresidioOption[]> {
  const response = await api.get<PresidioOption[]>("/api/unidades/autocomplete-presidio/", {
    params: { q: query },
  });
  return response.data;
}

export async function criarUnidade(payload: { nome_unidade: string; sigla: string }): Promise<UnidadePenal> {
  const response = await api.post<UnidadePenal>("/api/unidades/", payload);
  return response.data;
}

export async function listarGrupos(): Promise<Grupo[]> {
  const response = await api.get<Grupo[]>("/api/grupos/");
  return response.data;
}

export async function criarGrupo(payload: CreateGrupoPayload): Promise<Grupo> {
  const response = await api.post<Grupo>("/api/grupos/", payload);
  return response.data;
}

export async function criarUsuario(payload: CreateUsuarioPayload): Promise<UsuarioResumo> {
  const response = await api.post<UsuarioResumo>("/api/usuarios/", payload);
  return response.data;
}

export async function listarInternos(params?: { id_unidade?: number }): Promise<Interno[]> {
  const response = await api.get<Interno[]>("/api/internos/", { params });
  return response.data;
}

export async function criarInterno(payload: CreateInternoPayload): Promise<Interno> {
  const response = await api.post<Interno>("/api/internos/", payload);
  return response.data;
}

export async function importarInternosJson(arquivo: File): Promise<{ criados: number; ignorados: number; erros?: string[] }> {
  const formData = new FormData();
  formData.append("arquivo", arquivo);

  const response = await api.post<{ criados: number; ignorados: number; erros?: string[] }>(
    "/api/internos/importar-json/",
    formData
  );
  return response.data;
}

export interface InternoOption {
  id_interno: number;
  nome_completo: string;
  id_unidade: number;
  unidade_nome: string;
  label: string;
}

export async function autocompleteInternos(query: string): Promise<InternoOption[]> {
  const response = await api.get<InternoOption[]>("/api/internos/autocomplete/", {
    params: { q: query },
  });
  return response.data;
}

export async function listarTiposAudiencia(): Promise<TipoAudiencia[]> {
  const response = await api.get<TipoAudiencia[]>("/api/tipos-audiencia/");
  return response.data;
}

export async function criarTipoAudiencia(payload: { descricao: string }): Promise<TipoAudiencia> {
  const response = await api.post<TipoAudiencia>("/api/tipos-audiencia/", payload);
  return response.data;
}

export async function autocompleteTiposAudiencia(query: string): Promise<TipoAudiencia[]> {
  const response = await api.get<TipoAudiencia[]>("/api/tipos-audiencia/autocomplete/", {
    params: { q: query },
  });
  return response.data;
}

export async function autocompleteVarasComarcas(query: string): Promise<VaraComarca[]> {
  const response = await api.get<VaraComarca[]>("/api/varas-comarcas/autocomplete/", {
    params: { q: query },
  });
  return response.data;
}

export async function importarVarasComarcasXlsx(arquivo: File): Promise<{ criadas: number; ignoradas: number }> {
  const formData = new FormData();
  formData.append("arquivo", arquivo);

  const response = await api.post<{ criadas: number; ignoradas: number }>(
    "/api/varas-comarcas/importar-xlsx/",
    formData
  );
  return response.data;
}

export async function criarVaraComarca(payload: CreateVaraComarcaPayload): Promise<VaraComarca> {
  const response = await api.post<VaraComarca>("/api/varas-comarcas/", payload);
  return response.data;
}

function obterNomeArquivo(contentDisposition: string | undefined): string | null {
  if (!contentDisposition) {
    return null;
  }

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const simpleMatch = contentDisposition.match(/filename="?([^"]+)"?/i);
  if (simpleMatch?.[1]) {
    return simpleMatch[1];
  }

  return null;
}

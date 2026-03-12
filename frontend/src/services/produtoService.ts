import { api } from "./api";
import type { Produto, ProdutoPayload } from "../types/produto";

export async function listarProdutos(): Promise<Produto[]> {
  const response = await api.get<Produto[]>("/api/produtos/");
  return response.data;
}

export async function criarProduto(payload: ProdutoPayload): Promise<Produto> {
  const response = await api.post<Produto>("/api/produtos/", payload);
  return response.data;
}

export async function atualizarProduto(id: string, payload: ProdutoPayload): Promise<Produto> {
  const response = await api.put<Produto>(`/api/produtos/${id}/`, payload);
  return response.data;
}

export async function excluirProduto(id: string): Promise<void> {
  await api.delete(`/api/produtos/${id}/`);
}

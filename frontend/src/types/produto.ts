export interface Produto {
  id: string;
  nome: string;
  descricao: string;
  preco: string;
  estoque: number;
  ativo: boolean;
  criado_em: string;
  atualizado_em: string;
}

export interface ProdutoPayload {
  nome: string;
  descricao: string;
  preco: string;
  estoque: number;
  ativo: boolean;
}

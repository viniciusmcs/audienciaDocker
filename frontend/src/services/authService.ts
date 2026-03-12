import { api } from "./api";
import type { UsuarioResumo } from "../types/domain";

interface TokenResponse {
  access: string;
  refresh: string;
  user: UsuarioResumo;
}

export async function login(email: string, password: string): Promise<UsuarioResumo> {
  const response = await api.post<TokenResponse>("/api/auth/token/", {
    email,
    password,
  });

  localStorage.setItem("access_token", response.data.access);
  localStorage.setItem("refresh_token", response.data.refresh);
  return response.data.user;
}

export async function obterUsuarioAtual(): Promise<UsuarioResumo> {
  const response = await api.get<UsuarioResumo>("/api/auth/me/");
  return response.data;
}

export function logout(): void {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}

export function isAuthenticated(): boolean {
  return Boolean(localStorage.getItem("access_token"));
}

from __future__ import annotations

from rest_framework.permissions import BasePermission

from .models import Audiencia, Grupo, Interno, UnidadePenal, Usuario


def user_is_global_admin(user: Usuario) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    return bool(user.id_grupo and user.id_grupo.nivel_acesso == Grupo.NivelAcesso.ADMIN_GLOBAL)


def user_unidade_id(user: Usuario) -> int | None:
    if not user or not user.is_authenticated:
        return None
    if user_is_global_admin(user):
        return None
    if user.id_grupo:
        return user.id_grupo.id_unidade_id
    return None


def can_access_unidade(user: Usuario, unidade_id: int | None) -> bool:
    if user_is_global_admin(user):
        return True
    return bool(unidade_id and unidade_id == user_unidade_id(user))


def can_access_interno(user: Usuario, interno: Interno) -> bool:
    return can_access_unidade(user, interno.id_unidade_id)


def can_access_audiencia(user: Usuario, audiencia: Audiencia) -> bool:
    return can_access_unidade(user, audiencia.id_interno.id_unidade_id)


class IsGlobalAdmin(BasePermission):
    message = "Apenas administrador global pode executar esta acao."

    def has_permission(self, request, view):
        return user_is_global_admin(request.user)


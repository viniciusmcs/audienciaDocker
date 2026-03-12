from __future__ import annotations

from .permissions import user_is_global_admin, user_unidade_id


class RBACContextMiddleware:
    """
    Expõe contexto de RBAC em cada request para uso em views/serializers.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.is_admin_global = False
        request.scope_unidade_id = None

        user = getattr(request, "user", None)
        if user and user.is_authenticated:
            request.is_admin_global = user_is_global_admin(user)
            request.scope_unidade_id = user_unidade_id(user)

        return self.get_response(request)

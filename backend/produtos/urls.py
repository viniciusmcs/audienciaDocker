from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AudienciaViewSet,
    GrupoViewSet,
    HistoricoAudienciaViewSet,
    InternoViewSet,
    MeView,
    TipoAudienciaViewSet,
    UnidadePenalViewSet,
    UsuarioViewSet,
    VaraComarcaViewSet,
)

router = DefaultRouter()
router.register("unidades", UnidadePenalViewSet, basename="unidade")
router.register("grupos", GrupoViewSet, basename="grupo")
router.register("usuarios", UsuarioViewSet, basename="usuario")
router.register("internos", InternoViewSet, basename="interno")
router.register("varas-comarcas", VaraComarcaViewSet, basename="vara-comarca")
router.register("audiencias", AudienciaViewSet, basename="audiencia")
router.register("historicos-audiencia", HistoricoAudienciaViewSet, basename="historico-audiencia")
router.register("tipos-audiencia", TipoAudienciaViewSet, basename="tipo-audiencia")

urlpatterns = [
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path("", include(router.urls)),
]

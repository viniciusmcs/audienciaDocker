from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Audiencia, Grupo, HistoricoAudiencia, Interno, TipoAudiencia, UnidadePenal, Usuario, VaraComarca


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin):
    ordering = ("email",)
    list_display = ("email", "nome", "id_grupo", "is_staff", "is_active")
    search_fields = ("email", "nome")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Dados", {"fields": ("nome", "id_grupo")}),
        ("Permissoes", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Datas importantes", {"fields": ("last_login",)}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "nome", "id_grupo", "password1", "password2", "is_staff", "is_superuser"),
            },
        ),
    )


@admin.register(UnidadePenal)
class UnidadePenalAdmin(admin.ModelAdmin):
    list_display = ("id_unidade", "nome_unidade", "sigla")
    search_fields = ("nome_unidade", "sigla")


@admin.register(Grupo)
class GrupoAdmin(admin.ModelAdmin):
    list_display = ("id_grupo", "nome_grupo", "nivel_acesso", "id_unidade")
    search_fields = ("nome_grupo",)
    list_filter = ("nivel_acesso", "id_unidade")


@admin.register(Interno)
class InternoAdmin(admin.ModelAdmin):
    list_display = ("id_interno", "nome_completo", "id_unidade", "status")
    search_fields = ("nome_completo",)
    list_filter = ("status", "id_unidade")


@admin.register(VaraComarca)
class VaraComarcaAdmin(admin.ModelAdmin):
    list_display = ("id_vara_comarca", "nome", "comarca", "entrancia", "competencia")
    search_fields = ("nome", "comarca", "competencia")


@admin.register(Audiencia)
class AudienciaAdmin(admin.ModelAdmin):
    list_display = (
        "id_audiencia",
        "id_interno",
        "data_audiencia",
        "horario",
        "tipo_audiencia",
        "status_realizacao",
    )
    search_fields = ("id_interno__nome_completo", "tipo_audiencia", "presidio_origem")
    list_filter = ("status_realizacao", "data_audiencia", "id_interno__id_unidade")


@admin.register(HistoricoAudiencia)
class HistoricoAudienciaAdmin(admin.ModelAdmin):
    list_display = ("id_historico", "id_audiencia", "acao", "id_usuario", "criado_em")
    search_fields = ("id_audiencia__id_audiencia", "id_usuario__email")
    list_filter = ("acao", "criado_em")

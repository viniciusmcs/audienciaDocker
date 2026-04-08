from __future__ import annotations

from django.conf import settings
from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.core.files.storage import default_storage
from django.db import models
from django.utils import timezone


class UnidadePenal(models.Model):
    id_unidade = models.BigAutoField(primary_key=True)
    nome_unidade = models.CharField(max_length=180, unique=True)
    sigla = models.CharField(max_length=20, unique=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome_unidade"]
        verbose_name = "Unidade Penal"
        verbose_name_plural = "Unidades Penais"

    def __str__(self) -> str:
        return f"{self.sigla} - {self.nome_unidade}"


class Grupo(models.Model):
    class NivelAcesso(models.TextChoices):
        ADMIN_GLOBAL = "ADMIN_GLOBAL", "Administrador Global"
        UNIDADE = "UNIDADE", "Unidade Penal"

    id_grupo = models.BigAutoField(primary_key=True)
    nome_grupo = models.CharField(max_length=120, unique=True)
    nivel_acesso = models.CharField(max_length=20, choices=NivelAcesso.choices)
    id_unidade = models.ForeignKey(
        UnidadePenal,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="grupos",
        db_column="id_unidade",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome_grupo"]
        verbose_name = "Grupo"
        verbose_name_plural = "Grupos"

    def clean(self) -> None:
        if self.nivel_acesso == self.NivelAcesso.UNIDADE and self.id_unidade is None:
            raise ValidationError({"id_unidade": "Grupo de unidade deve possuir id_unidade."})
        if self.nivel_acesso == self.NivelAcesso.ADMIN_GLOBAL:
            self.id_unidade = None

    @property
    def is_admin_global(self) -> bool:
        return self.nivel_acesso == self.NivelAcesso.ADMIN_GLOBAL

    def __str__(self) -> str:
        return self.nome_grupo

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class UsuarioManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError("E-mail e obrigatorio.")
        email = self.normalize_email(email)
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.full_clean()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("nome", "Administrador")

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser precisa de is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser precisa de is_superuser=True.")

        return self.create_user(email=email, password=password, **extra_fields)


class Usuario(AbstractUser):
    id_usuario = models.BigAutoField(primary_key=True)
    username = None
    first_name = None
    last_name = None

    nome = models.CharField(max_length=180)
    email = models.EmailField(unique=True)
    id_grupo = models.ForeignKey(
        Grupo,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="usuarios",
        db_column="id_grupo",
    )
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    objects = UsuarioManager()

    class Meta:
        ordering = ["nome"]
        verbose_name = "Usuario"
        verbose_name_plural = "Usuarios"

    def clean(self) -> None:
        if not self.is_superuser and self.id_grupo is None:
            raise ValidationError({"id_grupo": "Usuario deve estar vinculado a um grupo."})

    @property
    def is_admin_global(self) -> bool:
        if self.is_superuser:
            return True
        return bool(self.id_grupo and self.id_grupo.is_admin_global)

    @property
    def unidade_id(self) -> int | None:
        if self.is_superuser:
            return None
        if self.id_grupo:
            return self.id_grupo.id_unidade_id
        return None

    def __str__(self) -> str:
        return self.email


class Interno(models.Model):
    class Status(models.TextChoices):
        ATIVO = "ATIVO", "Ativo"
        INATIVO = "INATIVO", "Inativo"

    id_interno = models.BigAutoField(primary_key=True)
    nome_completo = models.CharField(max_length=220)
    id_unidade = models.ForeignKey(
        UnidadePenal,
        on_delete=models.PROTECT,
        related_name="internos",
        db_column="id_unidade",
    )
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ATIVO)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome_completo"]
        verbose_name = "Interno"
        verbose_name_plural = "Internos"

    def clean(self) -> None:
        self.nome_completo = (self.nome_completo or "").strip()
        if not self.nome_completo:
            raise ValidationError({"nome_completo": "Nome do interno e obrigatorio."})

    def __str__(self) -> str:
        return self.nome_completo

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class VaraComarca(models.Model):
    id_vara_comarca = models.BigAutoField(primary_key=True)
    nome = models.CharField(max_length=220)
    comarca = models.CharField(max_length=220)
    entrancia = models.CharField(max_length=120)
    competencia = models.CharField(max_length=220)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["nome", "comarca"]
        constraints = [
            models.UniqueConstraint(
                fields=["nome", "comarca", "entrancia", "competencia"],
                name="uq_vara_comarca_identidade",
            )
        ]
        verbose_name = "Vara e Comarca"
        verbose_name_plural = "Varas e Comarcas"

    def __str__(self) -> str:
        return f"{self.nome} - {self.comarca}"


class TipoAudiencia(models.Model):
    id_tipo_audiencia = models.BigAutoField(primary_key=True)
    descricao = models.CharField(max_length=180, unique=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["descricao"]
        verbose_name = "Tipo de Audiencia"
        verbose_name_plural = "Tipos de Audiencia"

    def __str__(self) -> str:
        return self.descricao


class Audiencia(models.Model):
    id_audiencia = models.BigAutoField(primary_key=True)
    id_interno = models.ForeignKey(
        Interno,
        on_delete=models.PROTECT,
        related_name="audiencias",
        db_column="id_interno",
    )
    id_vara_comarca = models.ForeignKey(
        VaraComarca,
        on_delete=models.PROTECT,
        related_name="audiencias",
        db_column="id_vara_comarca",
    )
    data_audiencia = models.DateField()
    horario = models.TimeField()
    presidio_origem = models.CharField(max_length=220)
    tipo_audiencia = models.CharField(max_length=140)
    link_whatsapp = models.URLField(blank=True)
    em_andamento = models.BooleanField(default=False)
    status_realizacao = models.BooleanField(null=True, blank=True, default=None)
    observacoes = models.TextField(blank=True)
    comprovante_url = models.CharField(max_length=600, blank=True)
    data_upload = models.DateTimeField(null=True, blank=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["data_audiencia", "horario"]
        verbose_name = "Audiencia"
        verbose_name_plural = "Audiencias"

    def clean(self) -> None:
        self.presidio_origem = (self.presidio_origem or "").strip()
        self.tipo_audiencia = (self.tipo_audiencia or "").strip()
        self.observacoes = (self.observacoes or "").strip()

        if not self.presidio_origem:
            raise ValidationError({"presidio_origem": "Presidio de origem e obrigatorio."})
        if not self.tipo_audiencia:
            raise ValidationError({"tipo_audiencia": "Tipo de audiencia e obrigatorio."})
        if self.status_realizacao is False and not self.observacoes:
            raise ValidationError(
                {"observacoes": "Observacoes sao obrigatorias quando a audiencia nao foi realizada."}
            )

    @property
    def id_unidade(self) -> int:
        return self.id_interno.id_unidade_id

    @property
    def justificada(self) -> bool:
        return self.status_realizacao is False and bool(self.observacoes and self.comprovante_url)

    @property
    def comprovante_nome(self) -> str:
        if not self.comprovante_url:
            return ""
        return self.comprovante_url.split("/")[-1]

    def delete(self, using=None, keep_parents=False):
        if self.comprovante_url and default_storage.exists(self.comprovante_url):
            default_storage.delete(self.comprovante_url)
        return super().delete(using=using, keep_parents=keep_parents)

    def __str__(self) -> str:
        return f"Audiencia {self.id_audiencia}"

    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class HistoricoAudiencia(models.Model):
    class Acao(models.TextChoices):
        CRIADA = "CRIADA", "Criada"
        EDITADA = "EDITADA", "Editada"
        STATUS_ATUALIZADO = "STATUS_ATUALIZADO", "Status atualizado"
        COMPROVANTE_ENVIADO = "COMPROVANTE_ENVIADO", "Comprovante enviado"
        ANDAMENTO_INICIADO = "ANDAMENTO_INICIADO", "Andamento iniciado"

    id_historico = models.BigAutoField(primary_key=True)
    id_audiencia = models.ForeignKey(
        Audiencia,
        on_delete=models.CASCADE,
        related_name="historicos",
        db_column="id_audiencia",
    )
    id_usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="historicos_audiencia",
        db_column="id_usuario",
    )
    acao = models.CharField(max_length=25, choices=Acao.choices)
    status_realizacao = models.BooleanField(null=True, blank=True)
    observacoes = models.TextField(blank=True)
    comprovante_url = models.CharField(max_length=600, blank=True)
    criado_em = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-criado_em"]
        verbose_name = "Historico de Audiencia"
        verbose_name_plural = "Historicos de Audiencia"

    def __str__(self) -> str:
        return f"Historico {self.id_historico} - Audiencia {self.id_audiencia_id}"

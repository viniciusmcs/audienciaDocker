from rest_framework import serializers

from django.urls import reverse
from django.utils import timezone

from .models import Audiencia, Grupo, HistoricoAudiencia, Interno, TipoAudiencia, UnidadePenal, Usuario, VaraComarca


class UnidadePenalSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnidadePenal
        fields = ["id_unidade", "nome_unidade", "sigla", "criado_em", "atualizado_em"]
        read_only_fields = ["id_unidade", "criado_em", "atualizado_em"]


class GrupoSerializer(serializers.ModelSerializer):
    unidade_nome = serializers.CharField(source="id_unidade.nome_unidade", read_only=True)

    class Meta:
        model = Grupo
        fields = [
            "id_grupo",
            "nome_grupo",
            "nivel_acesso",
            "id_unidade",
            "unidade_nome",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = ["id_grupo", "criado_em", "atualizado_em", "unidade_nome"]

    def validate(self, attrs):
        nivel = attrs.get("nivel_acesso", getattr(self.instance, "nivel_acesso", None))
        unidade = attrs.get("id_unidade", getattr(self.instance, "id_unidade", None))

        if nivel == Grupo.NivelAcesso.UNIDADE and unidade is None:
            raise serializers.ValidationError({"id_unidade": "Grupo de unidade precisa de id_unidade."})
        if nivel == Grupo.NivelAcesso.ADMIN_GLOBAL:
            attrs["id_unidade"] = None
        return attrs


class UsuarioSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=6)
    grupo_nome = serializers.CharField(source="id_grupo.nome_grupo", read_only=True)
    is_admin_global = serializers.BooleanField(read_only=True)
    id_unidade = serializers.IntegerField(read_only=True)

    class Meta:
        model = Usuario
        fields = [
            "id_usuario",
            "nome",
            "email",
            "password",
            "id_grupo",
            "grupo_nome",
            "is_active",
            "is_admin_global",
            "id_unidade",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = [
            "id_usuario",
            "grupo_nome",
            "is_admin_global",
            "id_unidade",
            "criado_em",
            "atualizado_em",
        ]

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Senha e obrigatoria."})
        user = Usuario(**validated_data)
        user.set_password(password)
        user.full_clean()
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.full_clean()
        instance.save()
        return instance


class UsuarioResumoSerializer(serializers.ModelSerializer):
    nivel_acesso = serializers.CharField(source="id_grupo.nivel_acesso", default="", read_only=True)
    id_unidade = serializers.IntegerField(read_only=True)
    is_admin_global = serializers.BooleanField(read_only=True)

    class Meta:
        model = Usuario
        fields = [
            "id_usuario",
            "nome",
            "email",
            "id_grupo",
            "nivel_acesso",
            "id_unidade",
            "is_admin_global",
        ]


class InternoSerializer(serializers.ModelSerializer):
    unidade_nome = serializers.CharField(source="id_unidade.nome_unidade", read_only=True)

    class Meta:
        model = Interno
        fields = [
            "id_interno",
            "nome_completo",
            "id_unidade",
            "unidade_nome",
            "status",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = ["id_interno", "criado_em", "atualizado_em", "unidade_nome"]


class VaraComarcaSerializer(serializers.ModelSerializer):
    label = serializers.SerializerMethodField()

    class Meta:
        model = VaraComarca
        fields = [
            "id_vara_comarca",
            "nome",
            "comarca",
            "entrancia",
            "competencia",
            "label",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = ["id_vara_comarca", "label", "criado_em", "atualizado_em"]
        extra_kwargs = {
            "nome": {"required": False, "allow_blank": True},
            "comarca": {"required": False, "allow_blank": True},
            "entrancia": {"required": False, "allow_blank": True},
            "competencia": {"required": False, "allow_blank": True},
        }

    def validate(self, attrs):
        nome = (attrs.get("nome") or "").strip()
        comarca = (attrs.get("comarca") or "").strip()
        entrancia = (attrs.get("entrancia") or "").strip()
        competencia = (attrs.get("competencia") or "").strip()

        if not nome:
            raise serializers.ValidationError({"nome": "Informe o nome da vara."})

        attrs["nome"] = nome
        attrs["comarca"] = comarca or "NAO INFORMADO"
        attrs["entrancia"] = entrancia or "NAO INFORMADO"
        attrs["competencia"] = competencia or "NAO INFORMADO"
        return attrs

    def get_label(self, obj: VaraComarca) -> str:
        return f"{obj.nome} - {obj.comarca} ({obj.entrancia})"


class TipoAudienciaSerializer(serializers.ModelSerializer):
    class Meta:
        model = TipoAudiencia
        fields = ["id_tipo_audiencia", "descricao", "criado_em", "atualizado_em"]
        read_only_fields = ["id_tipo_audiencia", "criado_em", "atualizado_em"]


class HistoricoAudienciaSerializer(serializers.ModelSerializer):
    usuario_nome = serializers.CharField(source="id_usuario.nome", default="", read_only=True)
    usuario_email = serializers.CharField(source="id_usuario.email", default="", read_only=True)

    class Meta:
        model = HistoricoAudiencia
        fields = [
            "id_historico",
            "id_audiencia",
            "id_usuario",
            "usuario_nome",
            "usuario_email",
            "acao",
            "status_realizacao",
            "observacoes",
            "comprovante_url",
            "criado_em",
        ]
        read_only_fields = fields


class AudienciaSerializer(serializers.ModelSerializer):
    interno_nome = serializers.CharField(source="id_interno.nome_completo", read_only=True)
    unidade_nome = serializers.CharField(source="id_interno.id_unidade.nome_unidade", read_only=True)
    id_unidade = serializers.IntegerField(source="id_interno.id_unidade_id", read_only=True)
    vara_nome = serializers.CharField(source="id_vara_comarca.nome", read_only=True)
    comarca = serializers.CharField(source="id_vara_comarca.comarca", read_only=True)
    justificada = serializers.BooleanField(read_only=True)
    comprovante_nome = serializers.CharField(read_only=True)
    comprovante_download_url = serializers.SerializerMethodField()
    status_label = serializers.SerializerMethodField()

    class Meta:
        model = Audiencia
        fields = [
            "id_audiencia",
            "id_interno",
            "interno_nome",
            "id_unidade",
            "unidade_nome",
            "id_vara_comarca",
            "vara_nome",
            "comarca",
            "data_audiencia",
            "horario",
            "presidio_origem",
            "tipo_audiencia",
            "link_whatsapp",
            "em_andamento",
            "status_realizacao",
            "status_label",
            "observacoes",
            "comprovante_url",
            "comprovante_nome",
            "comprovante_download_url",
            "data_upload",
            "justificada",
            "criado_em",
            "atualizado_em",
        ]
        read_only_fields = [
            "id_audiencia",
            "interno_nome",
            "id_unidade",
            "unidade_nome",
            "vara_nome",
            "comarca",
            "em_andamento",
            "comprovante_nome",
            "comprovante_download_url",
            "status_label",
            "justificada",
            "criado_em",
            "atualizado_em",
        ]

    def validate(self, attrs):
        status_realizacao = attrs.get("status_realizacao", getattr(self.instance, "status_realizacao", None))
        observacoes = attrs.get("observacoes", getattr(self.instance, "observacoes", ""))
        observacoes = (observacoes or "").strip()
        data_audiencia = attrs.get("data_audiencia", getattr(self.instance, "data_audiencia", None))
        horario = attrs.get("horario", getattr(self.instance, "horario", None))
        alterou_agendamento = self.instance is None or "data_audiencia" in attrs or "horario" in attrs

        if status_realizacao is False and not observacoes:
            raise serializers.ValidationError(
                {"observacoes": "Observacoes sao obrigatorias quando a audiencia nao foi realizada."}
            )
        if alterou_agendamento and data_audiencia and horario:
            hoje = timezone.localdate()
            agora = timezone.localtime().time().replace(second=0, microsecond=0)
            if data_audiencia < hoje:
                raise serializers.ValidationError(
                    {"data_audiencia": "Nao e permitido agendar audiencia para data passada."}
                )
            if data_audiencia == hoje and horario <= agora:
                raise serializers.ValidationError(
                    {"horario": "Nao e permitido agendar audiencia para horario ja passado de hoje."}
                )

        attrs["observacoes"] = observacoes
        return attrs

    def get_comprovante_download_url(self, obj: Audiencia) -> str:
        if not obj.comprovante_url:
            return ""
        request = self.context.get("request")
        if request is None:
            return ""
        url = reverse("audiencia-download-comprovante", kwargs={"pk": obj.id_audiencia})
        return request.build_absolute_uri(url)

    def get_status_label(self, obj: Audiencia) -> str:
        if obj.status_realizacao is None:
            if obj.em_andamento:
                return "EM_ANDAMENTO"
            return "AGENDADA"
        if obj.status_realizacao is True:
            return "REALIZADA"
        return "NAO_REALIZADA"


class AudienciaStatusSerializer(serializers.Serializer):
    status_realizacao = serializers.BooleanField()
    observacoes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        status_realizacao = attrs.get("status_realizacao")
        observacoes = (attrs.get("observacoes") or "").strip()
        if status_realizacao is False and not observacoes:
            raise serializers.ValidationError(
                {"observacoes": "Observacoes sao obrigatorias quando a audiencia nao foi realizada."}
            )
        attrs["observacoes"] = observacoes
        return attrs

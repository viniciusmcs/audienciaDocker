from __future__ import annotations

import mimetypes
from pathlib import Path

from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse
from django.utils import timezone
from openpyxl import load_workbook
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Audiencia, Grupo, HistoricoAudiencia, Interno, TipoAudiencia, UnidadePenal, Usuario, VaraComarca
from .permissions import user_is_global_admin, user_unidade_id
from .serializers import (
    AudienciaSerializer,
    AudienciaStatusSerializer,
    GrupoSerializer,
    HistoricoAudienciaSerializer,
    InternoSerializer,
    TipoAudienciaSerializer,
    UnidadePenalSerializer,
    UsuarioResumoSerializer,
    UsuarioSerializer,
    VaraComarcaSerializer,
)

MAX_FILE_SIZE = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}


def enforce_global_admin(user: Usuario) -> None:
    if not user_is_global_admin(user):
        raise PermissionDenied("Apenas administrador global pode executar esta acao.")


def registrar_historico(audiencia: Audiencia, usuario: Usuario, acao: str) -> None:
    HistoricoAudiencia.objects.create(
        id_audiencia=audiencia,
        id_usuario=usuario if usuario.is_authenticated else None,
        acao=acao,
        status_realizacao=audiencia.status_realizacao,
        observacoes=audiencia.observacoes,
        comprovante_url=audiencia.comprovante_url,
    )


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UsuarioResumoSerializer(self.user).data
        return data


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UsuarioResumoSerializer(request.user).data)


class UnidadePenalViewSet(viewsets.ModelViewSet):
    serializer_class = UnidadePenalSerializer
    permission_classes = [IsAuthenticated]
    queryset = UnidadePenal.objects.all()

    def get_queryset(self):
        queryset = UnidadePenal.objects.all()
        if user_is_global_admin(self.request.user):
            return queryset
        unidade_id = user_unidade_id(self.request.user)
        if not unidade_id:
            return queryset.none()
        return queryset.filter(id_unidade=unidade_id)

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()

    @action(detail=False, methods=["get"], url_path="autocomplete-presidio")
    def autocomplete_presidio(self, request):
        termo = (request.query_params.get("q") or "").strip()
        queryset = self.get_queryset()
        if termo:
            queryset = queryset.filter(Q(nome_unidade__icontains=termo) | Q(sigla__icontains=termo))
        queryset = queryset.order_by("nome_unidade")[:15]
        data = [
            {
                "id_unidade": unidade.id_unidade,
                "nome_unidade": unidade.nome_unidade,
                "sigla": unidade.sigla,
                "label": f"{unidade.nome_unidade} - {unidade.sigla}",
            }
            for unidade in queryset
        ]
        return Response(data)


class GrupoViewSet(viewsets.ModelViewSet):
    serializer_class = GrupoSerializer
    permission_classes = [IsAuthenticated]
    queryset = Grupo.objects.select_related("id_unidade").all()

    def get_queryset(self):
        enforce_global_admin(self.request.user)
        return super().get_queryset()

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()


class UsuarioViewSet(viewsets.ModelViewSet):
    serializer_class = UsuarioSerializer
    permission_classes = [IsAuthenticated]
    queryset = Usuario.objects.select_related("id_grupo", "id_grupo__id_unidade").all()

    def get_queryset(self):
        enforce_global_admin(self.request.user)
        return super().get_queryset()

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()


class InternoViewSet(viewsets.ModelViewSet):
    serializer_class = InternoSerializer
    permission_classes = [IsAuthenticated]
    queryset = Interno.objects.select_related("id_unidade").all()

    def get_queryset(self):
        queryset = super().get_queryset()
        status = self.request.query_params.get("status")
        id_unidade = self.request.query_params.get("id_unidade")

        if status:
            queryset = queryset.filter(status=status.upper())

        if user_is_global_admin(self.request.user):
            if id_unidade:
                queryset = queryset.filter(id_unidade_id=id_unidade)
            return queryset

        unidade_id = user_unidade_id(self.request.user)
        if not unidade_id:
            return queryset.none()
        return queryset.filter(id_unidade_id=unidade_id)

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()

    @action(detail=False, methods=["get"], url_path="autocomplete")
    def autocomplete(self, request):
        termo = (request.query_params.get("q") or "").strip()
        queryset = Interno.objects.select_related("id_unidade").all()
        if not user_is_global_admin(request.user):
            unidade_id = user_unidade_id(request.user)
            if unidade_id:
                queryset = queryset.filter(id_unidade_id=unidade_id)
            else:
                queryset = queryset.none()
        if termo:
            queryset = queryset.filter(nome_completo__icontains=termo)
        queryset = queryset.filter(status="ATIVO").order_by("nome_completo")[:20]
        data = [
            {
                "id_interno": i.id_interno,
                "nome_completo": i.nome_completo,
                "id_unidade": i.id_unidade_id,
                "unidade_nome": i.id_unidade.nome_unidade if i.id_unidade else "",
                "label": f"{i.nome_completo} ({i.id_unidade.sigla})" if i.id_unidade else i.nome_completo,
            }
            for i in queryset
        ]
        return Response(data)

    @action(detail=False, methods=["post"], url_path="importar-json", parser_classes=[MultiPartParser, FormParser])
    def importar_json(self, request):
        enforce_global_admin(request.user)

        arquivo = request.FILES.get("arquivo")
        if arquivo is None:
            return Response({"detail": "Arquivo JSON obrigatorio."}, status=status.HTTP_400_BAD_REQUEST)
        if Path(arquivo.name).suffix.lower() != ".json":
            return Response({"detail": "Formato invalido. Envie um arquivo .json."}, status=status.HTTP_400_BAD_REQUEST)

        import json
        try:
            data = json.load(arquivo)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return Response({"detail": "Arquivo JSON invalido."}, status=status.HTTP_400_BAD_REQUEST)

        if not isinstance(data, list):
            return Response({"detail": "O JSON deve conter uma lista de objetos."}, status=status.HTTP_400_BAD_REQUEST)

        created_count = 0
        ignored_count = 0
        errors_list = []

        with transaction.atomic():
            for idx, item in enumerate(data):
                if not isinstance(item, dict):
                    ignored_count += 1
                    continue

                nome = str(item.get("NOME") or "").strip()
                status_val = str(item.get("STATUS") or "ATIVO").strip().upper()
                unidade_id = item.get("UNIDADE_PRISIONAL_ID")

                if not nome:
                    ignored_count += 1
                    continue

                if status_val not in ("ATIVO", "INATIVO"):
                    status_val = "ATIVO"

                if unidade_id is None:
                    errors_list.append(f"Linha {idx + 1}: UNIDADE_PRISIONAL_ID ausente.")
                    ignored_count += 1
                    continue

                try:
                    unidade = UnidadePenal.objects.get(pk=int(unidade_id))
                except (UnidadePenal.DoesNotExist, ValueError, TypeError):
                    errors_list.append(f"Linha {idx + 1}: Unidade {unidade_id} nao encontrada.")
                    ignored_count += 1
                    continue

                Interno.objects.create(
                    nome_completo=nome,
                    id_unidade=unidade,
                    status=status_val,
                )
                created_count += 1

        result = {"criados": created_count, "ignorados": ignored_count}
        if errors_list:
            result["erros"] = errors_list[:50]
        return Response(result, status=status.HTTP_200_OK)


class VaraComarcaViewSet(viewsets.ModelViewSet):
    serializer_class = VaraComarcaSerializer
    permission_classes = [IsAuthenticated]
    queryset = VaraComarca.objects.all()
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        queryset = super().get_queryset()
        busca = (self.request.query_params.get("q") or "").strip()
        if busca:
            queryset = queryset.filter(
                Q(nome__icontains=busca)
                | Q(comarca__icontains=busca)
                | Q(entrancia__icontains=busca)
                | Q(competencia__icontains=busca)
            )
        return queryset

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()

    @action(detail=False, methods=["get"], url_path="autocomplete")
    def autocomplete(self, request):
        termo = (request.query_params.get("q") or "").strip()
        queryset = self.get_queryset()
        if termo:
            queryset = queryset[:20]
        else:
            queryset = queryset[:10]
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=["post"], url_path="importar-xlsx", parser_classes=[MultiPartParser, FormParser])
    def importar_xlsx(self, request):
        enforce_global_admin(request.user)

        arquivo = request.FILES.get("arquivo")
        if arquivo is None:
            return Response({"detail": "Arquivo XLSX obrigatorio."}, status=status.HTTP_400_BAD_REQUEST)
        if Path(arquivo.name).suffix.lower() != ".xlsx":
            return Response({"detail": "Formato invalido. Envie um arquivo .xlsx."}, status=status.HTTP_400_BAD_REQUEST)

        wb = load_workbook(arquivo, read_only=True, data_only=True)
        sheet = wb.active
        rows = sheet.iter_rows(values_only=True)
        header = next(rows, None)
        if not header:
            return Response({"detail": "Planilha vazia."}, status=status.HTTP_400_BAD_REQUEST)

        normalized_header = {str(col).strip().lower(): index for index, col in enumerate(header) if col is not None}
        required_columns = ["nome", "comarca", "entrancia", "competencia"]
        missing = [col for col in required_columns if col not in normalized_header]
        if missing:
            return Response(
                {"detail": f"Colunas obrigatorias ausentes: {', '.join(missing)}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        created_count = 0
        ignored_count = 0

        with transaction.atomic():
            for row in rows:
                nome = str(row[normalized_header["nome"]] or "").strip()
                comarca = str(row[normalized_header["comarca"]] or "").strip()
                entrancia = str(row[normalized_header["entrancia"]] or "").strip()
                competencia = str(row[normalized_header["competencia"]] or "").strip()

                if not any([nome, comarca, entrancia, competencia]):
                    continue
                if not all([nome, comarca, entrancia, competencia]):
                    ignored_count += 1
                    continue

                _, created = VaraComarca.objects.get_or_create(
                    nome=nome,
                    comarca=comarca,
                    entrancia=entrancia,
                    competencia=competencia,
                )
                if created:
                    created_count += 1
                else:
                    ignored_count += 1

        return Response(
            {"criadas": created_count, "ignoradas": ignored_count},
            status=status.HTTP_200_OK,
        )


class TipoAudienciaViewSet(viewsets.ModelViewSet):
    serializer_class = TipoAudienciaSerializer
    permission_classes = [IsAuthenticated]
    queryset = TipoAudiencia.objects.all()

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()

    @action(detail=False, methods=["get"], url_path="autocomplete")
    def autocomplete(self, request):
        termo = (request.query_params.get("q") or "").strip()
        queryset = TipoAudiencia.objects.all()
        if termo:
            queryset = queryset.filter(descricao__icontains=termo)
        queryset = queryset.order_by("descricao")[:20]
        data = [{"id_tipo_audiencia": t.id_tipo_audiencia, "descricao": t.descricao} for t in queryset]
        return Response(data)


class AudienciaViewSet(viewsets.ModelViewSet):
    serializer_class = AudienciaSerializer
    permission_classes = [IsAuthenticated]
    queryset = Audiencia.objects.select_related("id_interno", "id_interno__id_unidade", "id_vara_comarca").all()
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        queryset = super().get_queryset()
        request = self.request

        data_inicio = request.query_params.get("data_inicio")
        data_fim = request.query_params.get("data_fim")
        id_unidade = request.query_params.get("id_unidade")
        status_realizacao = request.query_params.get("status_realizacao")

        if data_inicio:
            queryset = queryset.filter(data_audiencia__gte=data_inicio)
        if data_fim:
            queryset = queryset.filter(data_audiencia__lte=data_fim)
        if status_realizacao in {"true", "false", "1", "0"}:
            status_bool = status_realizacao.lower() in {"true", "1"}
            queryset = queryset.filter(status_realizacao=status_bool)
        elif status_realizacao in {"null", "agendada", "pendente"}:
            queryset = queryset.filter(status_realizacao__isnull=True)

        if user_is_global_admin(request.user):
            if id_unidade:
                queryset = queryset.filter(id_interno__id_unidade_id=id_unidade)
            return queryset

        unidade_id = user_unidade_id(request.user)
        if not unidade_id:
            return queryset.none()
        return queryset.filter(id_interno__id_unidade_id=unidade_id)

    def perform_create(self, serializer):
        enforce_global_admin(self.request.user)
        audiencia = serializer.save(status_realizacao=None, em_andamento=False, observacoes="")
        registrar_historico(audiencia, self.request.user, HistoricoAudiencia.Acao.CRIADA)

    def perform_update(self, serializer):
        enforce_global_admin(self.request.user)
        audiencia = serializer.save()
        registrar_historico(audiencia, self.request.user, HistoricoAudiencia.Acao.EDITADA)

    def perform_destroy(self, instance):
        enforce_global_admin(self.request.user)
        instance.delete()

    @action(detail=True, methods=["patch"], url_path="atualizar-status")
    def atualizar_status(self, request, pk=None):
        audiencia = self.get_object()
        serializer = AudienciaStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        audiencia.status_realizacao = serializer.validated_data["status_realizacao"]
        audiencia.em_andamento = False
        if "observacoes" in serializer.validated_data or audiencia.status_realizacao is False:
            audiencia.observacoes = serializer.validated_data.get("observacoes", "")
        audiencia.save(update_fields=["status_realizacao", "em_andamento", "observacoes", "atualizado_em"])

        registrar_historico(audiencia, request.user, HistoricoAudiencia.Acao.STATUS_ATUALIZADO)
        return Response(self.get_serializer(audiencia).data)

    @action(detail=True, methods=["post"], url_path="iniciar-andamento")
    def iniciar_andamento(self, request, pk=None):
        audiencia = self.get_object()
        if audiencia.status_realizacao is not None:
            return Response(
                {"detail": "Somente audiencias agendadas podem entrar em andamento."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not audiencia.em_andamento:
            audiencia.em_andamento = True
            audiencia.save(update_fields=["em_andamento", "atualizado_em"])
            registrar_historico(audiencia, request.user, HistoricoAudiencia.Acao.ANDAMENTO_INICIADO)
        return Response(self.get_serializer(audiencia).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="upload-comprovante", parser_classes=[MultiPartParser, FormParser])
    def upload_comprovante(self, request, pk=None):
        enforce_global_admin(request.user)
        audiencia = self.get_object()
        arquivo = request.FILES.get("arquivo")

        if arquivo is None:
            return Response({"detail": "Arquivo obrigatorio."}, status=status.HTTP_400_BAD_REQUEST)
        if arquivo.size > MAX_FILE_SIZE:
            return Response({"detail": "Arquivo excede 10MB."}, status=status.HTTP_400_BAD_REQUEST)

        ext = Path(arquivo.name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            return Response({"detail": "Formato invalido. Use PDF, PNG ou JPG."}, status=status.HTTP_400_BAD_REQUEST)

        timestamp = timezone.now().strftime("%Y%m%d%H%M%S")
        new_filename = f"{audiencia.id_audiencia}_{timestamp}{ext}"
        new_path = f"comprovantes/{audiencia.id_interno.id_unidade_id}/{new_filename}"

        if audiencia.comprovante_url and default_storage.exists(audiencia.comprovante_url):
            default_storage.delete(audiencia.comprovante_url)

        saved_path = default_storage.save(new_path, arquivo)
        audiencia.comprovante_url = saved_path
        audiencia.data_upload = timezone.now()
        audiencia.save(update_fields=["comprovante_url", "data_upload", "atualizado_em"])

        registrar_historico(audiencia, request.user, HistoricoAudiencia.Acao.COMPROVANTE_ENVIADO)
        return Response(self.get_serializer(audiencia).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="download-comprovante")
    def download_comprovante(self, request, pk=None):
        audiencia = self.get_object()
        if not audiencia.comprovante_url:
            return Response({"detail": "Audiencia sem comprovante."}, status=status.HTTP_404_NOT_FOUND)
        if not default_storage.exists(audiencia.comprovante_url):
            return Response({"detail": "Comprovante nao encontrado no servidor."}, status=status.HTTP_404_NOT_FOUND)

        file_handle = default_storage.open(audiencia.comprovante_url, "rb")
        content_type, _ = mimetypes.guess_type(audiencia.comprovante_nome)
        return FileResponse(
            file_handle,
            as_attachment=False,
            filename=audiencia.comprovante_nome,
            content_type=content_type or "application/octet-stream",
        )

    @action(detail=True, methods=["get"], url_path="historico")
    def historico(self, request, pk=None):
        audiencia = self.get_object()
        queryset = audiencia.historicos.select_related("id_usuario").all()
        serializer = HistoricoAudienciaSerializer(queryset, many=True)
        return Response(serializer.data)


class HistoricoAudienciaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = HistoricoAudienciaSerializer
    permission_classes = [IsAuthenticated]
    queryset = HistoricoAudiencia.objects.select_related(
        "id_audiencia", "id_audiencia__id_interno", "id_usuario"
    ).all()

    def get_queryset(self):
        queryset = super().get_queryset()
        id_audiencia = self.request.query_params.get("id_audiencia")
        if id_audiencia:
            queryset = queryset.filter(id_audiencia_id=id_audiencia)

        if user_is_global_admin(self.request.user):
            return queryset

        unidade_id = user_unidade_id(self.request.user)
        if not unidade_id:
            return queryset.none()
        return queryset.filter(id_audiencia__id_interno__id_unidade_id=unidade_id)

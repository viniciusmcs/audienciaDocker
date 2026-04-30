from datetime import timedelta
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from openpyxl import Workbook
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Audiencia, Grupo, Interno, UnidadePenal, Usuario, VaraComarca


class AudienciaRBACAndValidationTests(APITestCase):
    def setUp(self):
        self.unidade_a = UnidadePenal.objects.create(nome_unidade="Unidade A", sigla="UA")
        self.unidade_b = UnidadePenal.objects.create(nome_unidade="Unidade B", sigla="UB")

        self.grupo_admin = Grupo.objects.create(
            nome_grupo="Administradores",
            nivel_acesso=Grupo.NivelAcesso.ADMIN_GLOBAL,
        )
        self.grupo_unidade_a = Grupo.objects.create(
            nome_grupo="Operadores UA",
            nivel_acesso=Grupo.NivelAcesso.UNIDADE,
            id_unidade=self.unidade_a,
        )

        self.admin = Usuario.objects.create_user(
            email="admin@example.com",
            password="admin123",
            nome="Admin Global",
            id_grupo=self.grupo_admin,
            is_staff=True,
        )
        self.operador = Usuario.objects.create_user(
            email="ua@example.com",
            password="operador123",
            nome="Operador UA",
            id_grupo=self.grupo_unidade_a,
        )

        self.interno_a = Interno.objects.create(nome_completo="Interno A", id_unidade=self.unidade_a)
        self.interno_b = Interno.objects.create(nome_completo="Interno B", id_unidade=self.unidade_b)

        self.vara = VaraComarca.objects.create(
            nome="1 Vara Criminal",
            comarca="Cidade A",
            entrancia="Final",
            competencia="Criminal",
        )

        self.audiencia_a = Audiencia.objects.create(
            id_interno=self.interno_a,
            id_vara_comarca=self.vara,
            data_audiencia="2026-03-10",
            horario="10:00:00",
            presidio_origem="Presidio UA",
            tipo_audiencia="Instrucao",
            status_realizacao=True,
            observacoes="",
        )
        self.audiencia_b = Audiencia.objects.create(
            id_interno=self.interno_b,
            id_vara_comarca=self.vara,
            data_audiencia="2026-03-11",
            horario="11:00:00",
            presidio_origem="Presidio UB",
            tipo_audiencia="Custodia",
            status_realizacao=True,
            observacoes="",
        )

    def test_operador_so_enxerga_audiencias_da_sua_unidade(self):
        self.client.force_authenticate(user=self.operador)
        response = self.client.get(reverse("audiencia-list"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = {item["id_audiencia"] for item in response.data}
        self.assertIn(self.audiencia_a.id_audiencia, ids)
        self.assertNotIn(self.audiencia_b.id_audiencia, ids)

    def test_operador_nao_pode_criar_interno(self):
        self.client.force_authenticate(user=self.operador)
        payload = {
            "nome_completo": "Novo Interno",
            "id_unidade": self.unidade_a.id_unidade,
            "status": "ATIVO",
        }
        response = self.client.post(reverse("interno-list"), payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_atualizar_status_exige_observacao_quando_nao_realizada(self):
        self.client.force_authenticate(user=self.operador)
        url = reverse("audiencia-atualizar-status", kwargs={"pk": self.audiencia_a.id_audiencia})
        response = self.client.patch(url, {"status_realizacao": False}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("observacoes", response.data)

    def test_admin_nao_pode_agendar_em_horario_passado_hoje(self):
        self.client.force_authenticate(user=self.admin)
        agora = timezone.localtime()
        horario_passado = (agora - timedelta(minutes=5)).time().replace(microsecond=0)
        payload = {
            "id_interno": self.interno_a.id_interno,
            "id_vara_comarca": self.vara.id_vara_comarca,
            "data_audiencia": timezone.localdate().isoformat(),
            "horario": horario_passado.strftime("%H:%M:%S"),
            "presidio_origem": "Presidio UA",
            "tipo_audiencia": "Instrucao",
            "link_whatsapp": "",
        }
        response = self.client.post(reverse("audiencia-list"), payload, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("horario", response.data)

    def test_importar_varas_comarcas_aceita_modelo_com_apenas_nome(self):
        self.client.force_authenticate(user=self.admin)

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Mapas de Audiencia"
        sheet.append(["Nome", "COMARCA", "ENTRANCIA", "COMPETENCIA"])
        sheet.append(["15ª VARA FEDERAL DF", None, None, None])
        sheet.append(["1ª VARA CRIMINAL", None, None, None])

        buffer = BytesIO()
        workbook.save(buffer)
        buffer.seek(0)
        arquivo = SimpleUploadedFile(
            "LISTA_COMARCAS.xlsx",
            buffer.read(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

        response = self.client.post(
            reverse("vara-comarca-importar-xlsx"),
            {"arquivo": arquivo},
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["criadas"], 2)
        self.assertEqual(response.data["ignoradas"], 0)
        self.assertTrue(
            VaraComarca.objects.filter(
                nome="15ª VARA FEDERAL DF",
                comarca="NAO INFORMADO",
                entrancia="NAO INFORMADO",
                competencia="NAO INFORMADO",
            ).exists()
        )

import { useEffect, useMemo, useState, type FormEvent, type MouseEvent } from "react";
import { AxiosError } from "axios";
import { isAuthenticated, login, logout, obterUsuarioAtual } from "./services/authService";
import {
  autocompleteInternos,
  autocompletePresidioOrigem,
  autocompleteTiposAudiencia,
  autocompleteVarasComarcas,
  atualizarStatusAudiencia,
  baixarComprovanteAudiencia,
  criarAudiencia,
  criarGrupo,
  criarInterno,
  criarTipoAudiencia,
  criarUnidade,
  criarVaraComarca,
  criarUsuario,
  importarInternosJson,
  importarVarasComarcasXlsx,
  iniciarAndamentoAudiencia,
  listarAudiencias,
  listarGrupos,
  listarInternos,
  listarUnidades,
  obterHistoricoAudiencia,
  uploadComprovanteAudiencia,
  type InternoOption,
  type PresidioOption,
} from "./services/domainService";
import type { Audiencia, Grupo, HistoricoAudiencia, Interno, TipoAudiencia, UnidadePenal, UsuarioResumo, VaraComarca } from "./types/domain";

type ViewMode = "month" | "week";
type StatusFilter = "todos" | "agendada" | "realizada" | "nao_realizada" | "justificada";
type KpiKey = "total" | "agendadas" | "emAndamento" | "realizadas" | "naoRealizadas" | "saldoARealizar" | "justificadas";

interface CalendarDay {
  date: Date;
  iso: string;
  inCurrentMonth: boolean;
}

interface AdminTableFilters {
  interno_nome: string;
  data_audiencia: string;
  horario: string;
  vara_comarca: string;
  presidio_origem: string;
  tipo_audiencia: string;
  link_whatsapp: string;
}

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "todos", label: "Todos" },
  { value: "agendada", label: "Agendadas" },
  { value: "realizada", label: "Realizadas" },
  { value: "nao_realizada", label: "Nao Realizadas" },
  { value: "justificada", label: "Justificadas" },
];
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, "0"));
const IMMINENT_NOTICE_MS = 5000;
const ALERT_NOTICE_MS = 3000;
const EMPTY_ADMIN_TABLE_FILTERS: AdminTableFilters = {
  interno_nome: "",
  data_audiencia: "",
  horario: "",
  vara_comarca: "",
  presidio_origem: "",
  tipo_audiencia: "",
  link_whatsapp: "",
};

function App() {
  const [auth, setAuth] = useState(isAuthenticated());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [usuario, setUsuario] = useState<UsuarioResumo | null>(null);
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nowMarker, setNowMarker] = useState<Date>(new Date());
  const [dismissImminentNotice, setDismissImminentNotice] = useState(false);
  const [activeKpi, setActiveKpi] = useState<KpiKey | null>(null);
  const [overflowDayModal, setOverflowDayModal] = useState<string | null>(null);
  const [adminPanelCollapsed, setAdminPanelCollapsed] = useState(false);
  const [adminMenuCollapsed, setAdminMenuCollapsed] = useState(false);
  const [activeAdminMenu, setActiveAdminMenu] = useState<"varas" | "unidade" | "grupo" | "usuario" | "interno" | "tipo_audiencia" | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [baseDate, setBaseDate] = useState<Date>(new Date());
  const [selectedDay, setSelectedDay] = useState(formatDateISO(new Date()));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [unidadeFilter, setUnidadeFilter] = useState<number | "todas">("todas");
  const [adminTableFilters, setAdminTableFilters] = useState<AdminTableFilters>(EMPTY_ADMIN_TABLE_FILTERS);

  const [audiencias, setAudiencias] = useState<Audiencia[]>([]);
  const [unidades, setUnidades] = useState<UnidadePenal[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [internos, setInternos] = useState<Interno[]>([]);
  const [historico, setHistorico] = useState<HistoricoAudiencia[]>([]);
  const [modalAudiencia, setModalAudiencia] = useState<Audiencia | null>(null);
  const [statusModal, setStatusModal] = useState<"REALIZADA" | "NAO_REALIZADA">("REALIZADA");
  const [obsModal, setObsModal] = useState("");
  const [arquivoModal, setArquivoModal] = useState<File | null>(null);
  const [arquivoCadastroAudiencia, setArquivoCadastroAudiencia] = useState<File | null>(null);
  const [loadingHistorico, setLoadingHistorico] = useState(false);

  const [xlsxFile, setXlsxFile] = useState<File | null>(null);
  const [jsonInternoFile, setJsonInternoFile] = useState<File | null>(null);
  const [varaBusca, setVaraBusca] = useState("");
  const [varaSugestoes, setVaraSugestoes] = useState<VaraComarca[]>([]);
  const [presidioSugestoes, setPresidioSugestoes] = useState<PresidioOption[]>([]);
  const [tipoAudienciaSugestoes, setTipoAudienciaSugestoes] = useState<TipoAudiencia[]>([]);
  const [internoBusca, setInternoBusca] = useState("");
  const [internoSugestoes, setInternoSugestoes] = useState<InternoOption[]>([]);
  const [formTipoAudiencia, setFormTipoAudiencia] = useState({ descricao: "" });
  const [formVaraComarca, setFormVaraComarca] = useState({
    nome: "",
    comarca: "",
    entrancia: "",
    competencia: "",
  });

  const [formUnidade, setFormUnidade] = useState({ nome_unidade: "", sigla: "" });
  const [formGrupo, setFormGrupo] = useState<{ nome_grupo: string; nivel_acesso: "UNIDADE" | "ADMIN_GLOBAL"; id_unidade: number | null }>({
    nome_grupo: "",
    nivel_acesso: "UNIDADE",
    id_unidade: null,
  });
  const [formUsuario, setFormUsuario] = useState({ nome: "", email: "", password: "", id_grupo: 0 });
  const [formInterno, setFormInterno] = useState<{ nome_completo: string; id_unidade: number; status: "ATIVO" | "INATIVO" }>({
    nome_completo: "",
    id_unidade: 0,
    status: "ATIVO",
  });
  const [formAudiencia, setFormAudiencia] = useState({
    id_interno: 0,
    id_vara_comarca: 0,
    data_audiencia: formatDateISO(new Date()),
    horario: "09:00",
    presidio_origem: "",
    tipo_audiencia: "",
    link_whatsapp: "",
    status_realizacao: null as boolean | null,
    observacoes: "",
  });

  const calendarDays = useMemo(() => {
    if (viewMode === "month") {
      return buildMonthCalendar(baseDate);
    }
    return buildWeekCalendar(parseDateISO(selectedDay));
  }, [baseDate, viewMode, selectedDay]);

  const range = useMemo(() => {
    const first = calendarDays[0]?.iso;
    const last = calendarDays[calendarDays.length - 1]?.iso;
    return { first, last };
  }, [calendarDays]);
  const isAdminTableView = Boolean(usuario?.is_admin_global);

  const audienciasPorDia = useMemo(() => {
    const map = new Map<string, Audiencia[]>();
    for (const item of audiencias) {
      const list = map.get(item.data_audiencia) ?? [];
      list.push(item);
      list.sort((a, b) => a.horario.localeCompare(b.horario));
      map.set(item.data_audiencia, list);
    }
    return map;
  }, [audiencias]);

  const agendaDia = useMemo(() => audienciasPorDia.get(selectedDay) ?? [], [audienciasPorDia, selectedDay]);
  const overflowDayItems = useMemo(() => {
    if (!overflowDayModal) {
      return [];
    }
    return audienciasPorDia.get(overflowDayModal) ?? [];
  }, [audienciasPorDia, overflowDayModal]);
  const canUploadComprovante = Boolean(usuario?.is_admin_global);
  const audienciasOrdenadas = useMemo(
    () =>
      [...audiencias].sort((a, b) => {
        const compareDate = b.data_audiencia.localeCompare(a.data_audiencia);
        if (compareDate !== 0) {
          return compareDate;
        }
        return b.horario.localeCompare(a.horario);
      }),
    [audiencias]
  );
  const adminTableAudiencias = useMemo(
    () =>
      audienciasOrdenadas.filter((item) => {
        const varaComarca = formatVaraComarca(item.vara_nome, item.comarca);
        return (
          matchesFilter(item.interno_nome, adminTableFilters.interno_nome) &&
          matchesFilter(item.data_audiencia, adminTableFilters.data_audiencia) &&
          matchesFilter(item.horario.slice(0, 5), adminTableFilters.horario) &&
          matchesFilter(varaComarca, adminTableFilters.vara_comarca) &&
          matchesFilter(item.presidio_origem, adminTableFilters.presidio_origem) &&
          matchesFilter(item.tipo_audiencia, adminTableFilters.tipo_audiencia) &&
          matchesFilter(item.link_whatsapp, adminTableFilters.link_whatsapp)
        );
      }),
    [adminTableFilters, audienciasOrdenadas]
  );
  const horarioSelecionado = useMemo(() => {
    const [hora = "09", minuto = "00"] = formAudiencia.horario.split(":");
    return {
      hora: HOUR_OPTIONS.includes(hora) ? hora : "09",
      minuto: MINUTE_OPTIONS.includes(minuto) ? minuto : "00",
    };
  }, [formAudiencia.horario]);
  const audienciasImminentes = useMemo(
    () => audiencias.filter((item) => isImminentAudiencia(item, nowMarker)),
    [audiencias, nowMarker]
  );
  const dashboardMetrics = useMemo(() => {
    const agendadas = audiencias.filter((item) => item.status_realizacao === null).length;
    const emAndamento = audiencias.filter((item) => item.status_realizacao === null && item.em_andamento).length;
    const realizadas = audiencias.filter((item) => item.status_realizacao === true).length;
    const naoRealizadas = audiencias.filter((item) => item.status_realizacao === false).length;
    const justificadas = audiencias.filter((item) => item.justificada).length;
    return {
      total: audiencias.length,
      agendadas,
      emAndamento,
      realizadas,
      naoRealizadas,
      justificadas,
      saldoARealizar: agendadas + naoRealizadas,
    };
  }, [audiencias]);
  const kpiCollections = useMemo(
    () => ({
      total: audiencias,
      agendadas: audiencias.filter((item) => item.status_realizacao === null),
      emAndamento: audiencias.filter((item) => item.status_realizacao === null && item.em_andamento),
      realizadas: audiencias.filter((item) => item.status_realizacao === true),
      naoRealizadas: audiencias.filter((item) => item.status_realizacao === false),
      saldoARealizar: audiencias.filter((item) => item.status_realizacao !== true),
      justificadas: audiencias.filter((item) => item.justificada),
    }),
    [audiencias]
  );
  const kpiInfo = useMemo<Record<KpiKey, { title: string; count: number; items: Audiencia[] }>>(
    () => ({
      total: { title: "Audiencias Totais", count: dashboardMetrics.total, items: kpiCollections.total },
      agendadas: { title: "Agendadas", count: dashboardMetrics.agendadas, items: kpiCollections.agendadas },
      emAndamento: { title: "Em Andamento", count: dashboardMetrics.emAndamento, items: kpiCollections.emAndamento },
      realizadas: { title: "Realizadas", count: dashboardMetrics.realizadas, items: kpiCollections.realizadas },
      naoRealizadas: { title: "Nao Realizadas", count: dashboardMetrics.naoRealizadas, items: kpiCollections.naoRealizadas },
      saldoARealizar: { title: "Saldo a Realizar", count: dashboardMetrics.saldoARealizar, items: kpiCollections.saldoARealizar },
      justificadas: { title: "Justificadas", count: dashboardMetrics.justificadas, items: kpiCollections.justificadas },
    }),
    [dashboardMetrics, kpiCollections]
  );
  const imminentSignature = useMemo(
    () => audienciasImminentes.map((item) => item.id_audiencia).sort((a, b) => a - b).join(","),
    [audienciasImminentes]
  );
  const appAlert = useMemo(() => {
    if (erro) {
      return { type: "error" as const, message: erro };
    }
    if (info) {
      return { type: "success" as const, message: info };
    }
    return null;
  }, [erro, info]);
  const appAlertKey = appAlert ? `${appAlert.type}:${appAlert.message}` : "";

  useEffect(() => {
    if (!auth) {
      return;
    }
    void loadCurrentUser();
  }, [auth]);

  useEffect(() => {
    if (!auth || !usuario || (!isAdminTableView && (!range.first || !range.last))) {
      return;
    }
    void loadAudiencias();
  }, [auth, usuario, isAdminTableView, range, statusFilter, unidadeFilter]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMarker(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (imminentSignature) {
      setDismissImminentNotice(false);
    }
  }, [imminentSignature]);

  useEffect(() => {
    if (!imminentSignature) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDismissImminentNotice(true);
    }, IMMINENT_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [imminentSignature]);

  useEffect(() => {
    if (!appAlert) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (appAlert.type === "error") {
        setErro("");
      } else {
        setInfo("");
      }
    }, ALERT_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [appAlert, appAlertKey]);

  useEffect(() => {
    if (!usuario?.is_admin_global) {
      return;
    }
    const q = varaBusca.trim();
    if (q.length < 2) {
      setVaraSugestoes([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void autocompleteVarasComarcas(q)
        .then(setVaraSugestoes)
        .catch(() => setVaraSugestoes([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [varaBusca, usuario?.is_admin_global]);

  useEffect(() => {
    if (!usuario?.is_admin_global) {
      return;
    }
    const q = formAudiencia.presidio_origem.trim();
    if (q.length < 1) {
      setPresidioSugestoes([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void autocompletePresidioOrigem(q)
        .then(setPresidioSugestoes)
        .catch(() => setPresidioSugestoes([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [formAudiencia.presidio_origem, usuario?.is_admin_global]);

  useEffect(() => {
    const q = formAudiencia.tipo_audiencia.trim();
    if (q.length < 1) {
      setTipoAudienciaSugestoes([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void autocompleteTiposAudiencia(q)
        .then(setTipoAudienciaSugestoes)
        .catch(() => setTipoAudienciaSugestoes([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [formAudiencia.tipo_audiencia]);

  useEffect(() => {
    const q = internoBusca.trim();
    if (q.length < 2) {
      setInternoSugestoes([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void autocompleteInternos(q)
        .then(setInternoSugestoes)
        .catch(() => setInternoSugestoes([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [internoBusca]);

  async function loadCurrentUser() {
    setErro("");
    setLoading(true);
    try {
      const me = await obterUsuarioAtual();
      setUsuario(me);
      await loadBaseData(me.is_admin_global);
      if (!me.is_admin_global && me.id_unidade) {
        setUnidadeFilter(me.id_unidade);
      }
    } catch (error) {
      logout();
      setAuth(false);
      setUsuario(null);
      setErro(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function loadBaseData(admin: boolean) {
    const unidadesData = await listarUnidades();
    setUnidades(unidadesData);
    if (admin) {
      const [gruposData, internosData] = await Promise.all([listarGrupos(), listarInternos()]);
      setGrupos(gruposData);
      setInternos(internosData);
    }
  }

  async function loadAudiencias() {
    if (!isAdminTableView && (!range.first || !range.last)) {
      return;
    }
    setErro("");
    setLoading(true);
    try {
      const params: { data_inicio?: string; data_fim?: string; status_realizacao?: "true" | "false" | "null"; id_unidade?: number } = {};
      if (!isAdminTableView) {
        params.data_inicio = range.first;
        params.data_fim = range.last;
      }
      if (statusFilter === "realizada") {
        params.status_realizacao = "true";
      }
      if (statusFilter === "agendada") {
        params.status_realizacao = "null";
      }
      if (statusFilter === "nao_realizada" || statusFilter === "justificada") {
        params.status_realizacao = "false";
      }
      if (unidadeFilter !== "todas") {
        params.id_unidade = unidadeFilter;
      }

      const data = await listarAudiencias(params);
      const result = statusFilter === "justificada" ? data.filter((item) => item.justificada) : data;
      setAudiencias(result);
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setLoading(true);
    try {
      const me = await login(email, password);
      setAuth(true);
      setUsuario(me);
      setEmail("");
      setPassword("");
      setAdminTableFilters(EMPTY_ADMIN_TABLE_FILTERS);
      await loadBaseData(me.is_admin_global);
      if (!me.is_admin_global && me.id_unidade) {
        setUnidadeFilter(me.id_unidade);
      }
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    logout();
    setAuth(false);
    setUsuario(null);
    setAudiencias([]);
    setModalAudiencia(null);
    setHistorico([]);
    setErro("");
    setInfo("");
    setAdminTableFilters(EMPTY_ADMIN_TABLE_FILTERS);
  }
  function movePeriod(step: -1 | 1) {
    if (viewMode === "month") {
      setBaseDate(new Date(baseDate.getFullYear(), baseDate.getMonth() + step, 1));
      return;
    }
    const next = addDays(parseDateISO(selectedDay), step * 7);
    setSelectedDay(formatDateISO(next));
    setBaseDate(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  function goToToday() {
    const today = new Date();
    setBaseDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDay(formatDateISO(today));
  }

  function updateAdminTableFilter<K extends keyof AdminTableFilters>(field: K, value: AdminTableFilters[K]) {
    setAdminTableFilters((prev) => ({ ...prev, [field]: value }));
  }

  async function openAudienciaModal(audiencia: Audiencia) {
    setModalAudiencia(audiencia);
    setStatusModal(audiencia.status_realizacao === false ? "NAO_REALIZADA" : "REALIZADA");
    setObsModal(audiencia.observacoes ?? "");
    setArquivoModal(null);
    setLoadingHistorico(true);
    try {
      const data = await obterHistoricoAudiencia(audiencia.id_audiencia);
      setHistorico(data);
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setLoadingHistorico(false);
    }
  }

  function closeModal() {
    setModalAudiencia(null);
    setHistorico([]);
    setArquivoModal(null);
  }

  function updateAudienciaCache(updated: Audiencia) {
    setAudiencias((prev) => prev.map((item) => (item.id_audiencia === updated.id_audiencia ? updated : item)));
  }

  async function handleSaveStatus() {
    if (!modalAudiencia) {
      return;
    }
    if (statusModal === "NAO_REALIZADA" && !obsModal.trim()) {
      setErro("Observacoes sao obrigatorias quando a audiencia nao foi realizada.");
      return;
    }
    setErro("");
    setInfo("");
    setSaving(true);
    try {
      const updated = await atualizarStatusAudiencia(modalAudiencia.id_audiencia, {
        status_realizacao: statusModal === "REALIZADA",
        observacoes: obsModal,
      });
      updateAudienciaCache(updated);
      setModalAudiencia(updated);
      setHistorico(await obterHistoricoAudiencia(updated.id_audiencia));
      setInfo("Status atualizado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadComprovante() {
    if (!modalAudiencia || !arquivoModal) {
      setErro("Selecione um arquivo para upload.");
      return;
    }
    setErro("");
    setInfo("");
    setSaving(true);
    try {
      const updated = await uploadComprovanteAudiencia(modalAudiencia.id_audiencia, arquivoModal);
      updateAudienciaCache(updated);
      setModalAudiencia(updated);
      setArquivoModal(null);
      setHistorico(await obterHistoricoAudiencia(updated.id_audiencia));
      setInfo("Comprovante anexado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleVisualizarComprovante() {
    if (!modalAudiencia || !modalAudiencia.comprovante_url) {
      return;
    }
    try {
      const { blob } = await baixarComprovanteAudiencia(modalAudiencia.id_audiencia);
      const url = window.URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (error) {
      setErro(getErrorMessage(error));
    }
  }

  async function handleAbrirLinkReuniao(audiencia: Audiencia, event?: MouseEvent<HTMLElement>) {
    event?.stopPropagation();
    if (!audiencia.link_whatsapp) {
      return;
    }
    window.open(audiencia.link_whatsapp, "_blank", "noopener,noreferrer");
    try {
      const updated = await iniciarAndamentoAudiencia(audiencia.id_audiencia);
      updateAudienciaCache(updated);
      if (modalAudiencia?.id_audiencia === updated.id_audiencia) {
        setModalAudiencia(updated);
      }
    } catch {
      // O objetivo principal e abrir a reuniao; falha ao marcar andamento nao bloqueia abertura.
    }
  }

  async function handleImportXlsx(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!xlsxFile) {
      setErro("Selecione um XLSX.");
      return;
    }
    setErro("");
    setInfo("");
    setSaving(true);
    try {
      const result = await importarVarasComarcasXlsx(xlsxFile);
      setInfo(`Importacao concluida: ${result.criadas} criadas, ${result.ignoradas} ignoradas.`);
      setXlsxFile(null);
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUnidade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      await criarUnidade(formUnidade);
      setFormUnidade({ nome_unidade: "", sigla: "" });
      await loadBaseData(true);
      setInfo("Unidade criada.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateGrupo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      await criarGrupo(formGrupo);
      setFormGrupo({ nome_grupo: "", nivel_acesso: "UNIDADE", id_unidade: null });
      await loadBaseData(true);
      setInfo("Grupo criado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUsuario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formUsuario.id_grupo) {
      setErro("Selecione o grupo do usuario.");
      return;
    }
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      await criarUsuario({ ...formUsuario, is_active: true });
      setFormUsuario({ nome: "", email: "", password: "", id_grupo: 0 });
      setInfo("Usuario criado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateInterno(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formInterno.id_unidade) {
      setErro("Selecione a unidade do interno.");
      return;
    }
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      await criarInterno(formInterno);
      setFormInterno((prev) => ({ ...prev, nome_completo: "" }));
      await loadBaseData(true);
      setInfo("Interno criado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTipoAudiencia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formTipoAudiencia.descricao.trim()) {
      setErro("Informe a descricao do tipo de audiencia.");
      return;
    }
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      await criarTipoAudiencia(formTipoAudiencia);
      setFormTipoAudiencia({ descricao: "" });
      setInfo("Tipo de audiencia criado.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateVaraComarca(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      const created = await criarVaraComarca({
        nome: formVaraComarca.nome.trim(),
        comarca: formVaraComarca.comarca.trim(),
        entrancia: formVaraComarca.entrancia.trim(),
        competencia: formVaraComarca.competencia.trim(),
      });
      setFormVaraComarca({ nome: "", comarca: "", entrancia: "", competencia: "" });
      setVaraBusca(formatVaraComarca(created.nome, created.comarca));
      setFormAudiencia((prev) => ({ ...prev, id_vara_comarca: created.id_vara_comarca }));
      setInfo("Vara/Comarca criada.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleImportInternosJson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!jsonInternoFile) {
      setErro("Selecione um arquivo JSON.");
      return;
    }
    setErro("");
    setInfo("");
    setSaving(true);
    try {
      const result = await importarInternosJson(jsonInternoFile);
      let msg = `Importacao concluida: ${result.criados} criados, ${result.ignorados} ignorados.`;
      if (result.erros && result.erros.length > 0) {
        msg += ` Erros: ${result.erros.slice(0, 5).join("; ")}`;
      }
      setInfo(msg);
      setJsonInternoFile(null);
      await loadBaseData(true);
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAudiencia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formAudiencia.id_interno || !formAudiencia.id_vara_comarca) {
      setErro("Selecione interno e vara/comarca.");
      return;
    }
    setSaving(true);
    setErro("");
    setInfo("");
    try {
      const created = await criarAudiencia(formAudiencia);
      if (arquivoCadastroAudiencia) {
        await uploadComprovanteAudiencia(created.id_audiencia, arquivoCadastroAudiencia);
      }
      await loadAudiencias();
      setFormAudiencia((prev) => ({
        ...prev,
        presidio_origem: "",
        tipo_audiencia: "",
        link_whatsapp: "",
      }));
      setArquivoCadastroAudiencia(null);
      setPresidioSugestoes([]);
      setTipoAudienciaSugestoes([]);
      setInternoBusca("");
      setInternoSugestoes([]);
      setInfo(arquivoCadastroAudiencia ? "Audiencia criada com comprovante." : "Audiencia criada.");
    } catch (error) {
      setErro(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function handleHorarioChange(part: "hora" | "minuto", value: string) {
    setFormAudiencia((prev) => {
      const [horaAtual = "09", minutoAtual = "00"] = prev.horario.split(":");
      const hora = part === "hora" ? value : (HOUR_OPTIONS.includes(horaAtual) ? horaAtual : "09");
      const minuto = part === "minuto" ? value : (MINUTE_OPTIONS.includes(minutoAtual) ? minutoAtual : "00");
      return { ...prev, horario: `${hora}:${minuto}` };
    });
  }

  if (!auth) {
    return (
      <>
        {appAlert && (
          <aside className={`flash-toast ${appAlert.type}`} role="alert" aria-live="assertive" key={appAlertKey}>
            <div>
              <strong>{appAlert.type === "error" ? "Atencao" : "Sucesso"}</strong>
              <p>{appAlert.message}</p>
            </div>
            <button className="toast-close" type="button" aria-label="Fechar aviso" onClick={() => (appAlert.type === "error" ? setErro("") : setInfo(""))}>
              X
            </button>
            <div className="flash-progress" style={{ animationDuration: `${ALERT_NOTICE_MS}ms` }} />
          </aside>
        )}
        <main className="auth-layout">
          <section className="auth-card">
            <h1>Sistema de Gestao de Audiencias</h1>
            <p>Login por JWT (e-mail/senha).</p>
            <form className="form-stack" onSubmit={handleLogin}>
              <input placeholder="E-mail" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <input
                type="password"
                placeholder="Senha"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button type="submit" disabled={loading}>{loading ? "Entrando..." : "Entrar"}</button>
            </form>
          </section>
        </main>
      </>
    );
  }

  return (
    <main className="app-layout">
      {appAlert && (
        <aside className={`flash-toast ${appAlert.type}`} role="alert" aria-live="assertive" key={appAlertKey}>
          <div>
            <strong>{appAlert.type === "error" ? "Atencao" : "Sucesso"}</strong>
            <p>{appAlert.message}</p>
          </div>
          <button className="toast-close" type="button" aria-label="Fechar aviso" onClick={() => (appAlert.type === "error" ? setErro("") : setInfo(""))}>
            X
          </button>
          <div className="flash-progress" style={{ animationDuration: `${ALERT_NOTICE_MS}ms` }} />
        </aside>
      )}
      <header className="topbar">
        <div>
          <h1>Dashboard de Audiencias</h1>
          <p>{usuario?.nome} | {usuario?.is_admin_global ? "Administrador Global" : "Usuario de Unidade"}</p>
        </div>
        <button className="ghost" type="button" onClick={handleLogout}>Sair</button>
      </header>

      {audienciasImminentes.length > 0 && !dismissImminentNotice && (
        <aside className="imminent-toast" role="alert" aria-live="assertive" key={imminentSignature}>
          <div>
            <strong>Voce possui audiencias em 30 minutos</strong>
            <p>
              {audienciasImminentes.length} {audienciasImminentes.length === 1 ? "audiencia proxima" : "audiencias proximas"}.
            </p>
          </div>
          <button className="toast-close" type="button" aria-label="Fechar aviso" onClick={() => setDismissImminentNotice(true)}>
            X
          </button>
          <div className="imminent-progress" />
        </aside>
      )}

      {usuario?.is_admin_global && (
        <section className="admin-menu-panel">
          <h2 className="panel-header collapsible-header">
            <button
              type="button"
              className="panel-toggle"
              onClick={() => setAdminMenuCollapsed((prev) => !prev)}
              aria-expanded={!adminMenuCollapsed}
            >
              <span>Painel Admin Global</span>
              <span className={`panel-arrow ${adminMenuCollapsed ? "collapsed" : ""}`}>?</span>
            </button>
          </h2>
          {!adminMenuCollapsed && (<>
          <nav className="admin-menu-nav">
             <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "varas" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "varas" ? null : "varas")}
            >
             ?? Importar Varas/Comarcas
            </button>
            <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "unidade" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "unidade" ? null : "unidade")}
            > 
              ?? Nova Unidade
            </button>
            <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "grupo" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "grupo" ? null : "grupo")}
            >
              ?? Novo Grupo
            </button>
            <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "usuario" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "usuario" ? null : "usuario")}
            >
              ?? Novo Usuario
            </button>
            <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "interno" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "interno" ? null : "interno")}
            >
              ?? Novo Interno
            </button>
            <button 
              type="button" 
              className={`menu-btn ${activeAdminMenu === "tipo_audiencia" ? "active" : ""}`}
              onClick={() => setActiveAdminMenu(activeAdminMenu === "tipo_audiencia" ? null : "tipo_audiencia")}
            >
              ?? Tipo Audiencia
            </button>
          </nav>

          <div className="admin-menu-content">
              {!activeAdminMenu}
              {activeAdminMenu === "varas" && (<>
                <form className="admin-form" onSubmit={handleImportXlsx}>
                  <h3>Importar Varas/Comarcas (XLSX)</h3>
                  <p className="muted">Modelo: Nome, COMARCA, ENTRANCIA, COMPETENCIA. Somente Nome e obrigatorio.</p>
                  <input type="file" accept=".xlsx" onChange={(event) => setXlsxFile(event.target.files?.[0] ?? null)} />
                  <button type="submit" disabled={saving}>Importar</button>
                </form>
                <form className="admin-form" onSubmit={handleCreateVaraComarca} style={{ marginTop: "1rem" }}>
                  <h3>Nova Vara/Comarca</h3>
                  <input
                    placeholder="Nome da vara"
                    value={formVaraComarca.nome}
                    onChange={(event) => setFormVaraComarca((prev) => ({ ...prev, nome: event.target.value }))}
                    required
                  />
                  <input
                    placeholder="Comarca"
                    value={formVaraComarca.comarca}
                    onChange={(event) => setFormVaraComarca((prev) => ({ ...prev, comarca: event.target.value }))}
                  />
                  <input
                    placeholder="Entrancia"
                    value={formVaraComarca.entrancia}
                    onChange={(event) => setFormVaraComarca((prev) => ({ ...prev, entrancia: event.target.value }))}
                  />
                  <input
                    placeholder="Competencia"
                    value={formVaraComarca.competencia}
                    onChange={(event) => setFormVaraComarca((prev) => ({ ...prev, competencia: event.target.value }))}
                  />
                  <button type="submit" disabled={saving}>Criar Vara/Comarca</button>
                </form>
              </>)}

              {activeAdminMenu === "unidade" && (
                <form className="admin-form" onSubmit={handleCreateUnidade}>
                  <h3>Nova Unidade</h3>
                  <input placeholder="Nome da unidade" value={formUnidade.nome_unidade} onChange={(event) => setFormUnidade((prev) => ({ ...prev, nome_unidade: event.target.value }))} required />
                  <input placeholder="Sigla" value={formUnidade.sigla} onChange={(event) => setFormUnidade((prev) => ({ ...prev, sigla: event.target.value }))} required />
                  <button type="submit" disabled={saving}>Criar Unidade</button>
                </form>
              )}

              {activeAdminMenu === "grupo" && (
                <form className="admin-form" onSubmit={handleCreateGrupo}>
                  <h3>Novo Grupo</h3>
                  <input placeholder="Nome do grupo" value={formGrupo.nome_grupo} onChange={(event) => setFormGrupo((prev) => ({ ...prev, nome_grupo: event.target.value }))} required />
                  <select value={formGrupo.nivel_acesso} onChange={(event) => setFormGrupo((prev) => ({ ...prev, nivel_acesso: event.target.value as "UNIDADE" | "ADMIN_GLOBAL" }))}>
                    <option value="UNIDADE">Unidade Penal</option>
                    <option value="ADMIN_GLOBAL">Administrador Global</option>
                  </select>
                  <select
                    value={formGrupo.id_unidade ?? ""}
                    onChange={(event) => setFormGrupo((prev) => ({ ...prev, id_unidade: event.target.value ? Number(event.target.value) : null }))}
                    disabled={formGrupo.nivel_acesso === "ADMIN_GLOBAL"}
                    required={formGrupo.nivel_acesso === "UNIDADE"}
                  >
                    <option value="">Selecione unidade</option>
                    {unidades.map((u) => (
                      <option key={u.id_unidade} value={u.id_unidade}>{u.sigla}</option>
                    ))}
                  </select>
                  <button type="submit" disabled={saving}>Criar Grupo</button>
                </form>
              )}

              {activeAdminMenu === "usuario" && (
                <form className="admin-form" onSubmit={handleCreateUsuario}>
                  <h3>Novo Usuario</h3>
                  <input placeholder="Nome" value={formUsuario.nome} onChange={(event) => setFormUsuario((prev) => ({ ...prev, nome: event.target.value }))} required />
                  <input placeholder="Email" value={formUsuario.email} onChange={(event) => setFormUsuario((prev) => ({ ...prev, email: event.target.value }))} required />
                  <input type="password" placeholder="Senha" value={formUsuario.password} onChange={(event) => setFormUsuario((prev) => ({ ...prev, password: event.target.value }))} required />
                  <select value={formUsuario.id_grupo || ""} onChange={(event) => setFormUsuario((prev) => ({ ...prev, id_grupo: Number(event.target.value) }))} required>
                    <option value="">Selecione grupo</option>
                    {grupos.map((g) => (
                      <option key={g.id_grupo} value={g.id_grupo}>{g.nome_grupo}</option>
                    ))}
                  </select>
                  <button type="submit" disabled={saving}>Criar Usuario</button>
                </form>
              )}

              {activeAdminMenu === "interno" && (<>
                <form className="admin-form" onSubmit={handleCreateInterno}>
                  <h3>Novo Interno</h3>
                  <input placeholder="Nome completo" value={formInterno.nome_completo} onChange={(event) => setFormInterno((prev) => ({ ...prev, nome_completo: event.target.value }))} required />
                  <select value={formInterno.id_unidade || ""} onChange={(event) => setFormInterno((prev) => ({ ...prev, id_unidade: Number(event.target.value) }))} required>
                    <option value="">Selecione unidade</option>
                    {unidades.map((u) => (
                      <option key={u.id_unidade} value={u.id_unidade}>{u.sigla}</option>
                    ))}
                  </select>
                  <select value={formInterno.status} onChange={(event) => setFormInterno((prev) => ({ ...prev, status: event.target.value as "ATIVO" | "INATIVO" }))}>
                    <option value="ATIVO">Ativo</option>
                    <option value="INATIVO">Inativo</option>
                  </select>
                  <button type="submit" disabled={saving}>Criar Interno</button>
                </form>
                <form className="admin-form" onSubmit={handleImportInternosJson} style={{ marginTop: "1rem" }}>
                  <h3>Importar Internos (JSON)</h3>
                  <input type="file" accept=".json" onChange={(event) => setJsonInternoFile(event.target.files?.[0] ?? null)} />
                  <button type="submit" disabled={saving}>Importar</button>
                </form>
              </>)}

              {activeAdminMenu === "tipo_audiencia" && (
                <form className="admin-form" onSubmit={handleCreateTipoAudiencia}>
                  <h3>Novo Tipo de Audiencia</h3>
                  <input placeholder="Descricao do tipo" value={formTipoAudiencia.descricao} onChange={(event) => setFormTipoAudiencia((prev) => ({ ...prev, descricao: event.target.value }))} required />
                  <button type="submit" disabled={saving}>Criar Tipo</button>
                </form>
              )}

          </div>
          </>)}
        </section>
      )}

      {usuario?.is_admin_global && (
      <section className="admin-panel">
        <h2 className="panel-header collapsible-header">
          <button
            type="button"
            className="panel-toggle"
            onClick={() => setAdminPanelCollapsed((prev) => !prev)}
            aria-expanded={!adminPanelCollapsed}
            aria-controls="admin-panel-content"
          >
            <span>Nova Audi�ncia</span>
            <span className={`panel-arrow ${adminPanelCollapsed ? "collapsed" : ""}`}>?</span>
          </button>
        </h2>
        {!adminPanelCollapsed && (
          <div id="admin-panel-content" className="admin-grid">
            <form className="admin-card audience-form" onSubmit={handleCreateAudiencia}>
              <h3>Nova Audiencia</h3>
              <input placeholder="Buscar interno" value={internoBusca} onChange={(event) => { setInternoBusca(event.target.value); setFormAudiencia((prev) => ({ ...prev, id_interno: 0 })); }} required />
              {internoSugestoes.length > 0 && (
                <div className="autocomplete">
                  {internoSugestoes.map((item) => (
                    <button
                      key={item.id_interno}
                      type="button"
                      onClick={() => {
                        setInternoBusca(item.label);
                        setFormAudiencia((prev) => ({ ...prev, id_interno: item.id_interno }));
                        setInternoSugestoes([]);
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
              <input placeholder="Buscar vara/comarca" value={varaBusca} onChange={(event) => setVaraBusca(event.target.value)} required />
              {varaSugestoes.length > 0 && (
                <div className="autocomplete">
                  {varaSugestoes.map((vara) => (
                    <button
                      key={vara.id_vara_comarca}
                      type="button"
                      onClick={() => {
                        setVaraBusca(formatVaraComarca(vara.nome, vara.comarca));
                        setFormAudiencia((prev) => ({ ...prev, id_vara_comarca: vara.id_vara_comarca }));
                        setVaraSugestoes([]);
                      }}
                    >
                      {formatVaraComarca(vara.nome, vara.comarca)}
                    </button>
                  ))}
                </div>
              )}
              <input type="date" value={formAudiencia.data_audiencia} onChange={(event) => setFormAudiencia((prev) => ({ ...prev, data_audiencia: event.target.value }))} required />
              <div className="time-picker" role="group" aria-label="Horario da audiencia">
                <span className="time-label">Horario</span>
                <select value={horarioSelecionado.hora} onChange={(event) => handleHorarioChange("hora", event.target.value)} required>
                  {HOUR_OPTIONS.map((hora) => (
                    <option key={hora} value={hora}>{hora}h</option>
                  ))}
                </select>
                <span className="time-separator">:</span>
                <select value={horarioSelecionado.minuto} onChange={(event) => handleHorarioChange("minuto", event.target.value)} required>
                  {MINUTE_OPTIONS.map((minuto) => (
                    <option key={minuto} value={minuto}>{minuto}m</option>
                  ))}
                </select>
              </div>
              <input placeholder="Presidio origem" value={formAudiencia.presidio_origem} onChange={(event) => setFormAudiencia((prev) => ({ ...prev, presidio_origem: event.target.value }))} required />
              {presidioSugestoes.length > 0 && (
                <div className="autocomplete">
                  {presidioSugestoes.map((presidio) => (
                    <button
                      key={presidio.id_unidade}
                      type="button"
                      onClick={() => {
                        setFormAudiencia((prev) => ({ ...prev, presidio_origem: presidio.label }));
                        setPresidioSugestoes([]);
                      }}
                    >
                      {presidio.label}
                    </button>
                  ))}
                </div>
              )}
              <input placeholder="Tipo de audiencia" value={formAudiencia.tipo_audiencia} onChange={(event) => setFormAudiencia((prev) => ({ ...prev, tipo_audiencia: event.target.value }))} required />
              {tipoAudienciaSugestoes.length > 0 && (
                <div className="autocomplete">
                  {tipoAudienciaSugestoes.map((tipo) => (
                    <button
                      key={tipo.id_tipo_audiencia}
                      type="button"
                      onClick={() => {
                        setFormAudiencia((prev) => ({ ...prev, tipo_audiencia: tipo.descricao }));
                        setTipoAudienciaSugestoes([]);
                      }}
                    >
                      {tipo.descricao}
                    </button>
                  ))}
                </div>
              )}
              <input placeholder="Link WhatsApp" value={formAudiencia.link_whatsapp} onChange={(event) => setFormAudiencia((prev) => ({ ...prev, link_whatsapp: event.target.value }))} />
              <label className="dropzone">
                <input type="file" accept=".pdf" onChange={(event) => setArquivoCadastroAudiencia(event.target.files?.[0] ?? null)} />
                <span>{arquivoCadastroAudiencia ? arquivoCadastroAudiencia.name : ""}</span>
              </label>
              <p className="muted">Ao cadastrar, a audiencia entra automaticamente como AGENDADA.</p>
              <button type="submit" disabled={saving}>Criar Audiencia</button>
            </form>
          </div>
        )}
      </section>
      )}
     {/* 
      <section className="toolbar">
        {!isAdminTableView ? (
          <>
            <div className="mode-switch">
              <button type="button" className={viewMode === "month" ? "active" : ""} onClick={() => setViewMode("month")}>Mensal</button>
              <button type="button" className={viewMode === "week" ? "active" : ""} onClick={() => setViewMode("week")}>Semanal</button>
            </div>
            <div className="period-controls">
              <button type="button" onClick={() => movePeriod(-1)}>{"<"}</button>
              <strong>{new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(baseDate)}</strong>
              <button type="button" onClick={() => movePeriod(1)}>{">"}</button>
            </div>
          </>
        ) : (
          <div className="table-toolbar-summary">
            <strong>Total listado: {adminTableAudiencias.length}</strong>
            <span className="muted">Ordem decrescente por data da audiencia</span>
          </div>
        )}
        <div className="filters">
          <label>
            Status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {usuario?.is_admin_global && (
            <label>
              Unidade
              <select
                value={unidadeFilter}
                onChange={(event) => setUnidadeFilter(event.target.value === "todas" ? "todas" : Number(event.target.value))}
              >
               <option value="todas">Todas</option>
                {unidades.map((u) => (
                  <option key={u.id_unidade} value={u.id_unidade}>{u.sigla} - {u.nome_unidade}</option>
                ))}
              </select>
            </label>
          )}
        </div> 
      </section>   */}
      <section className="kpi-panel">
        <header className="kpi-header">Producao do Servico</header>
        <div className="kpi-grid">
          <article className="kpi-card neutral" role="button" tabIndex={0} onClick={() => setActiveKpi("total")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("total")}>
            <span className="kpi-icon">?</span>
            <div>
              <p className="kpi-title">Audiencias Totais</p>
              <strong>{dashboardMetrics.total}</strong>
            </div>
          </article>
          <article className="kpi-card blue" role="button" tabIndex={0} onClick={() => setActiveKpi("agendadas")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("agendadas")}>
            <span className="kpi-icon">??</span>
            <div>
              <p className="kpi-title">Agendadas</p>
              <strong>{dashboardMetrics.agendadas}</strong>
            </div>
          </article>
          <article className="kpi-card teal" role="button" tabIndex={0} onClick={() => setActiveKpi("emAndamento")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("emAndamento")}>
            <span className="kpi-icon">{">>"}</span>
            <div>
              <p className="kpi-title">Em Andamento</p>
              <strong>{dashboardMetrics.emAndamento}</strong>
            </div>
          </article>
          <article className="kpi-card green" role="button" tabIndex={0} onClick={() => setActiveKpi("realizadas")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("realizadas")}>
            <span className="kpi-icon">?</span>
            <div>
              <p className="kpi-title">Realizadas</p>
              <strong>{dashboardMetrics.realizadas}</strong>
            </div>
          </article>
          <article className="kpi-card red" role="button" tabIndex={0} onClick={() => setActiveKpi("naoRealizadas")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("naoRealizadas")}>
            <span className="kpi-icon">?</span>
            <div>
              <p className="kpi-title">Nao Realizadas</p>
              <strong>{dashboardMetrics.naoRealizadas}</strong>
            </div>
          </article>
          <article className="kpi-card orange" role="button" tabIndex={0} onClick={() => setActiveKpi("saldoARealizar")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("saldoARealizar")}>
            <span className="kpi-icon">?</span>
            <div>
              <p className="kpi-title">Saldo a Realizar</p>
              <strong>{dashboardMetrics.saldoARealizar}</strong>
            </div>
          </article>
          <article className="kpi-card yellow" role="button" tabIndex={0} onClick={() => setActiveKpi("justificadas")} onKeyDown={(event) => event.key === "Enter" && setActiveKpi("justificadas")}>
            <span className="kpi-icon">?</span>
            <div>
              <p className="kpi-title">Justificadas</p>
              <strong>{dashboardMetrics.justificadas}</strong>
            </div>
          </article>
        </div>
      </section>

      {isAdminTableView ? (
        <>
          <section className="calendar-panel audience-table-panel">
            <div className="row-between table-panel-header">
              <div>
                <h2 className="panel-header">Balanco das Audiencias</h2>
                <p className="muted">Tabela exclusiva para administracao.</p>
              </div>
              {loading && <span className="muted">Carregando...</span>}
            </div>
            <div className="audience-table-filters">
              <label>
                Nome do preso
                <input value={adminTableFilters.interno_nome} onChange={(event) => updateAdminTableFilter("interno_nome", event.target.value)} placeholder="Filtrar por nome" />
              </label>
              <label>
                Data da audiencia
                <input type="date" value={adminTableFilters.data_audiencia} onChange={(event) => updateAdminTableFilter("data_audiencia", event.target.value)} />
              </label>
              <label>
                Horario
                <input value={adminTableFilters.horario} onChange={(event) => updateAdminTableFilter("horario", event.target.value)} placeholder="Ex.: 09:00" />
              </label>
              <label>
                Vara - Comarca
                <input value={adminTableFilters.vara_comarca} onChange={(event) => updateAdminTableFilter("vara_comarca", event.target.value)} placeholder="Filtrar vara/comarca" />
              </label>
              <label>
                Presidio
                <input value={adminTableFilters.presidio_origem} onChange={(event) => updateAdminTableFilter("presidio_origem", event.target.value)} placeholder="Filtrar presidio" />
              </label>
              <label>
                Tipo audiencia
                <input value={adminTableFilters.tipo_audiencia} onChange={(event) => updateAdminTableFilter("tipo_audiencia", event.target.value)} placeholder="Filtrar tipo" />
              </label>
              <label>
                Link ou WhatsApp
                <input value={adminTableFilters.link_whatsapp} onChange={(event) => updateAdminTableFilter("link_whatsapp", event.target.value)} placeholder="Filtrar link/WhatsApp" />
              </label>
            </div>
            <div className="audience-table-wrapper">
              <table className="audience-table">
                <thead>
                  <tr>
                    <th>NOME DO PRESO</th>
                    <th>DATA DA AUDIENCIA</th>
                    <th>HORARIO</th>
                    <th>VARA - COMARCA</th>
                    <th>PRESIDIO</th>
                    <th>TIPO AUDIENCIA</th>
                    <th>LINK OU WHATSAPP</th>
                  </tr>
                </thead>
                <tbody>
                  {adminTableAudiencias.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="table-empty">Nenhuma audiencia encontrada com os filtros aplicados.</td>
                    </tr>
                  ) : (
                    adminTableAudiencias.map((item) => (
                      <tr key={item.id_audiencia} onClick={() => void openAudienciaModal(item)}>
                        <td>{item.interno_nome}</td>
                        <td>{formatDateBR(item.data_audiencia)}</td>
                        <td>{item.horario.slice(0, 5)}</td>
                        <td>{formatVaraComarca(item.vara_nome, item.comarca)}</td>
                        <td>{item.presidio_origem}</td>
                        <td>{item.tipo_audiencia}</td>
                        <td>
                          {item.link_whatsapp ? (
                            <>
                              <a href={item.link_whatsapp} className="link-button" onClick={(event) => {
                                event.preventDefault();
                                void handleAbrirLinkReuniao(item, event);
                              }}>
                                {item.link_whatsapp}
                              </a>
                            </>
                          ) : (
                            <span className="muted">Nao informado</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="day-panel">
            <h2 className="panel-header">Agenda do Dia</h2>
            <div className="day-nav-controls">
              <button type="button" onClick={() => setSelectedDay(formatDateISO(addDays(parseDateISO(selectedDay), -1)))}>{"<"}</button>
              <strong>{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(parseDateISO(selectedDay))}</strong>
              <button type="button" onClick={() => setSelectedDay(formatDateISO(addDays(parseDateISO(selectedDay), 1)))}>{">"}</button>
              {loading && <span className="muted">Carregando...</span>}
            </div>
            {agendaDia.length === 0 ? (
              <p className="muted">Nenhuma audiencia neste dia.</p>
            ) : (
              <ul className="agenda-list">
                {agendaDia.map((item) => (
                  <li key={item.id_audiencia}>
                    <button className="agenda-card" type="button" onClick={() => void openAudienciaModal(item)}>
                      <div>
                        <strong>{item.interno_nome}</strong>
                        <p>{item.horario.slice(0, 5)} - {item.tipo_audiencia}</p>
                      </div>
                      <span className={`pill ${statusClass(item, nowMarker)}`}>{statusLabel(item)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="calendar-panel">
            <h2 className="panel-header">Balanco das Audiencias</h2>
            <div className="weekdays">{["seg", "ter", "qua", "qui", "sex", "sab", "dom"].map((dia) => <span key={dia}>{dia}</span>)}</div>
            <div className={`calendar-grid ${viewMode}`}>
              {calendarDays.map((day) => {
                const items = audienciasPorDia.get(day.iso) ?? [];
                return (
                  <article
                    key={day.iso}
                    className={`day-cell ${day.inCurrentMonth ? "" : "outside"} ${day.iso === selectedDay ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedDay(day.iso);
                      setOverflowDayModal(day.iso);
                    }}
                  >
                    <header>
                      <span>{day.date.getDate()}</span>
                      <small>{new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(day.date)}</small>
                    </header>
                    <div className="events">
                      {items.slice(0, 4).map((item) => (
                        <button key={item.id_audiencia} type="button" className={`event-tag ${statusClass(item, nowMarker)}`} onClick={(event) => {
                          event.stopPropagation();
                          void openAudienciaModal(item);
                        }}>
                          <span className="audiencia-id">#{item.id_audiencia}</span>
                          <strong>{item.interno_nome}</strong>
                          <span className="audiencia-time">{item.horario.slice(0, 5)}</span>
                        </button>
                      ))}
                      {items.length > 4 && (
                        <button
                          type="button"
                          className="more-events"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedDay(day.iso);
                            setOverflowDayModal(day.iso);
                          }}
                        >
                          Ver todas ({items.length})
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="day-panel">
            <h2 className="panel-header">Agenda do Dia</h2>
            <div className="day-nav-controls">
              <button type="button" onClick={() => setSelectedDay(formatDateISO(addDays(parseDateISO(selectedDay), -1)))}>{"<"}</button>
              <strong>{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(parseDateISO(selectedDay))}</strong>
              <button type="button" onClick={() => setSelectedDay(formatDateISO(addDays(parseDateISO(selectedDay), 1)))}>{">"}</button>
              {loading && <span className="muted">Carregando...</span>}
            </div>
            {agendaDia.length === 0 ? (
              <p className="muted">Nenhuma audiencia neste dia.</p>
            ) : (
              <ul className="agenda-list">
                {agendaDia.map((item) => (
                  <li key={item.id_audiencia}>
                    <button className="agenda-card" type="button" onClick={() => void openAudienciaModal(item)}>
                      <div>
                        <strong>{item.interno_nome}</strong>
                        <p>{item.horario.slice(0, 5)} - {item.tipo_audiencia}</p>
                      </div>
                      <span className={`pill ${statusClass(item, nowMarker)}`}>{statusLabel(item)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {!isAdminTableView && overflowDayModal && (
        <section className="modal-backdrop" role="dialog" aria-modal="true">
          <article className="modal kpi-modal day-table-modal">
            <header className="row-between">
              <div>
                <h3>Audiencias do Dia</h3>
                <p>
                  {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(parseDateISO(overflowDayModal))} - Total: {overflowDayItems.length}
                </p>
              </div>
              <button type="button" className="ghost" onClick={() => setOverflowDayModal(null)}>Fechar</button>
            </header>
            <div className="kpi-modal-body">
              <div className="audience-table-wrapper">
                <table className="audience-table">
                  <thead>
                    <tr>
                      <th>NOME DO PRESO</th>
                      <th>DATA DA AUDIENCIA</th>
                      <th>HORARIO</th>
                      <th>VARA - COMARCA</th>
                      <th>PRESIDIO</th>
                      <th>TIPO AUDIENCIA</th>
                      <th>LINK OU WHATSAPP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overflowDayItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="table-empty">Nenhuma audiencia para este dia.</td>
                      </tr>
                    ) : (
                      overflowDayItems.map((item) => (
                        <tr key={item.id_audiencia} onClick={() => void openAudienciaModal(item)}>
                          <td>{item.interno_nome}</td>
                          <td>{formatDateBR(item.data_audiencia)}</td>
                          <td>{item.horario.slice(0, 5)}</td>
                          <td>{formatVaraComarca(item.vara_nome, item.comarca)}</td>
                          <td>{item.presidio_origem}</td>
                          <td>{item.tipo_audiencia}</td>
                          <td>
                            {item.link_whatsapp ? (
                              <a href={item.link_whatsapp} className="link-button" onClick={(event) => {
                                event.preventDefault();
                                void handleAbrirLinkReuniao(item, event);
                              }}>
                                {item.link_whatsapp}
                              </a>
                            ) : (
                              <span className="muted">Nao informado</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </article>
        </section>
      )}

      {modalAudiencia && (
        <section className="modal-backdrop" role="dialog" aria-modal="true">
          <article className="modal">
            <header className="row-between">
              <div>
                <h3>Audiencia #{modalAudiencia.id_audiencia}</h3>
                <p>{modalAudiencia.interno_nome} - {modalAudiencia.unidade_nome}</p>
              </div>
              <button type="button" className="ghost" onClick={closeModal}>Fechar</button>
            </header>

            <div className="detail-grid">
              <p><strong>Data/Horario:</strong> {formatDateBR(modalAudiencia.data_audiencia)} as {modalAudiencia.horario.slice(0, 5)}</p>
              <p><strong>Vara/Comarca:</strong> {formatVaraComarca(modalAudiencia.vara_nome, modalAudiencia.comarca)}</p>
              <p><strong>Tipo:</strong> {modalAudiencia.tipo_audiencia}</p>
              {modalAudiencia.link_whatsapp ? (
                <p>
                  <strong>Link da reuniao:</strong>{" "}
                  <a href={modalAudiencia.link_whatsapp} target="_blank" rel="noreferrer" onClick={(event) => {
                    event.preventDefault();
                    void handleAbrirLinkReuniao(modalAudiencia, event);
                  }}>
                    {modalAudiencia.link_whatsapp}
                  </a>
                </p>
              ) : (
                <p><strong>Link da reuniao:</strong> Nao informado</p>
              )}
              <p><strong>Status:</strong> <span className={`pill ${statusClass(modalAudiencia, nowMarker)}`}>{statusLabel(modalAudiencia)}</span></p>
              {modalAudiencia.justificada && <p className="justificada">Selo: Justificada</p>}
              <p><strong>Observacoes:</strong> {modalAudiencia.observacoes || "Sem observacoes"}</p>
            </div>

            <div className="comprovante-box">
              <h4>Comprovante</h4>
              {modalAudiencia.comprovante_url ? (
                <div className="file-line">
                  <span>{modalAudiencia.comprovante_nome || "Documento anexado"}</span>
                  <button type="button" onClick={() => void handleVisualizarComprovante()}>Visualizar comprovante</button>
                </div>
              ) : (
                <p className="muted">Sem comprovante anexado.</p>
              )}
              {canUploadComprovante ? (
                <>
                  <label className="dropzone">
                    <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => setArquivoModal(event.target.files?.[0] ?? null)} />
                    <span>{arquivoModal ? arquivoModal.name : "Arraste ou selecione um arquivo (PDF/PNG/JPG, max 10MB)"}</span>
                  </label>
                  <button type="button" onClick={() => void handleUploadComprovante()} disabled={saving || !arquivoModal}>{saving ? "Enviando..." : "Enviar comprovante"}</button>
                </>
              ) : (
                <p className="muted">Somente administrador global pode anexar comprovante.</p>
              )}
            </div>

            <div className="status-box">
              <h4>Editar status</h4>
              <label className="checkbox">
                <select value={statusModal} onChange={(event) => setStatusModal(event.target.value as "REALIZADA" | "NAO_REALIZADA")}>
                  <option value="REALIZADA">Realizada</option>
                  <option value="NAO_REALIZADA">Nao realizada</option>
                </select>
              </label>
              {statusModal === "NAO_REALIZADA" && (
                <textarea value={obsModal} onChange={(event) => setObsModal(event.target.value)} placeholder="Observacoes" />
              )}
              <button type="button" onClick={() => void handleSaveStatus()} disabled={saving}>{saving ? "Salvando..." : "Salvar status"}</button>
            </div>

            <div className="history-box">
              <h4>Historico de observacoes/auditoria</h4>
              {loadingHistorico ? (
                <p className="muted">Carregando historico...</p>
              ) : historico.length === 0 ? (
                <p className="muted">Sem historico.</p>
              ) : (
                <ul className="history-list">
                  {historico.map((item) => (
                    <li key={item.id_historico}>
                      <strong>{item.acao}</strong> por {item.usuario_nome || "Sistema"} em {formatDateTimeBR(item.criado_em)}
                      <p>Status: {item.status_realizacao === null ? "Agendada" : item.status_realizacao ? "Realizada" : "Nao realizada"}</p>
                      {item.observacoes && <p>Obs: {item.observacoes}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        </section>
      )}

      {activeKpi && (
        <section className="modal-backdrop" role="dialog" aria-modal="true">
          <article className="modal kpi-modal">
            <header className="row-between">
              <div>
                <h3>{kpiInfo[activeKpi].title}</h3>
                <p>Total: {kpiInfo[activeKpi].count}</p>
              </div>
              <button type="button" className="ghost" onClick={() => setActiveKpi(null)}>Fechar</button>
            </header>
            <div className="kpi-modal-body">
              {kpiInfo[activeKpi].items.length === 0 ? (
                <p className="muted">Nenhuma audiencia neste indicador.</p>
              ) : (
                <ul className="kpi-list">
                  {kpiInfo[activeKpi].items.map((item) => (
                    <li key={item.id_audiencia}>
                      <button 
                        type="button" 
                        className="kpi-list-item"
                        onClick={() => {
                          setActiveKpi(null);
                          void openAudienciaModal(item);
                        }}
                      >
                        <strong>#{item.id_audiencia}</strong> - {item.interno_nome} - {formatDateBR(item.data_audiencia)} {item.horario.slice(0, 5)} - {statusLabel(item)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        </section>
      )}

    </main>
  );
}

function buildMonthCalendar(baseDate: Date): CalendarDay[] {
  const firstDay = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const start = addDays(firstDay, -offset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    return {
      date,
      iso: formatDateISO(date),
      inCurrentMonth: date.getMonth() === baseDate.getMonth(),
    };
  });
}

function buildWeekCalendar(referenceDate: Date): CalendarDay[] {
  const offset = (referenceDate.getDay() + 6) % 7;
  const start = addDays(referenceDate, -offset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    return {
      date,
      iso: formatDateISO(date),
      inCurrentMonth: true,
    };
  });
}

function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateISO(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateBR(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(parseDateISO(value));
}

function formatDateTimeBR(value: string): string {
  const date = new Date(value);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function matchesFilter(value: string | null | undefined, query: string): boolean {
  if (!query.trim()) {
    return true;
  }
  return (value ?? "").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

function addDays(date: Date, days: number): Date {
  const clone = new Date(date);
  clone.setDate(clone.getDate() + days);
  return clone;
}

function statusClass(audiencia: Audiencia, now: Date): "done" | "pending" | "justified" | "scheduled" | "imminent" | "in_progress" {
  if (audiencia.em_andamento && audiencia.status_realizacao === null) {
    return "in_progress";
  }
  if (isImminentAudiencia(audiencia, now)) {
    return "imminent";
  }
  if (audiencia.status_realizacao === null) {
    return "scheduled";
  }
  if (audiencia.justificada) {
    return "justified";
  }
  return audiencia.status_realizacao ? "done" : "pending";
}

function statusLabel(audiencia: Audiencia): string {
  if (audiencia.status_realizacao === null) {
    if (audiencia.em_andamento) {
      return "Em andamento";
    }
    return "Agendada";
  }
  if (audiencia.justificada) {
    return "Justificada";
  }
  return audiencia.status_realizacao ? "Realizada" : "Pendente";
}

function isImminentAudiencia(audiencia: Audiencia, now: Date): boolean {
  if (audiencia.status_realizacao !== null || audiencia.em_andamento) {
    return false;
  }
  const start = parseAudienciaDateTime(audiencia);
  const diffMs = start.getTime() - now.getTime();
  const diffMinutes = diffMs / 60000;
  return diffMinutes > 0 && diffMinutes <= 30;
}

function parseAudienciaDateTime(audiencia: Audiencia): Date {
  const [year, month, day] = audiencia.data_audiencia.split("-").map(Number);
  const [hour, minute] = audiencia.horario.split(":").map(Number);
  return new Date(year, (month || 1) - 1, day || 1, hour || 0, minute || 0, 0, 0);
}

function normalizeDisplayValue(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function isNaoInformado(value: string | null | undefined): boolean {
  const normalized = normalizeDisplayValue(value).toLocaleUpperCase();
  return normalized === "NAO INFORMADO" || normalized === "(NAO INFORMADO)" || normalized.includes("NAO INFORMADO");
}

function formatVaraComarca(varaNome: string | null | undefined, comarca: string | null | undefined): string {
  const vara = normalizeDisplayValue(varaNome);
  const comarcaNormalizada = normalizeDisplayValue(comarca);
  const mostrarComarca = comarcaNormalizada && !isNaoInformado(comarcaNormalizada);
  if (!vara) {
    return mostrarComarca ? comarcaNormalizada : "";
  }
  return mostrarComarca ? `${vara} - ${comarcaNormalizada}` : vara;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const payload = error.response?.data;
    if (typeof payload === "string") {
      return payload;
    }
    if (payload && typeof payload === "object") {
      const first = Object.values(payload as Record<string, unknown>)[0];
      if (Array.isArray(first)) {
        return String(first[0] ?? error.message);
      }
      if (first) {
        return String(first);
      }
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Erro inesperado.";
}

export default App;



import { api, type ApiResponse } from "./api/client";

// Validador de Códigos de Ajuste SPED por UF (backend: src/sped-adjustments). A validação cria jobs
// no Connector (consultas fixas, só SELECT no Oracle do cliente); a tela acompanha até o cálculo
// terminar e lê o resultado paginado.

export type SpedSeverity = "ERRO" | "ALERTA" | "INFO";
export type SpedStatus = "OK" | SpedSeverity | "NAO_AVALIADA";
export type SpedRunStatus = "WAITING_CONNECTOR" | "RUNNING" | "COMPLETED" | "FAILED";

export type SpedCompany = { id: string; legalName: string; tradeName: string | null; document: string; state: string | null; nroempresa: number | null };
export type SpedValidationSummary = { validacao: string; titulo: string; status: SpedStatus; ocorrencias: number; qtdItens: number; vlrContabil: number; vlrAfetado: number; motivo?: string };
export type SpedE115Line = { codigo: string; cfop: string; descricao: string; itens: number; valor: number; formulas: string; multiplicado: number };
export type SpedPanelCgo = { cgo: string; situacao: "OK" | "VINCULAR" | "REVISAR" };
export type SpedPanelLine = { seqsped: string | null; codigo: string | null; registro: string | null; formula: number | null; formulaDescricao: string; usaNfe: string | null; geraE115: string | null; cgos: SpedPanelCgo[] };
export type SpedPanelChange = { validacao: string; campo: string; atual: string | null; sugerido: string; motivo: string };
export type SpedPanelObservation = { codobs: string | null; descricao: string | null; linhas: SpedPanelLine[]; alteracoes: SpedPanelChange[] };
export type SpedSummary = {
  uf: string; dtaini: string; dtafim: string;
  validacoes: SpedValidationSummary[];
  foraDoE115: { qtdItens: number; vlrContabil: number; vlrAfetado: number };
  e115: SpedE115Line[];
  painel: SpedPanelObservation[];
  avisos: string[];
  colunasFaltando: string[];
  consultas?: Array<{ codigo: string; status: string; linhas: number; erro: string | null }>;
};
export type SpedModulo = "E115" | "APURACAO";
export type SpedRunListItem = { id: string; companyId: string; nroempresa: number; uf: string; modulo: SpedModulo; origem: "WEB" | "CONNECTOR_LOCAL"; ano: number | null; mes: number | null; dtaini: string; dtafim: string; status: SpedRunStatus; executadoEm: string; finishedAt: string | null; error: string | null };
export type SpedRun = SpedRunListItem & { resumo: SpedSummary | null; jobs: Array<{ id: string; queryCode: string; status: string; errorMessage: string | null; dispatchedAt: string | null; completedAt: string | null }> };
export type SpedResultRow = { id: string; validacao: string; severidade: SpedSeverity; tipo: string | null; cgo: string | null; cfop: string | null; codigo: string | null; obs: string | null; dia: string | null; qtdItens: number; vlrContabil: number; vlrAfetado: number; nroempresa?: number | null; subitem?: string | null; motivo?: string | null; vlrEsperado?: number | null; vlrLancado?: number | null; mensagem: string; instrucao: string | null };
export type SpedGroupRow = { chave: string | null; ocorrencias: number; qtdItens: number; vlrContabil: number; vlrAfetado: number };
export type SpedResultsQuery = { validacao?: string; severidade?: SpedSeverity; cgo?: string; cfop?: string; nroempresa?: number; groupBy?: "cgo" | "cfop" | "dia" | "nroempresa"; page?: number; pageSize?: number };

// ---- Check-up da apuração do ICMS (C00–C10) ----
export type ApurValidationSummary = { validacao: string; titulo: string; status: SpedStatus; ocorrencias: number; vlrAfetado: number; motivo?: string };
export type ApurMatrizLinha = { nroempresa: number; status: "OK" | SpedSeverity; C03: number; C04: number; C08: number };
export type ApurConciliacao = { codigo: string; subitem: string | null; motivo: number | null; indvalor: number | null; itens: number; vlrEsperado: number; vlrLancado: number; diferenca: number; origens: string; ok: boolean };
export type ApurPar = { codigoA: string; vlrA: number; codigoB: string; vlrB: number; ok: boolean };
export type ApurSummary = {
  uf: string; emp: number; ano: number; mes: number; dtaini: string; dtafim: string;
  validacoes: ApurValidationSummary[];
  telas: Array<{ tela: string; validacoes: string[] }>;
  matriz: ApurMatrizLinha[];
  conciliacao: ApurConciliacao[];
  pares: ApurPar[];
  regras: Array<{ codigo: string; registro: string; descricao: string; status: string; configurado: boolean }>;
  avisos: string[];
  colunasFaltando: string[];
  consultas?: Array<{ codigo: string; status: string; linhas: number; erro: string | null }>;
};
export type ApurRun = Omit<SpedRun, "resumo"> & { resumo: ApurSummary | null };
export type ApurSuggestion = {
  id: string; codigo: string; tipo: "NAO_CONFIGURADO" | "CGO_FALTANDO"; status: "GERADA" | "BAIXADA" | "APLICADA" | "REVERTIDA";
  ficha: { geral: { descricao: string; codobservacao: string | null; reaproveitaObservacao: boolean }; sped: Array<{ campo: string; valor: string }>; cgos: Array<{ cgo: string; itens: number; valor: number }> };
  script: string; rollback: string; avisos: string[]; pendencias: string[];
};
export type ApurRule = {
  id: string; tenantId: string | null; global: boolean; uf: string; codigo: string; descricao: string; fundamentoLegal: string | null; registro: "E" | "C" | "A"; apuracao: "ICMS" | "INF";
  codmotivo: number | null; indvalor: number | null; indgeradetalh: string | null; indusacodajustenfe: string | null; indgera197: string | null;
  criterioCgo: string; cgos: string[]; csts: string[]; codigoPar: string | null; obrigatorio: boolean; condicao: string; statusRegra: string; vigenciaIni: string; vigenciaFim: string | null;
};
export type ConnectorReportSetting = { reportCode: "SPED_E115" | "SPED_APURACAO"; titulo: string; descricao: string; consultas: string; enabled: boolean; mode: "LOCAL" | "API"; updatedAt: string | null; updatedBy: string | null };
export type SpedPage<T> = { total: number; page: number; pageSize: number; items: T[] };
export type SpedRule = { id: string; tenantId: string | null; global: boolean; uf: string; registro: string; codigoAjuste: string; descricao: string; criterio: string; cfops: string[]; csts: string[]; valorEsperado: string | null; obrigatorio: boolean; statusRegra: string; vigenciaIni: string; vigenciaFim: string | null; instrucaoTemplate: string | null };
export type SpedExport = { run: { id: string; uf: string; nroempresa: number; dtaini: string; dtafim: string; executadoEm: string; finishedAt: string | null; resumo: SpedSummary | null; company: { legalName: string; tradeName: string | null; document: string } | null }; truncated: boolean; items: SpedResultRow[] };

const data = <T,>(response: { data: ApiResponse<T> }) => response.data.data;

export const spedAdjustmentsService = {
  companies: async () => data(await api.get<ApiResponse<SpedCompany[]>>("/sped-adjustments/companies")),
  runs: async (companyId?: string, modulo: SpedModulo = "E115") => data(await api.get<ApiResponse<SpedRunListItem[]>>("/sped-adjustments/runs", { params: { companyId, modulo } })),
  start: async (body: { companyId: string; uf?: string; dtaini: string; dtafim: string; modulo?: SpedModulo }) => data(await api.post<ApiResponse<{ id: string; status: SpedRunStatus }>>("/sped-adjustments/runs", body)),
  run: async (id: string) => data(await api.get<ApiResponse<SpedRun>>(`/sped-adjustments/runs/${id}`)),
  results: async <T = SpedResultRow,>(id: string, query: SpedResultsQuery) => data(await api.get<ApiResponse<SpedPage<T>>>(`/sped-adjustments/runs/${id}/results`, { params: query })),
  export: async (id: string) => data(await api.get<ApiResponse<SpedExport>>(`/sped-adjustments/runs/${id}/export`)),
  rules: async (uf?: string) => data(await api.get<ApiResponse<SpedRule[]>>("/sped-adjustments/rules", { params: { uf } })),
  apurRun: async (id: string) => data(await api.get<ApiResponse<ApurRun>>(`/sped-adjustments/runs/${id}`)),
  suggestions: async (id: string) => data(await api.get<ApiResponse<ApurSuggestion[]>>(`/sped-adjustments/runs/${id}/suggestions`)),
  /** Baixa o .sql da sugestão (só para revisão; nada é executado no cliente) e registra o download. */
  downloadScript: async (runId: string, suggestion: Pick<ApurSuggestion, "id" | "codigo" | "tipo">) => {
    const response = await api.get(`/sped-adjustments/runs/${runId}/suggestions/${suggestion.id}/script`, { responseType: "blob" });
    const disposition = String(response.headers["content-disposition"] ?? "");
    const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `sugestao-${suggestion.codigo}.sql`;
    const url = URL.createObjectURL(response.data as Blob);
    const link = document.createElement("a");
    link.href = url; link.download = fileName; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  apurRules: async (uf?: string) => data(await api.get<ApiResponse<ApurRule[]>>("/sped-adjustments/apuracao/rules", { params: { uf } })),
  apurValidations: async () => data(await api.get<ApiResponse<{ validacoes: Array<{ code: string; titulo: string }>; telas: Array<{ tela: string; validacoes: string[] }> }>>("/sped-adjustments/validations", { params: { modulo: "APURACAO" } })),
  reportSettings: async () => data(await api.get<ApiResponse<ConnectorReportSetting[]>>("/sped-adjustments/connector-reports")),
  saveReportSetting: async (body: { reportCode: string; enabled: boolean; mode: "LOCAL" | "API" }) => data(await api.put<ApiResponse<ConnectorReportSetting[]>>("/sped-adjustments/connector-reports", body)),
};

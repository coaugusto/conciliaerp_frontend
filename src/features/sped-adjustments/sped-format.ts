import type { SpedRunStatus, SpedSeverity, SpedStatus } from "@/services/sped-adjustments.service";

export const STATUS_STYLE: Record<SpedStatus, { label: string; dot: string; card: string }> = {
  ERRO: { label: "Erro", dot: "bg-red-600", card: "border-red-200 bg-red-50 text-red-900" },
  ALERTA: { label: "Alerta", dot: "bg-amber-500", card: "border-amber-200 bg-amber-50 text-amber-900" },
  INFO: { label: "Informação", dot: "bg-blue-500", card: "border-blue-200 bg-blue-50 text-blue-900" },
  OK: { label: "OK", dot: "bg-emerald-500", card: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  NAO_AVALIADA: { label: "Não avaliada", dot: "bg-slate-400", card: "border-slate-200 bg-slate-50 text-slate-600" },
};

export const SEVERITY_BADGE: Record<SpedSeverity, string> = {
  ERRO: "bg-red-100 text-red-800",
  ALERTA: "bg-amber-100 text-amber-800",
  INFO: "bg-blue-100 text-blue-800",
};

export const RUN_STATUS: Record<SpedRunStatus, string> = {
  WAITING_CONNECTOR: "Aguardando o Connector",
  RUNNING: "Calculando",
  COMPLETED: "Concluída",
  FAILED: "Falhou",
};

export const JOB_STATUS: Record<string, string> = {
  PENDING: "Na fila do Connector", DISPATCHED: "Executando no Oracle", UPLOADING: "Enviando", COMPLETED: "Concluída",
  FAILED: "Falhou", EXPIRED: "Expirou", REPLACED: "Substituída",
};

export const QUERY_LABEL: Record<string, string> = {
  SPED_E115_SIMULADO_V1: "E115 simulado",
  SPED_SAIDAS_PERFIL_V1: "Saídas do período",
  SPED_OBS_CADASTRO_V1: "Cadastro das observações",
  SPED_TABINFADD_E115_V1: "Tabela de códigos do E115",
  SPED_DICIONARIO_V1: "Dicionário de colunas",
  SPED_APUR_OBS_V1: "Observações com código da UF",
  SPED_APUR_OCORCAD_V1: "Ocorrências × subitens das empresas",
  SPED_APUR_LANCAMENTOS_V1: "Lançamentos da apuração do mês",
  SPED_APUR_ESPERADO_V1: "Valor esperado por observação",
  SPED_APUR_CGO_V1: "CGOs com FCP/ST no período",
  SPED_APUR_OBSEMP_V1: "Restrição da observação por empresa",
};

/** Validações com CGO na chave: a grade abre por CGO → CFOP → ocorrências (na V01, uma por dia). */
export const DRILL_VALIDATIONS = new Set(["V01", "V02", "V05", "V08", "V09"]);

export const number = (value: number) => value.toLocaleString("pt-BR");
export const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const day = (value: string | null | undefined) => (value ? value.split("-").reverse().join("/") : "—");

/** Mês anterior (o E115 é mensal e o mês corrente ainda não fechou). */
export function previousMonth(today = new Date()): string {
  const date = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
export function monthRange(month: string): { dtaini: string; dtafim: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(year, monthNumber, 0).getDate();
  return { dtaini: `${month}-01`, dtafim: `${month}-${String(last).padStart(2, "0")}` };
}

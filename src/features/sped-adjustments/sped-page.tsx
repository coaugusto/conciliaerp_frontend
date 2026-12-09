"use client";

// Validador de Códigos de Ajuste SPED por UF (backend: src/sped-adjustments). Simula o E115 da EFD
// ICMS/IPI a partir dos dados do Consinco (consultas fixas, só leitura) e confere as regras da UF.
// Tela enxuta: filtros + semáforo; ocorrências, E115 simulado, instruções e regras em abas; a
// instrução de cada ocorrência abre em popup. Ajuda da tela: backend src/help-assistant/docs/sped.ts.

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, FileText, Play } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button, Card, EmptyState, ErrorState, InlineLoader, Notice, PageHeader, PageLoader, dateTime } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import { getApiErrorMessage } from "@/services/api/client";
import { spedAdjustmentsService, type SpedRun, type SpedSummary } from "@/services/sped-adjustments.service";
import { exportSpedPdf, exportSpedXlsx } from "./sped-export";
import { JOB_STATUS, QUERY_LABEL, RUN_STATUS, STATUS_STYLE, day, money, monthRange, number, previousMonth } from "./sped-format";
import { SpedInstructions } from "./sped-instructions";
import { SpedResults } from "./sped-results";

type Tab = "ocorrencias" | "e115" | "instrucoes" | "regras";
const TABS: Array<[Tab, string]> = [["ocorrencias", "Ocorrências"], ["e115", "E115 simulado"], ["instrucoes", "Instruções de cadastro"], ["regras", "Regras da UF"]];
const inputClass = "h-8 rounded-md border border-slate-300 px-2 text-sm";

export function SpedPage() {
  const client = useQueryClient();
  const [chosenCompany, setCompanyId] = useState("");
  const [ufByCompany, setUfByCompany] = useState<Record<string, string>>({});
  const [month, setMonth] = useState(previousMonth());
  const [runChoice, setRunChoice] = useState<{ companyId: string; runId: string | null } | null>(null);
  const [tab, setTab] = useState<Tab>("ocorrencias");
  const [validacao, setValidacao] = useState("V01");
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const companies = useQuery({ queryKey: ["sped", "companies"], queryFn: spedAdjustmentsService.companies });
  // Primeira empresa por padrão; a UF vem da empresa e pode ser alterada (a alteração vale por empresa).
  const companyId = companies.data?.some((item) => item.id === chosenCompany) ? chosenCompany : companies.data?.[0]?.id ?? "";
  const company = companies.data?.find((item) => item.id === companyId);
  const uf = ufByCompany[companyId] ?? company?.state ?? "";
  const setUf = (value: string) => setUfByCompany((current) => ({ ...current, [companyId]: value }));

  const runs = useQuery({ queryKey: ["sped", "runs", companyId], queryFn: () => spedAdjustmentsService.runs(companyId, "E115"), enabled: !!companyId });
  // Execução aberta: a escolhida para esta empresa ou, sem escolha, a mais recente.
  const runId = runChoice?.companyId === companyId ? runChoice.runId : runs.data?.[0]?.id ?? null;
  const setRunId = (id: string | null) => setRunChoice({ companyId, runId: id });

  const run = useQuery({
    queryKey: ["sped", "run", runId], queryFn: () => spedAdjustmentsService.run(runId!), enabled: !!runId,
    // Enquanto o Connector executa as consultas e o servidor calcula, acompanha a cada 4 s.
    refetchInterval: (query) => (["WAITING_CONNECTOR", "RUNNING"].includes(query.state.data?.status ?? "") ? 4000 : false),
  });
  const running = ["WAITING_CONNECTOR", "RUNNING"].includes(run.data?.status ?? "");
  useEffect(() => { if (run.data?.status === "COMPLETED") client.invalidateQueries({ queryKey: ["sped", "runs", companyId] }); }, [run.data?.status, client, companyId]);

  const start = useMutation({
    mutationFn: () => spedAdjustmentsService.start({ companyId, uf: uf || undefined, ...monthRange(month) }),
    onSuccess: (created) => { setRunId(created.id); setTab("ocorrencias"); client.invalidateQueries({ queryKey: ["sped", "runs", companyId] }); },
  });

  useEffect(() => {
    const refresh = () => { setCompanyId(""); setRunChoice(null); client.invalidateQueries({ queryKey: ["sped"] }); };
    window.addEventListener("concilia:company-changed", refresh);
    window.addEventListener("concilia:tenant-changed", refresh);
    return () => { window.removeEventListener("concilia:company-changed", refresh); window.removeEventListener("concilia:tenant-changed", refresh); };
  }, [client]);

  const summary = run.data?.status === "COMPLETED" ? run.data.resumo : null;
  const doExport = async (kind: "pdf" | "xlsx") => {
    if (!runId) return;
    setExporting(kind); setExportError(null);
    try { const data = await spedAdjustmentsService.export(runId); await (kind === "pdf" ? exportSpedPdf(data) : exportSpedXlsx(data)); }
    catch (error) { setExportError(getApiErrorMessage(error)); }
    finally { setExporting(null); }
  };

  const action = summary ? <div data-help="sped-exportar" className="flex items-center gap-1">
    <Button variant="secondary" onClick={() => doExport("xlsx")} disabled={!!exporting}><FileSpreadsheet size={14} />{exporting === "xlsx" ? "Gerando..." : "Excel"}</Button>
    <Button variant="secondary" onClick={() => doExport("pdf")} disabled={!!exporting}><FileText size={14} />{exporting === "pdf" ? "Gerando..." : "PDF"}</Button>
    <FieldHelp screen="sped" field="exportar" />
  </div> : undefined;

  return <>
    <PageHeader title="Validador SPED" description="Códigos de ajuste do E115 simulados a partir do Consinco e conferidos com as regras da UF." action={action} />

    <Card data-help="sped-filtros" className="mb-4 flex flex-wrap items-end gap-3 p-3">
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">Empresa <FieldHelp screen="sped" field="empresa" /></span>
        <select value={companyId} onChange={(event) => setCompanyId(event.target.value)} className={cn(inputClass, "min-w-72")} disabled={companies.isLoading}>
          {(companies.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.nroempresa ? `${item.nroempresa} · ` : ""}{item.tradeName || item.legalName} ({item.document})</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">UF <FieldHelp screen="sped" field="uf" /></span>
        <input value={uf} onChange={(event) => setUf(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2))} className={cn(inputClass, "w-16 uppercase")} aria-label="UF" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">Período <FieldHelp screen="sped" field="periodo" /></span>
        <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className={inputClass} aria-label="Mês" />
      </label>
      <div className="flex items-center gap-1">
        <Button data-help="sped-validar" onClick={() => start.mutate()} disabled={!companyId || uf.length !== 2 || !month || start.isPending || running}><Play size={14} />{running ? "Validando..." : "Validar"}</Button>
        <FieldHelp screen="sped" field="validar" />
      </div>
      {!!runs.data?.length && <label className="ml-auto flex flex-col gap-1 text-xs font-semibold text-slate-600">Execuções anteriores
        <select value={runId ?? ""} onChange={(event) => setRunId(event.target.value || null)} className={cn(inputClass, "min-w-64")}>
          {runs.data.map((item) => <option key={item.id} value={item.id}>{item.uf} · {day(item.dtaini)} a {day(item.dtafim)} · {RUN_STATUS[item.status]} · {dateTime(item.executadoEm)}</option>)}
        </select>
      </label>}
    </Card>
    {company && !company.nroempresa && <div className="mb-3"><Notice>O número desta empresa no Consinco ainda não foi extraído (consulta de empresas do Connector). Sem ele não é possível validar.</Notice></div>}
    {start.isError && <div className="mb-3"><ErrorState message={getApiErrorMessage(start.error)} /></div>}
    {exportError && <div className="mb-3"><ErrorState message={exportError} /></div>}

    {companies.isLoading ? <PageLoader /> : companies.isError ? <ErrorState message={getApiErrorMessage(companies.error)} />
      : !companies.data?.length ? <Card><EmptyState title="Nenhuma empresa" description="Nenhuma empresa disponível para o seu acesso." /></Card>
      : !runId ? <Card className="p-8 text-center">
          <p className="font-semibold text-slate-800">Nenhuma validação ainda</p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-500">A validação pede ao Connector cinco consultas somente leitura na base do Consinco (notas do mês, cadastro das observações e tabela de códigos do E115), monta o E115 como o ERP monta e aponta o que precisa ser cadastrado.</p>
        </Card>
      : run.isLoading ? <PageLoader />
      : run.isError ? <ErrorState message={getApiErrorMessage(run.error)} />
      : run.data?.status === "FAILED" ? <ErrorState message={`A validação falhou: ${run.data.error ?? "erro desconhecido"}`} />
      : running ? <RunProgress run={run.data!} />
      : summary && <Completed runId={runId} summary={summary} tab={tab} setTab={setTab} validacao={validacao} setValidacao={setValidacao} />}
  </>;
}

export function RunProgress({ run, calculating = "Calculando o E115 simulado..." }: { run: Pick<SpedRun, "status" | "jobs">; calculating?: string }) {
  return <Card data-help="sped-progresso" className="p-4">
    <div className="mb-3 flex items-center gap-2"><InlineLoader label={run.status === "RUNNING" ? calculating : "Aguardando o Connector executar as consultas no Consinco..."} /><FieldHelp screen="sped" field="progresso" /></div>
    <ul className="grid gap-1 text-sm sm:grid-cols-2">{run.jobs.map((job) => <li key={job.id} className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-1.5">
      <span>{QUERY_LABEL[job.queryCode] ?? job.queryCode}</span>
      <span className={cn("text-xs font-semibold", job.status === "COMPLETED" ? "text-emerald-700" : job.status === "FAILED" || job.status === "EXPIRED" ? "text-red-700" : "text-slate-500")} title={job.errorMessage ?? undefined}>{JOB_STATUS[job.status] ?? job.status}</span>
    </li>)}</ul>
  </Card>;
}

function Completed({ runId, summary, tab, setTab, validacao, setValidacao }: { runId: string; summary: SpedSummary; tab: Tab; setTab: (tab: Tab) => void; validacao: string; setValidacao: (code: string) => void }) {
  const selected = summary.validacoes.find((item) => item.validacao === validacao) ?? summary.validacoes[0];
  const failedQueries = (summary.consultas ?? []).filter((item) => item.status !== "COMPLETED");
  return <>
    <div data-help="sped-resumo" className="mb-3 grid gap-2 lg:grid-cols-[260px_1fr]">
      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
        <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide">Fora do E115 <FieldHelp screen="sped" field="fora-e115" /></span>
        <span className="mt-1 block text-2xl font-bold tabular-nums">{number(summary.foraDoE115.qtdItens)} itens</span>
        <span className="text-sm">{money(summary.foraDoE115.vlrContabil)} de valor contábil</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {summary.validacoes.map((item) => <button key={item.validacao} type="button" aria-pressed={validacao === item.validacao} title={item.motivo ?? item.titulo}
          onClick={() => { setValidacao(item.validacao); setTab("ocorrencias"); }}
          className={cn("rounded-xl border p-2 text-left transition", STATUS_STYLE[item.status].card, validacao === item.validacao && tab === "ocorrencias" ? "ring-2 ring-[#075d70]" : "hover:brightness-95")}>
          <span className="flex items-center gap-1.5 text-xs font-semibold"><span className={cn("size-2.5 rounded-full", STATUS_STYLE[item.status].dot)} />{item.validacao} · {STATUS_STYLE[item.status].label}</span>
          <span className="mt-0.5 line-clamp-2 block text-xs leading-tight">{item.titulo}</span>
          <span className="mt-1 block text-sm font-bold tabular-nums">{item.status === "NAO_AVALIADA" ? "—" : `${number(item.ocorrencias)} ocorr.`}</span>
        </button>)}
      </div>
    </div>
    {(summary.colunasFaltando.length > 0 || failedQueries.length > 0) && <div className="mb-3"><ErrorState message={[
      summary.colunasFaltando.length ? `Colunas ausentes na base do cliente: ${summary.colunasFaltando.join(", ")}.` : "",
      failedQueries.length ? `Consultas sem retorno: ${failedQueries.map((item) => `${QUERY_LABEL[item.codigo] ?? item.codigo} (${item.erro ?? JOB_STATUS[item.status] ?? item.status})`).join("; ")}.` : "",
    ].filter(Boolean).join(" ")} /></div>}
    {summary.avisos.length > 0 && <details className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-2 text-sm text-blue-900"><summary className="cursor-pointer font-semibold">{summary.avisos.length} aviso(s) sobre as regras e o simulador</summary><ul className="mt-1 list-disc pl-5">{summary.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}</ul></details>}

    <div data-help="sped-abas" className="mb-3 flex gap-1 border-b border-slate-200">
      {TABS.map(([id, label]) => <button key={id} type="button" onClick={() => setTab(id)} className={cn("-mb-px border-b-2 px-4 py-2 text-sm font-semibold", tab === id ? "border-[#075d70] text-[#075d70]" : "border-transparent text-slate-500 hover:text-slate-800")}>
        {label}{id === "instrucoes" && summary.painel.length ? <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{summary.painel.length}</span> : null}
      </button>)}
    </div>

    {tab === "ocorrencias" && <Card className="overflow-hidden">
      {selected.status === "NAO_AVALIADA" ? <div className="p-4"><Notice>{selected.validacao} não foi avaliada: {selected.motivo}</Notice></div>
        : <SpedResults key={`${runId}-${selected.validacao}`} runId={runId} validacao={selected.validacao} titulo={selected.titulo} />}
    </Card>}
    {tab === "e115" && <E115Table summary={summary} />}
    {tab === "instrucoes" && <SpedInstructions painel={summary.painel} />}
    {tab === "regras" && <RulesTable uf={summary.uf} />}
  </>;
}

function E115Table({ summary }: { summary: SpedSummary }) {
  const total = useMemo(() => summary.e115.reduce((sum, line) => sum + line.valor, 0), [summary.e115]);
  return <Card data-help="sped-e115" className="overflow-x-auto">
    <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Linhas do E115 como o Consinco gera pelas observações (código + CFOP). <FieldHelp screen="sped" field="e115" /></p>
    {!summary.e115.length ? <EmptyState title="E115 vazio" description="Nenhum item do período gerou linha de E115 pela observação." />
      : <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2">Descrição</th><th className="p-2">Fórmula</th><th className="p-2 text-right">Itens</th><th className="p-2 pr-3 text-right">Valor</th></tr></thead>
        <tbody>{summary.e115.map((line) => <tr key={`${line.codigo}-${line.cfop}`} className="border-t border-slate-100">
          <td className="p-2 pl-3 font-mono">{line.codigo}</td>
          <td className="p-2">{line.descricao}{line.multiplicado > 1 && <span title="Código com mais de uma linha vigente na tabela de códigos do E115: o ERP multiplica o valor (V03/V04)" className="ml-2 rounded bg-red-100 px-1.5 text-xs font-semibold text-red-800">×{line.multiplicado}</span>}</td>
          <td className="p-2">{line.formulas}</td>
          <td className="p-2 text-right tabular-nums">{number(line.itens)}</td>
          <td className="p-2 pr-3 text-right tabular-nums">{money(line.valor)}</td>
        </tr>)}</tbody>
        <tfoot><tr className="border-t border-slate-200 font-semibold"><td className="p-2 pl-3" colSpan={4}>Total</td><td className="p-2 pr-3 text-right tabular-nums">{money(total)}</td></tr></tfoot>
      </table>}
  </Card>;
}

const CRITERIO: Record<string, string> = { TODOS_CFOP_SAIDA: "Todo CFOP de saída", CFOP_LISTA: "CFOPs da lista", CST_LISTA: "CSTs da lista", ST_DESTACADO: "ICMS ST destacado", ISENCAO: "Isenção" };

function RulesTable({ uf }: { uf: string }) {
  const rules = useQuery({ queryKey: ["sped", "rules", uf], queryFn: () => spedAdjustmentsService.rules(uf) });
  return <Card data-help="sped-regras" className="overflow-x-auto">
    <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Regras de {uf}: o que a UF exige em cada código de ajuste. <FieldHelp screen="sped" field="regras" /></p>
    {rules.isError ? <div className="p-3"><ErrorState message={getApiErrorMessage(rules.error)} /></div>
      : !rules.data ? <PageLoader />
      : !rules.data.length ? <EmptyState title={`Sem regras para ${uf}`} description="Só as validações de cadastro rodam. Peça à equipe ConciliaERP a carga das regras desta UF." />
      : <table className="w-full min-w-[880px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2">Descrição</th><th className="p-2">Critério</th><th className="p-2">CFOPs / CSTs</th><th className="p-2">Valor esperado</th><th className="p-2">Situação</th><th className="p-2 pr-3">Vigência</th></tr></thead>
        <tbody>{rules.data.map((rule) => <tr key={rule.id} className="border-t border-slate-100 align-top">
          <td className="p-2 pl-3 font-mono">{rule.codigoAjuste}<span className="block text-xs text-slate-500">{rule.registro}{rule.global ? "" : " · do cliente"}</span></td>
          <td className="p-2">{rule.descricao}</td>
          <td className="p-2">{CRITERIO[rule.criterio] ?? rule.criterio}{!rule.obrigatorio && <span className="block text-xs text-slate-500">não obrigatória</span>}</td>
          <td className="p-2 font-mono text-xs">{[rule.cfops.length ? `CFOP ${rule.cfops.join(", ")}` : "", rule.csts.length ? `CST ${rule.csts.join(", ")}` : ""].filter(Boolean).join(" · ") || "—"}</td>
          <td className="p-2">{rule.valorEsperado ?? "—"}</td>
          <td className="p-2"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", rule.statusRegra === "VALIDADA" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>{rule.statusRegra === "VALIDADA" ? "Validada" : "Pendente de consultor"}</span></td>
          <td className="p-2 pr-3 text-xs">{day(rule.vigenciaIni)} a {rule.vigenciaFim ? day(rule.vigenciaFim) : "atual"}</td>
        </tr>)}</tbody>
      </table>}
  </Card>;
}

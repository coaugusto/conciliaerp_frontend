"use client";

// Check-up da apuração do ICMS (backend: src/sped-adjustments/engine/apuracao). Concilia, por mês
// fechado, código de ajuste da UF × cadastro das observações (aba SPED) × ocorrências das empresas ×
// lançamentos da apuração (C00–C10). Tela enxuta: filtros + semáforo; ocorrências, matriz das
// filiais, conciliação, instruções por tela, sugestões de cadastro e regras em abas; ficha e
// instrução em popup. "Aplicar no cliente" é fase 2: aqui só a ficha e o .sql para revisão.
// Ajuda da tela: backend src/help-assistant/docs/sped.ts (prefixo "apur-").

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileCode2, MonitorDown, Play, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button, Card, EmptyState, ErrorState, Notice, PageLoader, dateTime } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import { getApiErrorMessage } from "@/services/api/client";
import { spedAdjustmentsService, type ApurSuggestion, type ApurSummary } from "@/services/sped-adjustments.service";
import { JOB_STATUS, QUERY_LABEL, RUN_STATUS, STATUS_STYLE, day, money, monthRange, number, previousMonth } from "./sped-format";
import { RunProgress } from "./sped-page";
import { SpedResults } from "./sped-results";

type Tab = "ocorrencias" | "matriz" | "conciliacao" | "telas" | "sugestoes" | "regras";
const TABS: Array<[Tab, string]> = [["ocorrencias", "Ocorrências"], ["matriz", "Matriz das filiais"], ["conciliacao", "Conciliação de valores"], ["telas", "Instruções por tela"], ["sugestoes", "Sugestões de cadastro"], ["regras", "Regras da apuração"]];
const inputClass = "h-8 rounded-md border border-slate-300 px-2 text-sm";
const monthLabel = (ano: number | null, mes: number | null) => (ano && mes ? `${String(mes).padStart(2, "0")}/${ano}` : "");

export function ApurPage() {
  const client = useQueryClient();
  const [chosenCompany, setCompanyId] = useState("");
  const [ufByCompany, setUfByCompany] = useState<Record<string, string>>({});
  const [month, setMonth] = useState(previousMonth());
  const [runChoice, setRunChoice] = useState<{ companyId: string; runId: string | null } | null>(null);
  const [tab, setTab] = useState<Tab>("ocorrencias");
  const [validacao, setValidacao] = useState("C00");
  const [filial, setFilial] = useState<number | undefined>(undefined);

  const companies = useQuery({ queryKey: ["sped", "companies"], queryFn: spedAdjustmentsService.companies });
  const companyId = companies.data?.some((item) => item.id === chosenCompany) ? chosenCompany : companies.data?.[0]?.id ?? "";
  const company = companies.data?.find((item) => item.id === companyId);
  const uf = ufByCompany[companyId] ?? company?.state ?? "";
  const setUf = (value: string) => setUfByCompany((current) => ({ ...current, [companyId]: value }));

  const runs = useQuery({ queryKey: ["sped", "apur-runs", companyId], queryFn: () => spedAdjustmentsService.runs(companyId, "APURACAO"), enabled: !!companyId });
  const runId = runChoice?.companyId === companyId ? runChoice.runId : runs.data?.[0]?.id ?? null;
  const setRunId = (id: string | null) => { setRunChoice({ companyId, runId: id }); setFilial(undefined); };

  const run = useQuery({
    queryKey: ["sped", "apur-run", runId], queryFn: () => spedAdjustmentsService.apurRun(runId!), enabled: !!runId,
    refetchInterval: (query) => (["WAITING_CONNECTOR", "RUNNING"].includes(query.state.data?.status ?? "") ? 4000 : false),
  });
  const running = ["WAITING_CONNECTOR", "RUNNING"].includes(run.data?.status ?? "");
  useEffect(() => { if (run.data?.status === "COMPLETED") client.invalidateQueries({ queryKey: ["sped", "apur-runs", companyId] }); }, [run.data?.status, client, companyId]);

  const start = useMutation({
    mutationFn: () => spedAdjustmentsService.start({ companyId, uf: uf || undefined, ...monthRange(month), modulo: "APURACAO" }),
    onSuccess: (created) => { setRunId(created.id); setTab("ocorrencias"); client.invalidateQueries({ queryKey: ["sped", "apur-runs", companyId] }); },
  });

  useEffect(() => {
    const refresh = () => { setCompanyId(""); setRunChoice(null); client.invalidateQueries({ queryKey: ["sped"] }); };
    window.addEventListener("concilia:company-changed", refresh);
    window.addEventListener("concilia:tenant-changed", refresh);
    return () => { window.removeEventListener("concilia:company-changed", refresh); window.removeEventListener("concilia:tenant-changed", refresh); };
  }, [client]);

  const summary = run.data?.status === "COMPLETED" ? run.data.resumo : null;
  const openValidation = (code: string, nroempresa?: number) => { setValidacao(code); setFilial(nroempresa); setTab("ocorrencias"); };

  return <>
    <Card data-help="apur-filtros" className="mb-4 flex flex-wrap items-end gap-3 p-3">
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">Empresa <FieldHelp screen="sped" field="apur-empresa" /></span>
        <select value={companyId} onChange={(event) => setCompanyId(event.target.value)} className={cn(inputClass, "min-w-72")} disabled={companies.isLoading}>
          {(companies.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.nroempresa ? `${item.nroempresa} · ` : ""}{item.tradeName || item.legalName} ({item.document})</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">UF <FieldHelp screen="sped" field="uf" /></span>
        <input value={uf} onChange={(event) => setUf(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2))} className={cn(inputClass, "w-16 uppercase")} aria-label="UF" />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">Mês da apuração <FieldHelp screen="sped" field="apur-mes" /></span>
        <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className={inputClass} aria-label="Mês da apuração" />
      </label>
      <div className="flex items-center gap-1">
        <Button data-help="apur-executar" onClick={() => start.mutate()} disabled={!companyId || uf.length !== 2 || !month || start.isPending || running}><Play size={14} />{running ? "Conferindo..." : "Executar check-up"}</Button>
        <FieldHelp screen="sped" field="apur-executar" />
      </div>
      {!!runs.data?.length && <label className="ml-auto flex flex-col gap-1 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1">Execuções anteriores <FieldHelp screen="sped" field="apur-origem" /></span>
        <select value={runId ?? ""} onChange={(event) => setRunId(event.target.value || null)} className={cn(inputClass, "min-w-64")}>
          {runs.data.map((item) => <option key={item.id} value={item.id}>{item.uf} · {monthLabel(item.ano, item.mes) || `${day(item.dtaini)} a ${day(item.dtafim)}`} · {RUN_STATUS[item.status]}{item.origem === "CONNECTOR_LOCAL" ? " · Connector" : ""} · {dateTime(item.executadoEm)}</option>)}
        </select>
      </label>}
    </Card>
    {company && !company.nroempresa && <div className="mb-3"><Notice>O número desta empresa no Consinco ainda não foi extraído (consulta de empresas do Connector). Sem ele não é possível executar o check-up.</Notice></div>}
    {start.isError && <div className="mb-3"><ErrorState message={getApiErrorMessage(start.error)} /></div>}

    {companies.isLoading ? <PageLoader /> : companies.isError ? <ErrorState message={getApiErrorMessage(companies.error)} />
      : !companies.data?.length ? <Card><EmptyState title="Nenhuma empresa" description="Nenhuma empresa disponível para o seu acesso." /></Card>
      : !runId ? <Card className="p-8 text-center">
          <p className="font-semibold text-slate-800">Nenhum check-up ainda</p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-500">O check-up pede ao Connector consultas somente leitura no Consinco (observações com código da UF, ocorrências das empresas, lançamentos da apuração do mês e valores esperados) e confere se cada código de ajuste está configurado e lançado como a UF exige. Roda sempre sobre o mês inteiro.</p>
        </Card>
      : run.isLoading ? <PageLoader />
      : run.isError ? <ErrorState message={getApiErrorMessage(run.error)} />
      : run.data?.status === "FAILED" ? <ErrorState message={`O check-up falhou: ${run.data.error ?? "erro desconhecido"}`} />
      : running ? <RunProgress run={run.data!} calculating="Conciliando cadastro, ocorrências e lançamentos..." />
      : summary && <>
          {run.data?.origem === "CONNECTOR_LOCAL" && <div className="mb-3"><Notice><span className="flex items-center gap-1"><MonitorDown size={15} />Resultado calculado no Connector desktop e enviado para a API (relatório em modo API).</span></Notice></div>}
          <Completed runId={runId} summary={summary} tab={tab} setTab={setTab} validacao={validacao} filial={filial} openValidation={openValidation} clearFilial={() => setFilial(undefined)} />
        </>}
  </>;
}

function Completed({ runId, summary, tab, setTab, validacao, filial, openValidation, clearFilial }: {
  runId: string; summary: ApurSummary; tab: Tab; setTab: (tab: Tab) => void; validacao: string; filial: number | undefined;
  openValidation: (code: string, nroempresa?: number) => void; clearFilial: () => void;
}) {
  const selected = summary.validacoes.find((item) => item.validacao === validacao) ?? summary.validacoes[0];
  const failedQueries = (summary.consultas ?? []).filter((item) => item.status !== "COMPLETED");
  const problems = summary.matriz.filter((line) => line.status !== "OK").length;
  return <>
    <div data-help="apur-semaforo" className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6 2xl:grid-cols-11">
      {summary.validacoes.map((item) => <button key={item.validacao} type="button" aria-pressed={validacao === item.validacao} title={item.motivo ?? item.titulo}
        onClick={() => openValidation(item.validacao)}
        className={cn("rounded-xl border p-2 text-left transition", STATUS_STYLE[item.status].card, validacao === item.validacao && tab === "ocorrencias" ? "ring-2 ring-[#075d70]" : "hover:brightness-95")}>
        <span className="flex items-center gap-1.5 text-xs font-semibold"><span className={cn("size-2.5 rounded-full", STATUS_STYLE[item.status].dot)} />{item.validacao} · {STATUS_STYLE[item.status].label}</span>
        <span className="mt-0.5 line-clamp-2 block text-xs leading-tight">{item.titulo}</span>
        <span className="mt-1 block text-sm font-bold tabular-nums">{item.status === "NAO_AVALIADA" ? "—" : `${number(item.ocorrencias)} ocorr.`}</span>
      </button>)}
    </div>
    {(summary.colunasFaltando.length > 0 || failedQueries.length > 0) && <div className="mb-3"><ErrorState message={[
      summary.colunasFaltando.length ? `Colunas ausentes na base do cliente: ${summary.colunasFaltando.join(", ")}.` : "",
      failedQueries.length ? `Consultas sem retorno: ${failedQueries.map((item) => `${QUERY_LABEL[item.codigo] ?? item.codigo} (${item.erro ?? JOB_STATUS[item.status] ?? item.status})`).join("; ")}.` : "",
    ].filter(Boolean).join(" ")} /></div>}
    {summary.avisos.length > 0 && <details className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-2 text-sm text-blue-900"><summary className="cursor-pointer font-semibold">{summary.avisos.length} aviso(s) sobre as regras e os mapas</summary><ul className="mt-1 list-disc pl-5">{summary.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}</ul></details>}

    <div data-help="apur-abas" className="mb-3 flex gap-1 overflow-x-auto border-b border-slate-200">
      {TABS.map(([id, label]) => <button key={id} type="button" onClick={() => setTab(id)} className={cn("-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold", tab === id ? "border-[#075d70] text-[#075d70]" : "border-transparent text-slate-500 hover:text-slate-800")}>
        {label}{id === "matriz" && problems ? <span className="ml-1 rounded-full bg-red-100 px-1.5 text-xs text-red-800">{problems}</span> : null}
      </button>)}
    </div>

    {tab === "ocorrencias" && <Card className="overflow-hidden">
      {filial !== undefined && <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">Filtrado pela empresa {filial}<Button variant="ghost" onClick={clearFilial}><X size={12} />Todas</Button></div>}
      {selected.status === "NAO_AVALIADA" ? <div className="p-4"><Notice>{selected.validacao} não foi avaliada: {selected.motivo}</Notice></div>
        : <SpedResults key={`${runId}-${selected.validacao}-${filial ?? "all"}`} runId={runId} validacao={selected.validacao} titulo={selected.titulo} apuracao nroempresa={filial} />}
    </Card>}
    {tab === "matriz" && <Matriz summary={summary} openValidation={openValidation} />}
    {tab === "conciliacao" && <Conciliacao summary={summary} />}
    {tab === "telas" && <Telas summary={summary} openValidation={openValidation} />}
    {tab === "sugestoes" && <Sugestoes runId={runId} />}
    {tab === "regras" && <ApurRules uf={summary.uf} summary={summary} />}
  </>;
}

const CELL = (count: number) => count ? "bg-red-50 font-semibold text-red-800 hover:bg-red-100" : "text-emerald-700";

function Matriz({ summary, openValidation }: { summary: ApurSummary; openValidation: (code: string, nroempresa?: number) => void }) {
  return <Card data-help="apur-matriz" className="overflow-x-auto">
    <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Uma linha por filial: vínculo ocorrência × subitem (C03), filial fora do padrão das demais (C04) e lançamento manual em subitem automático (C08). Clique num número para ver as ocorrências da filial. <FieldHelp screen="sped" field="apur-matriz" /></p>
    {!summary.matriz.length ? <EmptyState title="Sem filiais" description="Nenhuma ocorrência de apuração cadastrada nas empresas da UF." />
      : <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Empresa</th><th className="p-2">Situação</th><th className="p-2 text-center">C03 · vínculo</th><th className="p-2 text-center">C04 · padrão</th><th className="p-2 pr-3 text-center">C08 · manual</th></tr></thead>
        <tbody>{summary.matriz.map((line) => <tr key={line.nroempresa} className="border-t border-slate-100">
          <td className="p-2 pl-3 font-semibold tabular-nums">{line.nroempresa}{line.nroempresa === summary.emp && <span className="ml-1 text-xs font-normal text-slate-500">(selecionada)</span>}</td>
          <td className="p-2"><span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold")}><span className={cn("size-2.5 rounded-full", STATUS_STYLE[line.status].dot)} />{STATUS_STYLE[line.status].label}</span></td>
          {(["C03", "C04", "C08"] as const).map((code) => <td key={code} className="p-1 text-center last:pr-3">
            {line[code] ? <button type="button" onClick={() => openValidation(code, line.nroempresa)} className={cn("w-full rounded px-2 py-1 tabular-nums", CELL(line[code]))}>{number(line[code])}</button> : <span className={CELL(0)}>✓</span>}
          </td>)}
        </tr>)}</tbody>
      </table>}
  </Card>;
}

function Conciliacao({ summary }: { summary: ApurSummary }) {
  return <div className="space-y-3">
    <Card data-help="apur-conciliacao" className="overflow-x-auto">
      <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Valor que o cadastro gera (soma da coluna da fórmula nas notas do mês) × valor lançado na apuração, por código e subitem (C05). <FieldHelp screen="sped" field="apur-conciliacao" /></p>
      {!summary.conciliacao.length ? <EmptyState title="Nada a conciliar" description="Nenhum código de ajuste configurado gerou valor ou lançamento no mês." />
        : <table className="w-full min-w-[880px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2">Subitem · motivo</th><th className="p-2">Origem do lançamento</th><th className="p-2 text-right">Itens</th><th className="p-2 text-right">Esperado</th><th className="p-2 text-right">Lançado</th><th className="p-2 pr-3 text-right">Diferença</th></tr></thead>
          <tbody>{summary.conciliacao.map((line, index) => <tr key={`${line.codigo}-${line.subitem}-${index}`} className={cn("border-t border-slate-100", !line.ok && "bg-red-50/60")}>
            <td className="p-2 pl-3 font-mono">{line.codigo}</td>
            <td className="p-2 font-mono text-xs">{line.subitem ?? "—"} · {line.motivo ?? "—"}</td>
            <td className="p-2 text-xs text-slate-600">{line.origens || "—"}</td>
            <td className="p-2 text-right tabular-nums">{number(line.itens)}</td>
            <td className="p-2 text-right tabular-nums">{money(line.vlrEsperado)}</td>
            <td className="p-2 text-right tabular-nums">{money(line.vlrLancado)}</td>
            <td className={cn("p-2 pr-3 text-right font-semibold tabular-nums", line.ok ? "text-emerald-700" : "text-red-700")}>{line.ok ? "OK" : money(line.diferenca)}</td>
          </tr>)}</tbody>
        </table>}
    </Card>
    {summary.pares.length > 0 && <Card data-help="apur-pares" className="overflow-x-auto">
      <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Códigos em par (débito × estorno/crédito) precisam fechar no mesmo valor (C06). <FieldHelp screen="sped" field="apur-pares" /></p>
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2 text-right">Valor</th><th className="p-2">Par</th><th className="p-2 text-right">Valor</th><th className="p-2 pr-3">Situação</th></tr></thead>
        <tbody>{summary.pares.map((par) => <tr key={`${par.codigoA}-${par.codigoB}`} className="border-t border-slate-100">
          <td className="p-2 pl-3 font-mono">{par.codigoA}</td><td className="p-2 text-right tabular-nums">{money(par.vlrA)}</td>
          <td className="p-2 font-mono">{par.codigoB}</td><td className="p-2 text-right tabular-nums">{money(par.vlrB)}</td>
          <td className={cn("p-2 pr-3 text-xs font-semibold", par.ok ? "text-emerald-700" : "text-red-700")}>{par.ok ? "Fecha" : "Não fecha"}</td>
        </tr>)}</tbody>
      </table>
    </Card>}
  </div>;
}

function Telas({ summary, openValidation }: { summary: ApurSummary; openValidation: (code: string) => void }) {
  const byCode = new Map(summary.validacoes.map((item) => [item.validacao, item]));
  return <div data-help="apur-telas" className="grid gap-3 lg:grid-cols-2">
    {summary.telas.map((tela) => {
      const items = tela.validacoes.map((code) => byCode.get(code)).filter((item): item is NonNullable<typeof item> => !!item);
      const pending = items.filter((item) => item.status === "ERRO" || item.status === "ALERTA");
      return <Card key={tela.tela} className="p-3">
        <h3 className="flex items-center justify-between gap-2 text-sm font-semibold text-[#283456]">{tela.tela}
          <span className={cn("rounded-full px-2 py-0.5 text-xs", pending.length ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>{pending.length ? `${pending.length} a corrigir` : "Em ordem"}</span>
        </h3>
        <ul className="mt-2 space-y-1">{items.map((item) => <li key={item.validacao}>
          <button type="button" onClick={() => openValidation(item.validacao)} className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-slate-50">
            <span className={cn("size-2.5 shrink-0 rounded-full", STATUS_STYLE[item.status].dot)} />
            <span className="font-mono text-xs text-slate-500">{item.validacao}</span>
            <span className="flex-1 text-slate-800">{item.titulo}</span>
            <span className="text-xs tabular-nums text-slate-500">{item.status === "NAO_AVALIADA" ? "não avaliada" : number(item.ocorrencias)}</span>
          </button>
        </li>)}</ul>
      </Card>;
    })}
    <p className="flex items-center gap-1 text-xs text-slate-500 lg:col-span-2">Corrija na ordem das telas: primeiro o cadastro da observação, depois a empresa e por fim a apuração. Cada ocorrência traz a instrução passo a passo. <FieldHelp screen="sped" field="apur-telas" /></p>
  </div>;
}

const SUGGESTION_STATUS: Record<ApurSuggestion["status"], [string, string]> = {
  GERADA: ["Gerada", "bg-slate-100 text-slate-700"], BAIXADA: ["Script baixado", "bg-blue-100 text-blue-800"],
  APLICADA: ["Aplicada", "bg-emerald-100 text-emerald-800"], REVERTIDA: ["Revertida", "bg-amber-100 text-amber-800"],
};

function Sugestoes({ runId }: { runId: string }) {
  const client = useQueryClient();
  const suggestions = useQuery({ queryKey: ["sped", "apur-suggestions", runId], queryFn: () => spedAdjustmentsService.suggestions(runId) });
  const [open, setOpen] = useState<ApurSuggestion | null>(null);
  const download = useMutation({
    mutationFn: (suggestion: ApurSuggestion) => spedAdjustmentsService.downloadScript(runId, suggestion),
    onSuccess: () => client.invalidateQueries({ queryKey: ["sped", "apur-suggestions", runId] }),
  });
  return <Card data-help="apur-sugestoes" className="overflow-x-auto">
    <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Para cada código não configurado (C00) ou CGO faltando (C10): a ficha para preencher na tela “Cadastro Observação” e um script .sql para o DBA revisar. Nada é executado no cliente. <FieldHelp screen="sped" field="apur-sugestoes" /></p>
    {download.isError && <div className="p-2"><ErrorState message={getApiErrorMessage(download.error)} /></div>}
    {suggestions.isError ? <div className="p-3"><ErrorState message={getApiErrorMessage(suggestions.error)} /></div>
      : !suggestions.data ? <PageLoader />
      : !suggestions.data.length ? <EmptyState title="Nenhuma sugestão" description="Todos os códigos exigidos estão configurados e com os CGOs do período." />
      : <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2">Sugestão</th><th className="p-2">Pendências</th><th className="p-2">Situação</th><th className="p-2 pr-3 text-right">Ações</th></tr></thead>
        <tbody>{suggestions.data.map((item) => <tr key={item.id} className="border-t border-slate-100 align-top">
          <td className="p-2 pl-3 font-mono">{item.codigo}</td>
          <td className="p-2">{item.tipo === "NAO_CONFIGURADO" ? "Configurar o código na observação" : `Vincular ${item.ficha.cgos.length} CGO(s) à observação`}<span className="block text-xs text-slate-500">{item.ficha.geral.descricao}</span></td>
          <td className="p-2 text-xs">{item.pendencias.length ? <span className="text-amber-800">{item.pendencias.length} a completar</span> : <span className="text-emerald-700">Nenhuma</span>}</td>
          <td className="p-2"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", SUGGESTION_STATUS[item.status][1])}>{SUGGESTION_STATUS[item.status][0]}</span></td>
          <td className="p-2 pr-3"><div className="flex justify-end gap-1">
            <Button variant="secondary" onClick={() => setOpen(item)}><FileCode2 size={13} />Ficha</Button>
            <Button variant="secondary" onClick={() => download.mutate(item)} disabled={download.isPending}><Download size={13} />.sql</Button>
          </div></td>
        </tr>)}</tbody>
      </table>}
    {open && <SuggestionDialog suggestion={open} onClose={() => setOpen(null)} onDownload={() => download.mutate(open)} downloading={download.isPending} />}
  </Card>;
}

function SuggestionDialog({ suggestion, onClose, onDownload, downloading }: { suggestion: ApurSuggestion; onClose: () => void; onDownload: () => void; downloading: boolean }) {
  const [view, setView] = useState<"ficha" | "script">("ficha");
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  const { geral, sped, cgos } = suggestion.ficha;
  return <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/30 p-4" onClick={onClose}>
    <div data-help="apur-ficha" role="dialog" aria-label="Sugestão de cadastro" onClick={(event) => event.stopPropagation()} className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div>
          <p className="text-xs font-semibold uppercase text-slate-500">{suggestion.tipo === "NAO_CONFIGURADO" ? "C00 · código não configurado" : "C10 · CGO faltando"}</p>
          <h2 className="mt-1 text-base font-semibold text-[#283456]">{suggestion.codigo} · {geral.descricao}</h2>
        </div>
        <Button variant="ghost" aria-label="Fechar" onClick={onClose}><X size={16} /></Button>
      </header>
      <div className="flex gap-1 border-b border-slate-200 px-4">
        {([["ficha", "Ficha de cadastro"], ["script", "Script e rollback"]] as const).map(([id, label]) => <button key={id} type="button" onClick={() => setView(id)} className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-semibold", view === id ? "border-[#075d70] text-[#075d70]" : "border-transparent text-slate-500")}>{label}</button>)}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
        {suggestion.pendencias.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900"><p className="mb-1 text-xs font-semibold uppercase">Complete antes de cadastrar</p><ul className="list-disc pl-5">{suggestion.pendencias.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        {view === "ficha" ? <>
          <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Cadastro Observação · geral</h3>
            <p className="rounded-lg bg-slate-50 p-2">{geral.codobservacao ? `Observação ${geral.codobservacao}` : "Nova observação"}{geral.reaproveitaObservacao ? " (já existe: reaproveitar, não criar outra)" : ""}</p>
          </section>
          <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Aba SPED</h3>
            <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-slate-50 p-2 sm:grid-cols-2">{sped.map((field) => <div key={field.campo} className="flex justify-between gap-2 border-b border-slate-200/70 py-0.5"><dt className="text-slate-500">{field.campo}</dt><dd className="font-mono font-semibold">{field.valor}</dd></div>)}</dl>
          </section>
          {cgos.length > 0 && <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Aba CGO · vincular</h3>
            <table className="w-full text-sm"><thead className="text-left text-xs text-slate-500"><tr><th className="py-1">CGO</th><th className="py-1 text-right">Itens no mês</th><th className="py-1 text-right">Valor</th></tr></thead>
              <tbody>{cgos.map((cgo) => <tr key={cgo.cgo} className="border-t border-slate-100"><td className="py-1 font-mono">{cgo.cgo}</td><td className="py-1 text-right tabular-nums">{number(cgo.itens)}</td><td className="py-1 text-right tabular-nums">{money(cgo.valor)}</td></tr>)}</tbody>
            </table>
          </section>}
        </> : <>
          <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Script (revisar com o DBA)</h3><pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{suggestion.script}</pre></section>
          <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Rollback</h3><pre className="max-h-40 overflow-auto rounded-lg bg-slate-100 p-3 text-xs text-slate-800">{suggestion.rollback}</pre></section>
        </>}
        {suggestion.avisos.length > 0 && <details className="rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-900"><summary className="cursor-pointer text-xs font-semibold">Avisos antes de aplicar</summary><ul className="mt-1 list-disc pl-5">{suggestion.avisos.map((item) => <li key={item}>{item}</li>)}</ul></details>}
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-slate-200 p-3">
        <span className="text-xs text-slate-500">“Aplicar no cliente” pelo Connector chega numa próxima fase.</span>
        <Button onClick={onDownload} disabled={downloading}><Download size={14} />{downloading ? "Baixando..." : "Baixar .sql"}</Button>
      </footer>
    </div>
  </div>;
}

const REGISTRO: Record<string, string> = { E: "E111 (apuração ICMS)", C: "C197 (documento)", A: "Ambos" };
const INDVALOR: Record<number, string> = { 64: "FCP", 67: "Isento", 22: "Contábil", 68: "Outras", 2: "ICMS ST", 9: "ICMS ST retido" };

function ApurRules({ uf, summary }: { uf: string; summary: ApurSummary }) {
  const rules = useQuery({ queryKey: ["sped", "apur-rules", uf], queryFn: () => spedAdjustmentsService.apurRules(uf) });
  const configured = new Map(summary.regras.map((item) => [`${item.codigo}|${item.registro}`, item.configurado]));
  return <Card data-help="apur-regras" className="overflow-x-auto">
    <p className="flex items-center gap-1 border-b border-slate-200 p-2 text-xs text-slate-500">Regras de {uf}: como cada código de ajuste deve estar configurado na observação e quando é obrigatório. <FieldHelp screen="sped" field="apur-regras" /></p>
    {rules.isError ? <div className="p-3"><ErrorState message={getApiErrorMessage(rules.error)} /></div>
      : !rules.data ? <PageLoader />
      : !rules.data.length ? <EmptyState title={`Sem regras para ${uf}`} description="Só as conferências de cadastro (C01 a C09) têm efeito. Peça à equipe ConciliaERP a carga das regras desta UF." />
      : <table className="w-full min-w-[960px] text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2 pl-3">Código</th><th className="p-2">Descrição</th><th className="p-2">Configuração esperada</th><th className="p-2">Obrigatório</th><th className="p-2">Neste mês</th><th className="p-2">Situação</th><th className="p-2 pr-3">Vigência</th></tr></thead>
        <tbody>{rules.data.map((rule) => {
          const isConfigured = configured.get(`${rule.codigo}|${rule.registro}`);
          return <tr key={rule.id} className="border-t border-slate-100 align-top">
            <td className="p-2 pl-3 font-mono">{rule.codigo}<span className="block text-xs text-slate-500">{REGISTRO[rule.registro] ?? rule.registro}{rule.global ? "" : " · do cliente"}</span></td>
            <td className="p-2">{rule.descricao}{rule.fundamentoLegal && <span className="block text-xs text-slate-500">{rule.fundamentoLegal}</span>}{rule.codigoPar && <span className="block text-xs text-slate-500">Par: {rule.codigoPar}</span>}</td>
            <td className="p-2 text-xs">{[rule.codmotivo != null && `Motivo ${rule.codmotivo}`, rule.indvalor != null && `Fórmula ${rule.indvalor} (${INDVALOR[rule.indvalor] ?? "?"})`, rule.indgeradetalh && `Detalhamento ${rule.indgeradetalh}`, rule.indusacodajustenfe && `Cód. NF-e ${rule.indusacodajustenfe}`].filter(Boolean).join(" · ") || "—"}</td>
            <td className="p-2 text-xs">{!rule.obrigatorio ? "Não" : rule.condicao === "SEMPRE" ? "Sempre" : "Se houver valor no mês"}<span className="block text-slate-500">{rule.criterioCgo === "LISTA" ? `CGOs ${rule.cgos.join(", ")}` : rule.criterioCgo.replaceAll("_", " ").toLowerCase()}</span></td>
            <td className="p-2 text-xs">{isConfigured === undefined ? "—" : isConfigured ? <span className="text-emerald-700">Configurado</span> : <span className="text-red-700">Não configurado</span>}</td>
            <td className="p-2"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", rule.statusRegra === "VALIDADA_CLIENTE" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>{rule.statusRegra === "VALIDADA_CLIENTE" ? "Validada" : "Pendente de consultor"}</span></td>
            <td className="p-2 pr-3 text-xs">{day(rule.vigenciaIni)} a {rule.vigenciaFim ? day(rule.vigenciaFim) : "atual"}</td>
          </tr>;
        })}</tbody>
      </table>}
  </Card>;
}

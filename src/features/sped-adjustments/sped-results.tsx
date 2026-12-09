"use client";

// Grade de ocorrências de uma validação. Nas validações com CGO na chave, abre por níveis:
// CGO → CFOP → ocorrências (na V01 cada ocorrência é um dia, para achar quando o problema começou).
// A instrução de cadastro de cada ocorrência abre num popup.

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Copy, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button, EmptyState, ErrorState, InlineLoader, PageLoader } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import { getApiErrorMessage } from "@/services/api/client";
import { spedAdjustmentsService, type SpedGroupRow, type SpedPage, type SpedResultRow } from "@/services/sped-adjustments.service";
import { DRILL_VALIDATIONS, SEVERITY_BADGE, day, money, number } from "./sped-format";

const PAGE_SIZE = 50;

// Na apuração (C00–C10) não há drill por CGO; as colunas mostram empresa/subitem/motivo e esperado × lançado.
// `nroempresa` filtra a grade a uma filial (vem da matriz das filiais).
export function SpedResults({ runId, validacao, titulo, apuracao = false, nroempresa }: { runId: string; validacao: string; titulo: string; apuracao?: boolean; nroempresa?: number }) {
  const drill = !apuracao && DRILL_VALIDATIONS.has(validacao);
  const [cgo, setCgo] = useState<string | null>(null);
  const [cfop, setCfop] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<SpedResultRow | null>(null);
  // Trocar de execução ou de validação recria o componente (key no pai), voltando ao primeiro nível.

  const level: "cgo" | "cfop" | "rows" = !drill ? "rows" : cgo === null ? "cgo" : cfop === null ? "cfop" : "rows";
  const query = useQuery({
    queryKey: ["sped", "results", runId, validacao, level, cgo, cfop, nroempresa, page],
    queryFn: (): Promise<SpedPage<SpedResultRow | SpedGroupRow>> => level === "rows"
      ? spedAdjustmentsService.results<SpedResultRow>(runId, { validacao, cgo: cgo ?? undefined, cfop: cfop ?? undefined, nroempresa, page, pageSize: PAGE_SIZE })
      : spedAdjustmentsService.results<SpedGroupRow>(runId, { validacao, cgo: cgo ?? undefined, groupBy: level, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE)) : 1;
  const go = (next: { cgo?: string | null; cfop?: string | null }) => { if ("cgo" in next) setCgo(next.cgo ?? null); if ("cfop" in next) setCfop(next.cfop ?? null); setPage(1); };

  return <>
    <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 p-2 text-sm">
      <button type="button" className={cn("font-semibold", drill && cgo !== null ? "text-[#176a84] hover:underline" : "text-slate-800")} onClick={() => go({ cgo: null, cfop: null })}>{validacao} · {titulo}{nroempresa !== undefined ? ` · empresa ${nroempresa}` : ""}</button>
      {cgo !== null && <><ChevronRight size={14} className="text-slate-400" /><button type="button" className={cn(cfop !== null ? "text-[#176a84] hover:underline" : "text-slate-800")} onClick={() => go({ cfop: null })}>CGO {cgo || "—"}</button></>}
      {cfop !== null && <><ChevronRight size={14} className="text-slate-400" /><span className="text-slate-800">CFOP {cfop || "—"}</span></>}
      {drill && <FieldHelp screen="sped" field="drill" />}
      {query.isFetching && <InlineLoader label="" />}
    </div>

    <div data-help="sped-ocorrencias" className="overflow-x-auto">
      {query.isError ? <div className="p-3"><ErrorState message={getApiErrorMessage(query.error)} /></div>
        : !query.data ? <PageLoader />
        : !query.data.items.length ? <EmptyState title="Nenhuma ocorrência" description="Esta validação não encontrou problemas no período." />
        : level !== "rows" ? <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>
              <th className="p-2 pl-3">{level === "cgo" ? "CGO" : "CFOP"}</th><th className="p-2 text-right">Ocorrências</th><th className="p-2 text-right">Itens</th><th className="p-2 text-right">Valor contábil</th><th className="p-2 pr-3 text-right">Valor afetado</th>
            </tr></thead>
            <tbody>{(query.data.items as SpedGroupRow[]).map((row, index) => <tr key={`${row.chave}-${index}`} onClick={() => go(level === "cgo" ? { cgo: row.chave ?? "" } : { cfop: row.chave ?? "" })} className="cursor-pointer border-t border-slate-100 hover:bg-cyan-50/50">
              <td className="p-2 pl-3 font-mono font-semibold text-[#176a84]">{row.chave ?? "—"}</td>
              <td className="p-2 text-right tabular-nums">{number(row.ocorrencias)}</td>
              <td className="p-2 text-right tabular-nums">{number(row.qtdItens)}</td>
              <td className="p-2 text-right tabular-nums">{money(row.vlrContabil)}</td>
              <td className="p-2 pr-3 text-right tabular-nums">{money(row.vlrAfetado)}</td>
            </tr>)}</tbody>
          </table>
        : apuracao ? <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>
              <th className="p-2 pl-3">Severidade</th><th className="p-2">Empresa</th><th className="p-2">Chave</th><th className="p-2">Ocorrência</th><th className="p-2 text-right">Esperado</th><th className="p-2 text-right">Lançado</th><th className="p-2 pr-3 text-right">Valor afetado <FieldHelp screen="sped" field="apur-valores" /></th>
            </tr></thead>
            <tbody>{(query.data.items as SpedResultRow[]).map((row, index) => <tr key={row.id} onClick={() => setOpen(row)} className="cursor-pointer border-t border-slate-100 align-top hover:bg-cyan-50/50">
              <td className="p-2 pl-3"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", SEVERITY_BADGE[row.severidade])}>{row.severidade}</span></td>
              <td className="p-2 tabular-nums">{row.nroempresa ?? "—"}</td>
              <td className="p-2 font-mono text-xs text-slate-700">{keyText(row)}</td>
              <td className="p-2"><button type="button" data-help-prepare={index === 0 ? "sped-abrir-instrucao" : undefined} onClick={(event) => { event.stopPropagation(); setOpen(row); }} className="line-clamp-2 text-left text-slate-800">{row.mensagem}</button></td>
              <td className="p-2 text-right tabular-nums">{row.vlrEsperado == null ? "—" : money(row.vlrEsperado)}</td>
              <td className="p-2 text-right tabular-nums">{row.vlrLancado == null ? "—" : money(row.vlrLancado)}</td>
              <td className="p-2 pr-3 text-right tabular-nums">{money(row.vlrAfetado)}</td>
            </tr>)}</tbody>
          </table>
        : <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr>
              <th className="p-2 pl-3">Severidade</th><th className="p-2">Chave</th><th className="p-2">Ocorrência</th><th className="p-2 text-right">Itens</th><th className="p-2 text-right">Valor contábil</th><th className="p-2 pr-3 text-right">Valor afetado <FieldHelp screen="sped" field="valor-afetado" /></th>
            </tr></thead>
            <tbody>{(query.data.items as SpedResultRow[]).map((row, index) => <tr key={row.id} onClick={() => setOpen(row)} className="cursor-pointer border-t border-slate-100 align-top hover:bg-cyan-50/50">
              <td className="p-2 pl-3"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", SEVERITY_BADGE[row.severidade])}>{row.severidade}</span></td>
              <td className="p-2 font-mono text-xs text-slate-700">{keyText(row)}</td>
              <td className="p-2"><button type="button" data-help-prepare={index === 0 ? "sped-abrir-instrucao" : undefined} onClick={(event) => { event.stopPropagation(); setOpen(row); }} className="line-clamp-2 text-left text-slate-800">{row.mensagem}</button></td>
              <td className="p-2 text-right tabular-nums">{number(row.qtdItens)}</td>
              <td className="p-2 text-right tabular-nums">{money(row.vlrContabil)}</td>
              <td className="p-2 pr-3 text-right tabular-nums">{money(row.vlrAfetado)}</td>
            </tr>)}</tbody>
          </table>}
    </div>

    {query.data && query.data.total > PAGE_SIZE && <div className="flex items-center justify-end gap-2 border-t border-slate-200 p-2 text-sm text-slate-600">
      <span>{number(query.data.total)} linhas · página {page} de {number(pages)}</span>
      <Button variant="secondary" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></Button>
      <Button variant="secondary" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></Button>
    </div>}

    {open && <InstructionDialog row={open} onClose={() => setOpen(null)} />}
  </>;
}

function keyText(row: SpedResultRow) {
  return [row.codigo, row.subitem && `Subitem ${row.subitem}`, row.motivo && `Motivo ${row.motivo}`, row.cgo && `CGO ${row.cgo}`, row.cfop && `CFOP ${row.cfop}`, row.obs && `Obs ${row.obs}`, row.dia && day(row.dia), row.tipo].filter(Boolean).join(" · ") || "—";
}

function InstructionDialog({ row, onClose }: { row: SpedResultRow; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  const copy = async () => { if (!row.instrucao) return; await navigator.clipboard.writeText(row.instrucao); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/30 p-4" onClick={onClose}>
    <div data-help="sped-instrucao" role="dialog" aria-label="Instrução de cadastro" onClick={(event) => event.stopPropagation()} className="w-full max-w-xl rounded-xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div>
          <p className="text-xs font-semibold uppercase text-slate-500">{row.validacao} · <span className={cn("rounded-full px-2 py-0.5", SEVERITY_BADGE[row.severidade])}>{row.severidade}</span></p>
          <h2 className="mt-1 text-base font-semibold text-[#283456]">{row.nroempresa != null ? `Empresa ${row.nroempresa} · ` : ""}{keyText(row)}</h2>
        </div>
        <Button variant="ghost" aria-label="Fechar" onClick={onClose}><X size={16} /></Button>
      </header>
      <div className="space-y-4 p-4 text-sm">
        <section><h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">O que foi encontrado</h3><p className="text-slate-800">{row.mensagem}</p></section>
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
          <div><dt className="text-slate-500">Itens</dt><dd className="font-semibold tabular-nums">{number(row.qtdItens)}</dd></div>
          {row.vlrEsperado != null || row.vlrLancado != null
            ? <div><dt className="text-slate-500">Esperado × lançado</dt><dd className="font-semibold tabular-nums">{row.vlrEsperado == null ? "—" : money(row.vlrEsperado)} × {row.vlrLancado == null ? "—" : money(row.vlrLancado)}</dd></div>
            : <div><dt className="text-slate-500">Valor contábil</dt><dd className="font-semibold tabular-nums">{money(row.vlrContabil)}</dd></div>}
          <div><dt className="text-slate-500">Valor afetado</dt><dd className="font-semibold tabular-nums">{money(row.vlrAfetado)}</dd></div>
        </dl>
        {row.instrucao && <section>
          <div className="mb-1 flex items-center justify-between"><h3 className="text-xs font-semibold uppercase text-slate-500">Instrução de cadastro no Consinco</h3><Button variant="ghost" onClick={copy}><Copy size={13} />{copied ? "Copiada" : "Copiar"}</Button></div>
          <p className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-slate-800">{row.instrucao}</p>
        </section>}
      </div>
    </div>
  </div>;
}

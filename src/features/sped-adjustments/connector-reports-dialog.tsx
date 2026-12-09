"use client";

// Relatórios do Connector desktop "BI" (backend: src/sped-adjustments/connector-report-settings.service.ts).
// Por relatório: ligado/desligado e onde fica o resultado — LOCAL (só no Connector) ou API (o Connector
// também envia o resultado pronto para esta tela). Gravar exige administrador.

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button, ErrorState, PageLoader, dateTime } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import { getApiErrorMessage } from "@/services/api/client";
import { spedAdjustmentsService, type ConnectorReportSetting } from "@/services/sped-adjustments.service";

export function ConnectorReportsDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["sped", "connector-reports"], queryFn: spedAdjustmentsService.reportSettings });
  const save = useMutation({
    mutationFn: (body: { reportCode: string; enabled: boolean; mode: "LOCAL" | "API" }) => spedAdjustmentsService.saveReportSetting(body),
    onSuccess: (rows) => client.setQueryData(["sped", "connector-reports"], rows),
  });
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [onClose]);
  const update = (row: ConnectorReportSetting, change: Partial<Pick<ConnectorReportSetting, "enabled" | "mode">>) => save.mutate({ reportCode: row.reportCode, enabled: change.enabled ?? row.enabled, mode: change.mode ?? row.mode });

  return <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/30 p-4" onClick={onClose}>
    <div data-help="sped-connector-relatorios" role="dialog" aria-label="Relatórios no Connector" onClick={(event) => event.stopPropagation()} className="w-full max-w-2xl rounded-xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div>
          <h2 className="flex items-center gap-1 text-base font-semibold text-[#283456]">Relatórios no Connector desktop <FieldHelp screen="sped" field="connector-relatorios" /></h2>
          <p className="mt-1 text-sm text-slate-600">Os relatórios rodam na máquina do cliente, direto no Consinco (somente leitura). Escolha se o resultado fica só no Connector ou também vem para esta tela.</p>
        </div>
        <Button variant="ghost" aria-label="Fechar" onClick={onClose}><X size={16} /></Button>
      </header>
      <div className="space-y-3 p-4">
        {save.isError && <ErrorState message={getApiErrorMessage(save.error)} />}
        {settings.isError ? <ErrorState message={getApiErrorMessage(settings.error)} />
          : !settings.data ? <PageLoader />
          : settings.data.map((row) => <div key={row.reportCode} className="rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800">{row.titulo}</p>
                <p className="text-sm text-slate-600">{row.descricao}</p>
                <p className="mt-1 text-xs text-slate-500">Consultas: {row.consultas}</p>
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={row.enabled} disabled={save.isPending} onChange={(event) => update(row, { enabled: event.target.checked })} className="size-4 accent-[#075d70]" />
                Disponível no Connector
              </label>
            </div>
            <div className={cn("mt-2 inline-flex rounded-md border border-slate-300 p-0.5 text-xs font-semibold", !row.enabled && "opacity-50")} role="radiogroup" aria-label={`Destino do resultado de ${row.titulo}`}>
              {([["LOCAL", "Só no Connector"], ["API", "Connector + web (API)"]] as const).map(([mode, label]) => <button key={mode} type="button" role="radio" aria-checked={row.mode === mode} disabled={!row.enabled || save.isPending} onClick={() => update(row, { mode })}
                className={cn("rounded px-3 py-1", row.mode === mode ? "bg-[#075d70] text-white" : "text-slate-600 hover:bg-slate-100")}>{label}</button>)}
            </div>
            {row.updatedAt && <p className="mt-1 text-xs text-slate-400">Alterado em {dateTime(row.updatedAt)}</p>}
          </div>)}
        <p className="text-xs text-slate-500">O Connector lê esta configuração ao abrir a aba Relatórios. No modo “Só no Connector” nenhum dado do relatório sai da máquina do cliente.</p>
      </div>
    </div>
  </div>;
}

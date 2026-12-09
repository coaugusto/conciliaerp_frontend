"use client";

// Painel "Instruções de cadastro": uma ficha por observação, no mesmo layout da tela "Cadastro
// Observação" do Consinco (Observação; aba SPED com Registro, Código de ajuste, Fórmula, Usa Cód.
// Ajuste NFe e CGOs vinculados). Os campos a alterar aparecem destacados, com o valor sugerido.

import { cn } from "@/utils/cn";
import { Card, EmptyState } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import type { SpedPanelObservation } from "@/services/sped-adjustments.service";

const CGO_STYLE = {
  OK: "bg-slate-100 text-slate-700",
  VINCULAR: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300",
  REVISAR: "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
} as const;
const CGO_TITLE = { OK: "Vinculado", VINCULAR: "Vincular este CGO", REVISAR: "Revisar o vínculo" } as const;

const yesNo = (value: string | null) => (value === "S" ? "Sim" : value === "N" ? "Não" : value ?? "—");

export function SpedInstructions({ painel }: { painel: SpedPanelObservation[] }) {
  if (!painel.length) return <Card><EmptyState title="Nada a alterar" description="Nenhuma observação precisa de ajuste de cadastro neste período." /></Card>;
  return <div data-help="sped-instrucoes" className="space-y-3">
    {painel.map((entry) => {
      const changed = new Set(entry.alteracoes.map((change) => change.campo));
      const mark = (field: string) => changed.has(field) ? "bg-amber-50 font-semibold text-amber-900 ring-1 ring-inset ring-amber-300" : "";
      return <Card key={entry.codobs ?? entry.descricao ?? "nova"} className="overflow-hidden">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm">
          <span className="text-xs uppercase text-slate-500">Observação</span>
          <span className="font-mono font-semibold text-[#283456]">{entry.codobs ?? "Nova"}</span>
          <span className="text-slate-700">{entry.descricao ?? ""}</span>
        </div>
        <div className="px-3 pt-2 text-xs font-semibold uppercase text-[#176a84]">Aba SPED</div>
        <div className="overflow-x-auto p-3 pt-1">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-slate-500"><tr>
              <th className="p-1.5">Registro</th><th className="p-1.5">Código de ajuste</th><th className="p-1.5">Fórmula <FieldHelp screen="sped" field="formula" /></th><th className="p-1.5">Usa Cód. Ajuste NFe</th><th className="p-1.5">Gera E115</th><th className="p-1.5">CGOs vinculados</th>
            </tr></thead>
            <tbody>{entry.linhas.map((line, index) => <tr key={line.seqsped ?? index} className="border-t border-slate-100 align-top">
              <td className={cn("p-1.5", mark("Registro"))}>{line.registro ?? "—"}</td>
              <td className={cn("p-1.5 font-mono", mark("Código de ajuste"))}>{line.codigo ?? "—"}</td>
              <td className="p-1.5">{line.formula ?? "—"}{line.formulaDescricao && <span className="block text-xs text-slate-500">{line.formulaDescricao}</span>}</td>
              <td className={cn("p-1.5", mark("Usa Cód. Ajuste NFe"))}>{yesNo(line.usaNfe)}</td>
              <td className="p-1.5">{yesNo(line.geraE115)}</td>
              <td className={cn("p-1.5", mark("CGOs vinculados"))}><div className="flex flex-wrap gap-1">
                {line.cgos.length ? line.cgos.map((cgo) => <span key={cgo.cgo} title={CGO_TITLE[cgo.situacao]} className={cn("rounded px-1.5 py-0.5 font-mono text-xs", CGO_STYLE[cgo.situacao])}>{cgo.situacao === "VINCULAR" ? "+ " : ""}{cgo.cgo}</span>) : <span className="text-slate-400">nenhum</span>}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 p-3">
          <p className="mb-1 text-xs font-semibold uppercase text-slate-500">O que alterar</p>
          <ul className="space-y-1 text-sm">{entry.alteracoes.map((change, index) => <li key={index} className="flex flex-wrap gap-x-2">
            <span className="rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-600">{change.validacao}</span>
            <span className="font-semibold text-slate-800">{change.campo}:</span>
            {change.atual && <span className="text-slate-500 line-through decoration-slate-400">{change.atual}</span>}
            <span className="text-emerald-800">→ {change.sugerido}</span>
            <span className="text-xs text-slate-500">({change.motivo})</span>
          </li>)}</ul>
        </div>
      </Card>;
    })}
  </div>;
}

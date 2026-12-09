"use client";

// Validador SPED (src/features/sped-adjustments): dois módulos na mesma tela — códigos de ajuste do
// E115 e check-up da apuração do ICMS (C00–C10) — e a configuração dos relatórios do Connector desktop.
// Ajuda da tela: backend src/help-assistant/docs/sped.ts.
import { useState } from "react";
import { MonitorCog } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/shared/ui";
import { FieldHelp } from "@/components/help/field-help";
import { ApurPage } from "@/features/sped-adjustments/apur-page";
import { ConnectorReportsDialog } from "@/features/sped-adjustments/connector-reports-dialog";
import { SpedPage } from "@/features/sped-adjustments/sped-page";

type Modulo = "E115" | "APURACAO";
const MODULOS: Array<[Modulo, string]> = [["E115", "Códigos de ajuste (E115)"], ["APURACAO", "Check-up da apuração"]];

export default function ValidadorSpedPage() {
  const [modulo, setModulo] = useState<Modulo>("E115");
  const [settings, setSettings] = useState(false);
  return <>
    <div data-help="sped-modulos" className="mb-3 flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm font-semibold" role="tablist" aria-label="Módulo do validador">
        {MODULOS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={modulo === id} onClick={() => setModulo(id)} data-help-prepare={id === "APURACAO" ? "sped-abrir-apuracao" : undefined}
          className={cn("rounded-md px-3 py-1.5", modulo === id ? "bg-[#075d70] text-white" : "text-slate-600 hover:bg-slate-100")}>{label}</button>)}
      </div>
      <FieldHelp screen="sped" field="modulo" />
      <Button data-help="sped-connector-config" variant="secondary" className="ml-auto" onClick={() => setSettings(true)}><MonitorCog size={14} />Relatórios no Connector</Button>
    </div>
    {modulo === "E115" ? <SpedPage /> : <ApurPage />}
    {settings && <ConnectorReportsDialog onClose={() => setSettings(false)} />}
  </>;
}

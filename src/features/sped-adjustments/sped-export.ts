import type { SpedExport, SpedResultRow, SpedSummary } from "@/services/sped-adjustments.service";
import { QUERY_LABEL, STATUS_STYLE, day } from "./sped-format";

// Exportação do Validador SPED para anexar ao chamado TOTVS ou entregar ao cliente.
// - Excel: resumo, todas as ocorrências (com a instrução), E115 simulado, instruções por observação
//   e o retorno de cada consulta.
// - PDF: resumo, instruções de cadastro por observação e as primeiras ocorrências (a lista
//   completa vai no Excel).

const PDF_ROWS = 400;
const HEADER_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF075D70" } };
const STATUS_FILL: Record<string, string> = { ERRO: "FFFFC7CE", ALERTA: "FFFFEB9C", INFO: "FFDDEBF7", OK: "FFC6EFCE", NAO_AVALIADA: "FFEDEDED" };

const fileName = (data: SpedExport, extension: string) => `validador-sped-${data.run.uf.toLowerCase()}-emp${data.run.nroempresa}-${data.run.dtaini.slice(0, 7)}.${extension}`;
const companyName = (data: SpedExport) => data.run.company ? `${data.run.company.tradeName || data.run.company.legalName} (CNPJ ${data.run.company.document})` : "—";
const period = (data: SpedExport) => `${day(data.run.dtaini)} a ${day(data.run.dtafim)}`;
const keyText = (row: SpedResultRow) => [row.cgo && `CGO ${row.cgo}`, row.cfop && `CFOP ${row.cfop}`, row.codigo, row.obs && `Obs ${row.obs}`, row.dia && day(row.dia)].filter(Boolean).join(" · ");

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportSpedXlsx(data: SpedExport) {
  const ExcelJS = (await import("exceljs")).default;
  const resumo = data.run.resumo as SpedSummary;
  const workbook = new ExcelJS.Workbook();
  const header = (sheet: import("exceljs").Worksheet, columns: Array<{ header: string; key: string; width: number }>) => {
    sheet.columns = columns;
    sheet.getRow(1).eachCell((cell) => { cell.fill = HEADER_FILL; cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  };

  const summary = workbook.addWorksheet("Resumo");
  summary.columns = [{ width: 12 }, { width: 52 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 18 }, { width: 18 }];
  summary.addRows([
    ["Validador de Códigos de Ajuste SPED — E115 simulado"], [],
    ["Empresa", companyName(data)], ["Nº empresa", data.run.nroempresa], ["UF", data.run.uf], ["Período", period(data)],
    ["Executado em", new Date(data.run.executadoEm).toLocaleString("pt-BR")],
    ["Fora do E115", `${resumo.foraDoE115.qtdItens.toLocaleString("pt-BR")} itens · valor contábil ${resumo.foraDoE115.vlrContabil.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`], [],
    ["Validação", "Descrição", "Situação", "Ocorrências", "Itens", "Valor contábil", "Valor afetado"],
  ]);
  summary.getRow(1).font = { bold: true, size: 14 };
  summary.getRow(10).eachCell((cell) => { cell.fill = HEADER_FILL; cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; });
  for (const item of resumo.validacoes) {
    const row = summary.addRow([item.validacao, item.titulo, STATUS_STYLE[item.status].label, item.ocorrencias, item.qtdItens, item.vlrContabil, item.vlrAfetado]);
    row.getCell(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[item.status] } };
    row.getCell(6).numFmt = row.getCell(7).numFmt = "#,##0.00";
  }
  if (resumo.avisos.length || resumo.colunasFaltando.length) {
    summary.addRow([]);
    for (const aviso of resumo.avisos) summary.addRow(["Aviso", aviso]);
    if (resumo.colunasFaltando.length) summary.addRow(["Colunas ausentes", resumo.colunasFaltando.join(", ")]);
  }

  const occurrences = workbook.addWorksheet("Ocorrências");
  header(occurrences, [
    { header: "Validação", key: "validacao", width: 10 }, { header: "Severidade", key: "severidade", width: 11 }, { header: "Tipo", key: "tipo", width: 18 },
    { header: "CGO", key: "cgo", width: 8 }, { header: "CFOP", key: "cfop", width: 8 }, { header: "Código", key: "codigo", width: 12 }, { header: "Observação", key: "obs", width: 12 }, { header: "Dia", key: "dia", width: 11 },
    { header: "Itens", key: "qtdItens", width: 10 }, { header: "Valor contábil", key: "vlrContabil", width: 15 }, { header: "Valor afetado", key: "vlrAfetado", width: 15 },
    { header: "Ocorrência", key: "mensagem", width: 70 }, { header: "Instrução de cadastro", key: "instrucao", width: 90 },
  ]);
  for (const item of data.items) {
    const row = occurrences.addRow({ ...item, dia: item.dia ? day(item.dia) : "" });
    row.getCell("severidade").fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[item.severidade] } };
    row.getCell("vlrContabil").numFmt = row.getCell("vlrAfetado").numFmt = "#,##0.00";
  }
  if (data.truncated) occurrences.addRow({ mensagem: "Lista limitada às primeiras 50.000 ocorrências." });

  const e115 = workbook.addWorksheet("E115 simulado");
  header(e115, [{ header: "Código", key: "codigo", width: 12 }, { header: "CFOP", key: "cfop", width: 8 }, { header: "Descrição", key: "descricao", width: 50 }, { header: "Fórmula", key: "formulas", width: 10 }, { header: "Itens", key: "itens", width: 10 }, { header: "Valor", key: "valor", width: 16 }, { header: "Linhas vigentes na tabela", key: "multiplicado", width: 22 }]);
  for (const line of resumo.e115) { const row = e115.addRow(line); row.getCell("valor").numFmt = "#,##0.00"; if (line.multiplicado > 1) row.getCell("multiplicado").fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL.ERRO } }; }

  const instructions = workbook.addWorksheet("Instruções de cadastro");
  header(instructions, [{ header: "Observação", key: "obs", width: 12 }, { header: "Descrição", key: "descricao", width: 36 }, { header: "Validação", key: "validacao", width: 10 }, { header: "Campo", key: "campo", width: 24 }, { header: "Atual", key: "atual", width: 40 }, { header: "Alterar para", key: "sugerido", width: 50 }, { header: "Motivo", key: "motivo", width: 40 }]);
  for (const entry of resumo.painel) for (const change of entry.alteracoes) instructions.addRow({ obs: entry.codobs ?? "Nova", descricao: entry.descricao ?? "", ...change });

  const queries = workbook.addWorksheet("Consultas");
  header(queries, [{ header: "Consulta", key: "nome", width: 28 }, { header: "Código", key: "codigo", width: 26 }, { header: "Situação", key: "status", width: 14 }, { header: "Linhas", key: "linhas", width: 10 }, { header: "Erro", key: "erro", width: 70 }]);
  for (const item of resumo.consultas ?? []) queries.addRow({ ...item, nome: QUERY_LABEL[item.codigo] ?? item.codigo });

  const buffer = await workbook.xlsx.writeBuffer();
  download(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName(data, "xlsx"));
}

/** A fonte padrão do PDF (WinAnsi) não tem seta nem travessão longo. */
const pdfText = (value: string) => value.replace(/→/g, "->").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/·/g, "-");

export async function exportSpedPdf(data: SpedExport) {
  const { jsPDF } = await import("jspdf");
  const resumo = data.run.resumo as SpedSummary;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  let y = margin;
  const ensure = (space: number) => { if (y + space > height - margin) { doc.addPage(); y = margin; } };
  const write = (text: string, options: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; gap?: number } = {}) => {
    doc.setFont("helvetica", options.bold ? "bold" : "normal");
    doc.setFontSize(options.size ?? 9);
    doc.setTextColor(...(options.color ?? [30, 41, 59]));
    const lines = doc.splitTextToSize(pdfText(text), width - margin * 2 - (options.indent ?? 0)) as string[];
    for (const line of lines) { ensure(5); doc.text(line, margin + (options.indent ?? 0), y); y += (options.size ?? 9) * 0.45; }
    y += options.gap ?? 1;
  };

  write("Validador de Códigos de Ajuste SPED - E115 simulado", { size: 15, bold: true, color: [40, 52, 86], gap: 3 });
  write(`Empresa: ${companyName(data)}   Nº empresa: ${data.run.nroempresa}   UF: ${data.run.uf}   Período: ${period(data)}`);
  write(`Executado em ${new Date(data.run.executadoEm).toLocaleString("pt-BR")}. Fora do E115: ${resumo.foraDoE115.qtdItens.toLocaleString("pt-BR")} itens, valor contábil ${resumo.foraDoE115.vlrContabil.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`, { gap: 4 });

  write("Resumo por validação", { size: 11, bold: true, gap: 2 });
  for (const item of resumo.validacoes) write(`${item.validacao}  [${STATUS_STYLE[item.status].label}]  ${item.titulo} - ${item.ocorrencias} ocorrência(s), ${item.qtdItens.toLocaleString("pt-BR")} itens${item.motivo ? ` (${item.motivo})` : ""}`, { indent: 2, color: item.status === "ERRO" ? [153, 27, 27] : item.status === "ALERTA" ? [146, 64, 14] : [30, 41, 59] });
  for (const aviso of resumo.avisos) write(`Aviso: ${aviso}`, { indent: 2, color: [71, 85, 105] });
  if (resumo.colunasFaltando.length) write(`Colunas ausentes na base: ${resumo.colunasFaltando.join(", ")}`, { indent: 2, color: [153, 27, 27] });
  y += 3;

  if (resumo.painel.length) {
    write("Instruções de cadastro (tela Cadastro Observação, aba SPED)", { size: 11, bold: true, gap: 2 });
    for (const entry of resumo.painel) {
      ensure(18);
      write(`Observação ${entry.codobs ?? "nova"}${entry.descricao ? ` - ${entry.descricao}` : ""}`, { bold: true, indent: 2 });
      for (const line of entry.linhas) write(`Registro ${line.registro ?? "-"} | Código ${line.codigo ?? "-"} | Fórmula ${line.formula ?? "-"} | Usa Cód. Ajuste NFe ${line.usaNfe ?? "-"} | CGOs: ${line.cgos.map((cgo) => `${cgo.cgo}${cgo.situacao === "VINCULAR" ? " (vincular)" : cgo.situacao === "REVISAR" ? " (revisar)" : ""}`).join(", ") || "nenhum"}`, { indent: 4, color: [71, 85, 105] });
      for (const change of entry.alteracoes) write(`${change.validacao} - ${change.campo}: ${change.atual ? `${change.atual} -> ` : ""}${change.sugerido} (${change.motivo})`, { indent: 4 });
      y += 1.5;
    }
    y += 2;
  }

  write("Ocorrências", { size: 11, bold: true, gap: 2 });
  for (const item of data.items.slice(0, PDF_ROWS)) {
    ensure(14);
    write(`${item.validacao} ${item.severidade}  ${keyText(item)}  - ${item.qtdItens.toLocaleString("pt-BR")} itens`, { bold: true, indent: 2 });
    write(item.mensagem, { indent: 4 });
    if (item.instrucao) write(`Instrução: ${item.instrucao}`, { indent: 4, color: [7, 93, 112], gap: 2 });
  }
  if (data.items.length > PDF_ROWS) write(`... e mais ${(data.items.length - PDF_ROWS).toLocaleString("pt-BR")} ocorrência(s). A lista completa está no Excel.`, { color: [71, 85, 105] });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`ConciliaERP - Validador SPED - ${data.run.uf} - ${period(data)} - página ${page} de ${pages}`, margin, height - 5);
  }
  doc.save(fileName(data, "pdf"));
}

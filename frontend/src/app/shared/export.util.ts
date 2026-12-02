/**
 * Esportazione client-side di righe tabellari in CSV / XLS / XLSX / PDF / stampa.
 * Usa SheetJS (xlsx) e jsPDF + autotable quando disponibili.
 */

export type ExportFormat = 'csv' | 'xls' | 'xlsx' | 'pdf' | 'print';

export interface ExportColumn {
  key: string;
  label: string;
  format?: (row: any) => string;
}

function cell(row: any, col: ExportColumn): string {
  if (col.format) { return col.format(row) ?? ''; }
  const v = row?.[col.key];
  if (v === null || v === undefined) { return ''; }
  if (typeof v === 'boolean') { return v ? 'Si' : 'No'; }
  if (Array.isArray(v)) { return v.join(', '); }
  if (typeof v === 'object') { return JSON.stringify(v); }
  return String(v);
}

function matrix(rows: any[], cols: ExportColumn[]): string[][] {
  return [
    cols.map(c => c.label),
    ...rows.map(r => cols.map(c => cell(r, c))),
  ];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function toCsv(rows: any[], cols: ExportColumn[]): string {
  const esc = (s: string) => {
    const t = s.replace(/\r?\n/g, ' ').replace(/"/g, '""');
    return /[;"\n]/.test(t) ? `"${t}"` : t;
  };
  return matrix(rows, cols).map(line => line.map(esc).join(';')).join('\r\n');
}

async function toSpreadsheet(rows: any[], cols: ExportColumn[], bookType: 'xlsx' | 'xls', filename: string): Promise<void> {
  const XLSX = await import('xlsx');
  const data = matrix(rows, cols);
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dati');
  const out = XLSX.write(wb, { bookType, type: 'array' });
  const mime = bookType === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/vnd.ms-excel';
  downloadBlob(new Blob([out], { type: mime }), filename);
}

async function toPdf(rows: any[], cols: ExportColumn[], title: string, filename: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: cols.length > 5 ? 'landscape' : 'portrait' });
  doc.setFontSize(14);
  doc.text(title || 'Esportazione', 14, 16);
  autoTable(doc, {
    head: [cols.map(c => c.label)],
    body: rows.map(r => cols.map(c => cell(r, c))),
    startY: 22,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [79, 70, 229] },
  });
  doc.save(filename);
}

function printTable(rows: any[], cols: ExportColumn[], title: string): void {
  const head = cols.map(c => `<th>${escapeHtml(c.label)}</th>`).join('');
  const body = rows.map(r => `<tr>${cols.map(c => `<td>${escapeHtml(cell(r, c))}</td>`).join('')}</tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>
      body{font-family:system-ui,Segoe UI,sans-serif;padding:24px;color:#0f172a}
      h1{font-size:18px;margin:0 0 12px}
      table{border-collapse:collapse;width:100%;font-size:12px}
      th,td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}
      th{background:#f1f5f9}
      @media print{body{padding:0}}
    </style></head><body>
    <h1>${escapeHtml(title)}</h1>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    <script>window.onload=()=>{window.print();}</script>
    </body></html>`;
  const w = window.open('', '_blank');
  if (!w) { return; }
  w.document.write(html);
  w.document.close();
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
}

/** Esporta le righe nel formato richiesto. */
export async function exportRows(
  format: ExportFormat,
  rows: any[],
  cols: ExportColumn[],
  opts: { title?: string; filename?: string } = {},
): Promise<void> {
  const title = opts.title || 'Esportazione';
  const base = (opts.filename || title).replace(/[^\w\-]+/g, '_').replace(/_+/g, '_');
  const exportCols = cols.filter(c => c.key !== '_actions' && c.key !== '_select');
  if (!rows.length) { throw new Error('Nessuna riga da esportare'); }
  switch (format) {
    case 'csv':
      downloadBlob(new Blob(['\ufeff' + toCsv(rows, exportCols)], { type: 'text/csv;charset=utf-8' }), base + '.csv');
      break;
    case 'xlsx':
      await toSpreadsheet(rows, exportCols, 'xlsx', base + '.xlsx');
      break;
    case 'xls':
      await toSpreadsheet(rows, exportCols, 'xls', base + '.xls');
      break;
    case 'pdf':
      await toPdf(rows, exportCols, title, base + '.pdf');
      break;
    case 'print':
      printTable(rows, exportCols, title);
      break;
  }
}

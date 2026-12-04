/**
 * Parse file catalogo prodotti (CSV / XLS / XLSX / PDF) in righe normalizzate per l'API import.
 */
import type { ExportColumn } from './export.util';
import { exportRows } from './export.util';

export interface CatalogImportRow {
  name?: string;
  sku?: string | null;
  description?: string | null;
  price?: number | null;
  sale_price?: number | null;
  brand?: string | null;
  availability?: string | null;
  is_active?: boolean | null;
}

export const PRODUCT_EXPORT_COLS: ExportColumn[] = [
  { key: 'name', label: 'Nome' },
  { key: 'sku', label: 'SKU' },
  { key: 'description', label: 'Descrizione' },
  { key: 'price', label: 'Prezzo', format: r => r.price != null ? String(r.price) : '' },
  { key: 'sale_price', label: 'Prezzo scontato', format: r => r.sale_price != null ? String(r.sale_price) : '' },
  { key: 'brand', label: 'Marca' },
  {
    key: 'availability', label: 'Disponibilita',
    format: r => ({ in_stock: 'Disponibile', out_of_stock: 'Esaurito', on_request: 'Su richiesta', preorder: 'Preordine' } as Record<string, string>)[r.availability] || (r.availability || ''),
  },
  { key: 'is_active', label: 'Visibile', format: r => r.is_active ? 'Si' : 'No' },
];

const HEADER_MAP: Record<string, keyof CatalogImportRow> = {
  nome: 'name', name: 'name',
  sku: 'sku', codice: 'sku', code: 'sku',
  descrizione: 'description', description: 'description',
  prezzo: 'price', price: 'price',
  prezzo_scontato: 'sale_price', 'prezzo scontato': 'sale_price', sale_price: 'sale_price', sales_price: 'sale_price',
  marca: 'brand', brand: 'brand',
  disponibilita: 'availability', 'disponibilità': 'availability', availability: 'availability',
  visibile: 'is_active', attivo: 'is_active', is_active: 'is_active', active: 'is_active',
};

function normHeader(h: string): string {
  return String(h || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') { return null; }
  if (typeof v === 'number' && Number.isFinite(v)) { return Math.round(v * 100) / 100; }
  let s = String(v).replace(/[€\s]/g, '').replace(',', '.');
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) { return null; }
  return Math.round(parseFloat(s) * 100) / 100;
}

function toBool(v: unknown): boolean | null {
  if (v === null || v === undefined || v === '') { return null; }
  if (typeof v === 'boolean') { return v; }
  if (typeof v === 'number') { return v === 1; }
  const k = String(v).trim().toLowerCase();
  if (['1', 'true', 'si', 'sì', 'yes', 'y', 'visibile', 'attivo', 'on'].includes(k)) { return true; }
  if (['0', 'false', 'no', 'n', 'nascosto', 'off', 'inattivo'].includes(k)) { return false; }
  return null;
}

function mapMatrix(matrix: unknown[][]): CatalogImportRow[] {
  if (!matrix?.length) { return []; }
  const headerCells = (matrix[0] || []).map(c => normHeader(String(c ?? '')));
  const keys = headerCells.map(h => HEADER_MAP[h] || HEADER_MAP[h.replace(/ /g, '_')] || null);
  if (!keys.some(k => k === 'name')) {
    throw new Error('Intestazione non riconosciuta: serve almeno la colonna Nome (o Name).');
  }
  const rows: CatalogImportRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const line = matrix[i] || [];
    if (!line.some(c => c !== null && c !== undefined && String(c).trim() !== '')) { continue; }
    const row: CatalogImportRow = {};
    keys.forEach((key, idx) => {
      if (!key) { return; }
      const raw = line[idx];
      if (key === 'price' || key === 'sale_price') {
        (row as any)[key] = toNumber(raw);
      } else if (key === 'is_active') {
        row.is_active = toBool(raw);
      } else {
        const s = raw === null || raw === undefined ? '' : String(raw).trim();
        (row as any)[key] = s === '' ? null : s;
      }
    });
    if (row.name && String(row.name).trim()) {
      rows.push(row);
    }
  }
  if (!rows.length) {
    throw new Error('Nessuna riga prodotto valida nel file.');
  }
  if (rows.length > 500) {
    throw new Error('Massimo 500 prodotti per import.');
  }
  return rows;
}

async function parseSpreadsheet(file: File): Promise<CatalogImportRow[]> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) { throw new Error('Foglio Excel vuoto.'); }
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false }) as unknown[][];
  return mapMatrix(matrix);
}

async function parsePdf(file: File): Promise<CatalogImportRow[]> {
  const pdfjs = await import('pdfjs-dist');
  // Worker disabilitato: evita path bundler; ok per file piccoli di catalogo
  (pdfjs as any).GlobalWorkerOptions.workerSrc = '';
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await (pdfjs as any).getDocument({ data, disableWorker: true, useWorkerFetch: false, isEvalSupported: false }).promise;
  const lines: { y: number; text: string }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const byY = new Map<number, string[]>();
    for (const item of content.items as any[]) {
      const str = String(item.str || '').trim();
      if (!str) { continue; }
      const y = Math.round((item.transform?.[5] ?? 0) * 2) / 2;
      if (!byY.has(y)) { byY.set(y, []); }
      byY.get(y)!.push(str);
    }
    [...byY.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, parts]) => lines.push({ y: 0, text: parts.join(' | ') }));
  }
  if (!lines.length) {
    throw new Error('PDF senza testo estraibile (scansioni/OCR non supportate). Usa CSV o Excel.');
  }

  // Prova a trattare ogni riga come celle separate da | o 2+ spazi
  const matrix: string[][] = lines.map(l => {
    if (l.text.includes('|')) { return l.text.split('|').map(s => s.trim()); }
    return l.text.split(/\s{2,}|\t/).map(s => s.trim()).filter(Boolean);
  }).filter(r => r.length >= 2);

  if (matrix.length < 2) {
    throw new Error('PDF non tabellare: non riesco a riconoscere colonne. Esporta in CSV/XLSX oppure usa un PDF con tabella di testo.');
  }

  // Se la prima riga non ha "nome", prova a cercare una riga header
  let start = 0;
  for (let i = 0; i < Math.min(8, matrix.length); i++) {
    const joined = matrix[i].map(normHeader).join(' ');
    if (joined.includes('nome') || joined.includes('name') || joined.includes('sku')) {
      start = i;
      break;
    }
  }
  return mapMatrix(matrix.slice(start));
}

/** Parsa un file catalogo in righe per l'API. */
export async function parseCatalogFile(file: File): Promise<CatalogImportRow[]> {
  if (!file) { throw new Error('Nessun file selezionato.'); }
  if (file.size > 5 * 1024 * 1024) { throw new Error('File troppo grande (max 5 MB).'); }
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  if (name.endsWith('.pdf') || type === 'application/pdf') {
    return parsePdf(file);
  }
  if (
    name.endsWith('.csv') || name.endsWith('.xls') || name.endsWith('.xlsx')
    || type.includes('sheet') || type.includes('excel') || type.includes('csv')
  ) {
    return parseSpreadsheet(file);
  }
  throw new Error('Formato non supportato. Usa .csv, .xls, .xlsx o .pdf.');
}

/** Scarica template Excel (.xlsx) pronto per l'import catalogo prodotti. */
export async function downloadProductTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const headers = ['Nome', 'SKU', 'Descrizione', 'Prezzo', 'Prezzo scontato', 'Marca', 'Disponibilita', 'Visibile'];
  const examples = [
    ['Menu degustazione', 'SKU-001', '5 portate con abbinamento vini', 49.9, 39.9, 'Casa', 'Disponibile', 'Si'],
    ['Vino rosso DOC', 'SKU-002', 'Bottiglia 0.75 L', 18, '', 'Cantina Rossi', 'Disponibile', 'Si'],
    ['Prodotto esaurito', 'SKU-003', 'Esempio non visibile', 9.5, '', '', 'Esaurito', 'No'],
  ];
  const wsProducts = XLSX.utils.aoa_to_sheet([headers, ...examples]);
  wsProducts['!cols'] = [
    { wch: 24 }, { wch: 12 }, { wch: 40 }, { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 10 },
  ];

  const instructions = [
    ['Istruzioni import catalogo prodotti BizWeek'],
    [''],
    ['1. Compila il foglio "Prodotti" partendo dalla riga 2 (la riga 1 sono le intestazioni).'],
    ['2. Puoi cancellare le righe di esempio e inserire i tuoi prodotti.'],
    ['3. Salva il file in .xlsx (oppure .xls / .csv) e caricalo con il pulsante Importa.'],
    ['4. Se lo SKU esiste gia\' per l\'attivita\', il prodotto viene aggiornato; altrimenti viene creato.'],
    [''],
    ['Colonna', 'Obbligatoria', 'Note'],
    ['Nome', 'Si', 'Max 150 caratteri'],
    ['SKU', 'No', 'Codice univoco; se presente e gia\' usato, aggiorna il prodotto'],
    ['Descrizione', 'No', 'Max 3000 caratteri'],
    ['Prezzo', 'No', 'Numero (usa il punto o la virgola come decimale)'],
    ['Prezzo scontato', 'No', 'Deve essere minore o uguale al Prezzo'],
    ['Marca', 'No', 'Max 100 caratteri'],
    ['Disponibilita', 'No', 'Valori ammessi: Disponibile, Esaurito, Su richiesta, Preordine'],
    ['Visibile', 'No', 'Si / No (oppure 1 / 0)'],
    [''],
    ['Limiti: massimo 500 prodotti e 5 MB per file. PDF supportato solo se contiene testo tabellare.'],
  ];
  const wsHelp = XLSX.utils.aoa_to_sheet(instructions);
  wsHelp['!cols'] = [{ wch: 22 }, { wch: 14 }, { wch: 70 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Prodotti');
  XLSX.utils.book_append_sheet(wb, wsHelp, 'Istruzioni');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'template-import-catalogo-prodotti.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportProducts(format: 'csv' | 'xls' | 'xlsx' | 'pdf' | 'print', rows: any[], title = 'Catalogo prodotti'): Promise<void> {
  await exportRows(format, rows, PRODUCT_EXPORT_COLS, { title, filename: title });
}

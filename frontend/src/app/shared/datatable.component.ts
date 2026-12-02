import { AfterContentInit, Component, ContentChild, EventEmitter, Input, OnChanges, Output, SimpleChanges, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ExportColumn, ExportFormat, exportRows } from './export.util';
import { ConfirmService } from '../core/confirm.service';
import { ToastService } from '../core/toast.service';

export interface DtColumn {
  key: string;
  label: string;
  sortable?: boolean;
  /** false = esclusa dagli export */
  export?: boolean;
  width?: string;
  align?: 'start' | 'center' | 'end';
  format?: (row: any) => string;
  /** Se true, format/valore sono HTML sicuro (innerHTML). */
  html?: boolean;
  /** Template name matched via cellTemplates map, or use cellTpl content projection by key */
  cellClass?: string;
}

@Component({
  selector: 'ins-datatable',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  styles: [`
    .dt { background:#fff; border:1px solid rgba(226,232,240,.95); border-radius:1.25rem; box-shadow:0 8px 28px rgba(15,23,42,.05); overflow:hidden; }
    .dt-toolbar { display:flex; flex-wrap:wrap; gap:.65rem; align-items:center; padding:.85rem 1rem; border-bottom:1px solid #E2E8F0; background:linear-gradient(180deg,#fff,#F8FAFC); }
    .dt-search { position:relative; flex:1; min-width:200px; max-width:320px; }
    .dt-search input { padding-left:2.2rem; border-radius:999px; }
    .dt-search lucide-icon { position:absolute; left:.75rem; top:50%; transform:translateY(-50%); color:#94A3B8; pointer-events:none; }
    .dt-actions { display:flex; flex-wrap:wrap; gap:.4rem; align-items:center; margin-left:auto; }
    .dt-bulk { display:flex; flex-wrap:wrap; gap:.45rem; align-items:center; padding:.55rem 1rem; background:rgba(79,70,229,.06); border-bottom:1px solid rgba(79,70,229,.12); }
    .dt-table-wrap { overflow:auto; max-height:min(70vh, 720px); }
    table.dt-table { width:100%; margin:0; border-collapse:separate; border-spacing:0; font-size:.875rem; }
    .dt-table thead th { position:sticky; top:0; z-index:2; background:#F8FAFC; border-bottom:1px solid #E2E8F0; font-size:.72rem; text-transform:uppercase; letter-spacing:.05em; color:#64748B; font-weight:700; padding:.7rem .85rem; white-space:nowrap; user-select:none; }
    .dt-table thead th.sortable { cursor:pointer; }
    .dt-table thead th.sortable:hover { color:#4F46E5; }
    .dt-table tbody td { padding:.75rem .85rem; border-bottom:1px solid #F1F5F9; vertical-align:middle; }
    .dt-table tbody tr:hover { background:#F8FAFC; }
    .dt-table tbody tr.selected { background:rgba(79,70,229,.05); }
    .dt-row-actions { display:inline-flex; flex-wrap:nowrap; gap:.35rem; align-items:center; justify-content:flex-end; white-space:nowrap; }
    .btn-icon {
      width:2.1rem; height:2.1rem; min-width:2.1rem; flex:0 0 auto; padding:0; display:inline-flex; align-items:center; justify-content:center;
      border-radius:.7rem; border:1px solid #CBD5E1; background:#F8FAFC; color:#334155; line-height:1; white-space:nowrap;
      transition: transform .12s ease, box-shadow .15s ease, filter .12s ease;
    }
    .btn-icon:hover { transform:translateY(-1px); filter:brightness(.96); }
    .btn-icon.primary { background:#4F46E5; color:#fff; border-color:#4338CA; box-shadow:0 2px 8px rgba(79,70,229,.35); }
    .btn-icon.success { background:#059669; color:#fff; border-color:#047857; box-shadow:0 2px 8px rgba(5,150,105,.35); }
    .btn-icon.warning { background:#D97706; color:#fff; border-color:#B45309; box-shadow:0 2px 8px rgba(217,119,6,.35); }
    .btn-icon.danger, .btn-icon.text-danger { background:#DC2626; color:#fff; border-color:#B91C1C; box-shadow:0 2px 8px rgba(220,38,38,.35); }
    .btn-icon.info { background:#0284C7; color:#fff; border-color:#0369A1; box-shadow:0 2px 8px rgba(2,132,199,.35); }
    .btn-icon.neutral { background:#EEF2FF; color:#4338CA; border-color:#C7D2FE; }
    .btn-icon.primary:hover, .btn-icon.success:hover, .btn-icon.warning:hover, .btn-icon.danger:hover, .btn-icon.info:hover { color:#fff; }
    .dt-empty { padding:2.5rem 1rem; text-align:center; color:#64748B; }
    .dt-foot { display:flex; flex-wrap:wrap; gap:.75rem; justify-content:space-between; align-items:center; padding:.7rem 1rem; border-top:1px solid #E2E8F0; background:#fff; font-size:.8rem; color:#64748B; }
    .export-menu { position:relative; }
    .export-menu .menu { position:absolute; right:0; top:calc(100% + 4px); z-index:20; min-width:180px; background:#fff; border:1px solid #E2E8F0; border-radius:.85rem; box-shadow:0 16px 40px rgba(15,23,42,.12); padding:.35rem; }
    .export-menu .menu button { display:flex; width:100%; gap:.55rem; align-items:center; border:0; background:transparent; padding:.45rem .65rem; border-radius:.55rem; font-size:.85rem; text-align:left; }
    .export-menu .menu button:hover { background:#F1F5F9; }
    .sort-ind { opacity:.45; margin-left:.25rem; }
    .sort-ind.on { opacity:1; color:#4F46E5; }
  `],
  template: `
  <div class="dt">
    <div class="dt-toolbar">
      <div class="dt-search" *ngIf="searchable">
        <lucide-icon name="search" [size]="15"></lucide-icon>
        <input class="form-control form-control-sm" [(ngModel)]="q" (ngModelChange)="onSearch()" [placeholder]="searchPlaceholder" aria-label="Cerca nella tabella">
      </div>
      <div class="dt-actions">
        <ng-content select="[dtActions]"></ng-content>
        <div class="export-menu" *ngIf="exportable">
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="exportOpen = !exportOpen" [disabled]="!displayRows.length">
            <lucide-icon name="download" [size]="14"></lucide-icon> Esporta
          </button>
          <div class="menu" *ngIf="exportOpen" (mouseleave)="exportOpen=false">
            <button type="button" (click)="doExport('csv')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> CSV</button>
            <button type="button" (click)="doExport('xls')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xls)</button>
            <button type="button" (click)="doExport('xlsx')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xlsx)</button>
            <button type="button" (click)="doExport('pdf')"><lucide-icon name="file-text" [size]="14"></lucide-icon> PDF</button>
            <button type="button" (click)="doExport('print')"><lucide-icon name="printer" [size]="14"></lucide-icon> Stampa</button>
          </div>
        </div>
      </div>
    </div>

    <div class="dt-bulk" *ngIf="selectable && selected.size">
      <strong>{{ selected.size }}</strong> selezionat{{ selected.size === 1 ? 'o' : 'i' }}
      <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="deletable" (click)="bulkDelete()" [disabled]="busy">
        <lucide-icon name="trash-2" [size]="14"></lucide-icon> Elimina selezionati
      </button>
      <ng-content select="[dtBulk]"></ng-content>
      <button type="button" class="btn btn-sm btn-link" (click)="clearSelection()">Annulla selezione</button>
    </div>

    <div class="dt-table-wrap">
      <table class="dt-table">
        <thead>
          <tr>
            <th *ngIf="selectable" style="width:42px">
              <input type="checkbox" class="form-check-input" [checked]="allSelected" [indeterminate]="someSelected && !allSelected" (change)="toggleAll($event)" aria-label="Seleziona tutti">
            </th>
            <th *ngFor="let c of columns" [style.width]="c.width || null" [class.sortable]="c.sortable !== false" [class.text-end]="c.align==='end'" [class.text-center]="c.align==='center'" (click)="c.sortable !== false && toggleSort(c.key)">
              {{ c.label }}
              <span class="sort-ind" [class.on]="sortKey===c.key" *ngIf="c.sortable !== false">{{ sortKey===c.key ? (sortDir==='asc' ? '▲' : '▼') : '⇅' }}</span>
            </th>
            <th *ngIf="hasRowActions" style="width:1%; white-space:nowrap"></th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let row of pageRows; trackBy: track" [class.selected]="selectable && selected.has(idOf(row))">
            <td *ngIf="selectable"><input type="checkbox" class="form-check-input" [checked]="selected.has(idOf(row))" (change)="toggle(row)" [attr.aria-label]="'Seleziona riga'"></td>
            <td *ngFor="let c of columns" [class.text-end]="c.align==='end'" [class.text-center]="c.align==='center'" [ngClass]="c.cellClass">
              <ng-container *ngIf="cellTemplates[c.key] as tpl; else plain">
                <ng-container *ngTemplateOutlet="tpl; context: { $implicit: row, value: row[c.key], column: c }"></ng-container>
              </ng-container>
              <ng-template #plain>
                <span *ngIf="c.html" [innerHTML]="display(row, c)"></span>
                <ng-container *ngIf="!c.html">{{ display(row, c) }}</ng-container>
              </ng-template>
            </td>
            <td *ngIf="hasRowActions" class="text-end">
              <div class="dt-row-actions">
                <ng-container *ngTemplateOutlet="rowActions || null; context: { $implicit: row }"></ng-container>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="dt-empty" *ngIf="!loading && !pageRows.length">
        <lucide-icon name="inbox" [size]="32" class="mb-2 d-block mx-auto opacity-50"></lucide-icon>
        <div class="fw-semibold">{{ emptyTitle }}</div>
        <div class="fs-7">{{ emptyText }}</div>
      </div>
      <div class="dt-empty" *ngIf="loading"><div class="spinner-border text-primary" role="status"></div></div>
    </div>

    <div class="dt-foot" *ngIf="!loading">
      <span>{{ totalLabel }}</span>
      <div class="d-flex align-items-center gap-2" *ngIf="pageCount > 1">
        <select class="form-select form-select-sm w-auto" [(ngModel)]="pageSize" (ngModelChange)="changePageSize()">
          <option *ngFor="let n of pageSizeOptions" [ngValue]="n">{{ n }} / pagina</option>
        </select>
        <div class="btn-group">
          <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="page <= 1" (click)="go(page - 1)">Precedente</button>
          <button type="button" class="btn btn-sm btn-outline-secondary disabled">{{ page }} / {{ pageCount }}</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="page >= pageCount" (click)="go(page + 1)">Successiva</button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class DataTableComponent implements OnChanges, AfterContentInit {
  @Input() columns: DtColumn[] = [];
  @Input() rows: any[] = [];
  @Input() rowId: string | ((row: any) => string | number) = 'id';
  @Input() title = 'Dati';
  @Input() filename = 'export';
  @Input() searchable = true;
  @Input() searchPlaceholder = 'Cerca...';
  @Input() exportable = true;
  @Input() selectable = true;
  @Input() deletable = true;
  @Input() loading = false;
  @Input() busy = false;
  @Input() emptyTitle = 'Nessun elemento';
  @Input() emptyText = 'Non ci sono dati da mostrare.';
  /** Paginazione server-side: passa meta.pagination e ascolta pageChange */
  @Input() serverMeta: any = null;
  @Input() pageSizeOptions: number[] = [10, 25, 50, 100];
  @Input() initialPageSize = 25;
  /** Mappa key colonna -> TemplateRef per celle custom */
  @Input() cellTemplates: Record<string, TemplateRef<any>> = {};
  @ContentChild('rowActions') rowActions?: TemplateRef<any>;

  @Output() pageChange = new EventEmitter<number>();
  @Output() searchChange = new EventEmitter<string>();
  @Output() sortChange = new EventEmitter<{ key: string; dir: 'asc' | 'desc' }>();
  @Output() deleteMany = new EventEmitter<(string | number)[]>();
  @Output() selectionChange = new EventEmitter<(string | number)[]>();

  q = '';
  page = 1;
  pageSize = 25;
  sortKey = '';
  sortDir: 'asc' | 'desc' = 'asc';
  selected = new Set<string | number>();
  exportOpen = false;
  actionsReady = false;
  private searchTimer: any;

  get hasRowActions() { return this.actionsReady || !!this.rowActions; }

  constructor(private confirm: ConfirmService, private toast: ToastService) {}

  ngAfterContentInit() {
    this.actionsReady = !!this.rowActions;
  }
  get serverMode() { return !!this.serverMeta?.pagination; }

  get displayRows(): any[] {
    let list = [...(this.rows || [])];
    if (!this.serverMode) {
      const q = this.q.trim().toLowerCase();
      if (q) {
        list = list.filter(r => this.columns.some(c => String(this.display(r, c)).toLowerCase().includes(q)));
      }
      if (this.sortKey) {
        const dir = this.sortDir === 'asc' ? 1 : -1;
        const col = this.columns.find(c => c.key === this.sortKey);
        list.sort((a, b) => {
          const av = col ? this.display(a, col) : a[this.sortKey];
          const bv = col ? this.display(b, col) : b[this.sortKey];
          if (av == null) { return -1 * dir; }
          if (bv == null) { return 1 * dir; }
          return String(av).localeCompare(String(bv), 'it', { numeric: true }) * dir;
        });
      }
    }
    return list;
  }

  get pageRows(): any[] {
    if (this.serverMode) { return this.rows || []; }
    const start = (this.page - 1) * this.pageSize;
    return this.displayRows.slice(start, start + this.pageSize);
  }

  get total(): number {
    return this.serverMode ? (this.serverMeta.pagination.total || 0) : this.displayRows.length;
  }

  get pageCount(): number {
    if (this.serverMode) { return Math.max(1, this.serverMeta.pagination.last_page || 1); }
    return Math.max(1, Math.ceil(this.displayRows.length / this.pageSize) || 1);
  }

  get totalLabel(): string {
    return `${this.total} risultat${this.total === 1 ? 'o' : 'i'}`;
  }

  get allSelected(): boolean {
    return !!this.pageRows.length && this.pageRows.every(r => this.selected.has(this.idOf(r)));
  }
  get someSelected(): boolean {
    return this.pageRows.some(r => this.selected.has(this.idOf(r)));
  }

  ngOnChanges(ch: SimpleChanges) {
    if (ch['initialPageSize'] && this.initialPageSize) { this.pageSize = this.initialPageSize; }
    if (ch['serverMeta'] && this.serverMeta?.pagination) {
      this.page = this.serverMeta.pagination.page || 1;
      if (this.serverMeta.pagination.per_page) { this.pageSize = this.serverMeta.pagination.per_page; }
    }
    if (ch['rows']) { this.pruneSelection(); }
  }

  idOf(row: any): string | number {
    return typeof this.rowId === 'function' ? this.rowId(row) : row[this.rowId];
  }

  display(row: any, c: DtColumn): string {
    if (c.format) { return c.format(row) ?? ''; }
    const v = row?.[c.key];
    if (v === true) { return 'Si'; }
    if (v === false) { return 'No'; }
    if (v == null || v === '') { return '—'; }
    return String(v);
  }

  track = (_: number, row: any) => this.idOf(row);

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page = 1;
      if (this.serverMode) { this.searchChange.emit(this.q); }
    }, 280);
  }

  toggleSort(key: string) {
    if (this.sortKey === key) { this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc'; }
    else { this.sortKey = key; this.sortDir = 'asc'; }
    if (this.serverMode) { this.sortChange.emit({ key: this.sortKey, dir: this.sortDir }); }
  }

  go(p: number) {
    this.page = Math.min(Math.max(1, p), this.pageCount);
    if (this.serverMode) { this.pageChange.emit(this.page); }
  }

  changePageSize() {
    this.page = 1;
    if (this.serverMode) { this.pageChange.emit(1); }
  }

  toggle(row: any) {
    const id = this.idOf(row);
    this.selected.has(id) ? this.selected.delete(id) : this.selected.add(id);
    this.emitSel();
  }

  toggleAll(e: Event) {
    const on = (e.target as HTMLInputElement).checked;
    this.pageRows.forEach(r => on ? this.selected.add(this.idOf(r)) : this.selected.delete(this.idOf(r)));
    this.emitSel();
  }

  clearSelection() { this.selected.clear(); this.emitSel(); }

  private emitSel() { this.selectionChange.emit([...this.selected]); }
  private pruneSelection() {
    const ids = new Set((this.rows || []).map(r => this.idOf(r)));
    [...this.selected].forEach(id => { if (!ids.has(id)) { this.selected.delete(id); } });
  }

  async bulkDelete() {
    if (!this.selected.size) { return; }
    const n = this.selected.size;
    const ok = await this.confirm.confirm({
      title: 'Eliminare la selezione?',
      text: `Stai per eliminare ${n} element${n === 1 ? 'o' : 'i'} selezionat${n === 1 ? 'o' : 'i'}.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.deleteMany.emit([...this.selected]);
  }

  async doExport(format: ExportFormat) {
    this.exportOpen = false;
    const cols: ExportColumn[] = this.columns
      .filter(c => c.export !== false)
      .map(c => ({ key: c.key, label: c.label, format: c.format ? (r) => c.format!(r) : undefined }));
    const source = this.selected.size
      ? this.displayRows.filter(r => this.selected.has(this.idOf(r)))
      : this.displayRows;
    try {
      await exportRows(format, source, cols, { title: this.title, filename: this.filename });
    } catch (e: any) {
      this.toast.error(e?.message || 'Esportazione non riuscita');
    }
  }
}

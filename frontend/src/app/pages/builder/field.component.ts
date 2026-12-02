import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON } from '../../shared/shared';
import { clone, defaultsFor, label, nid, refName, resolve, richFromText, richToText } from './schema.util';

/** Contesto condiviso con l'editor proprieta'. */
export interface FieldCtx { defs: any; media: any[]; pages: { nodeId: string; title: string }[]; locations: any[]; selection: any[]; firstMediaId?: number; homeNodeId?: string; }

/**
 * Campo generato dallo schema JSON (ricorsivo). Modifica direttamente parent[key] ed emette (changed).
 */
@Component({
  selector: 'ins-field', standalone: true, imports: [...COMMON, FormsModule],
  template: `
  <ng-container [ngSwitch]="kind">
    <!-- colore -->
    <div *ngSwitchCase="'color'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <div class="input-group input-group-sm">
        <select class="form-select" style="max-width:120px" [ngModel]="colorMode" (ngModelChange)="setColorMode($event)"><option value="">—</option><option value="custom">Personalizzato</option><option *ngFor="let t of tokens" [value]="'token:' + t">{{ t }}</option></select>
        <input *ngIf="colorMode === 'custom'" type="color" class="form-control form-control-color" [ngModel]="val" (ngModelChange)="set($event)">
      </div></div>
    <!-- immagine -->
    <div *ngSwitchCase="'mediaRef'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <div class="d-flex gap-2 align-items-center"><img *ngIf="mediaUrl(val?.mediaId)" [src]="mediaUrl(val?.mediaId)" style="width:44px;height:44px;object-fit:cover" class="rounded">
        <select class="form-select form-select-sm" [ngModel]="val?.mediaId ?? null" (ngModelChange)="set($event ? { mediaId: $event, alt: val?.alt || mediaAlt($event) } : undefined)"><option [ngValue]="null">{{ required ? 'Seleziona...' : 'Nessuna' }}</option><option *ngFor="let m of ctx.media" [ngValue]="m.id">{{ m.alt_text || m.original_name }} (#{{ m.id }})</option></select></div>
      <input *ngIf="val" class="form-control form-control-sm mt-1" placeholder="Testo alternativo" [ngModel]="val.alt" (ngModelChange)="setAlt($event)"></div>
    <!-- collegamento -->
    <div *ngSwitchCase="'link'" class="mb-2 border-start ps-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <ng-container *ngIf="!val && !required"><button class="btn btn-sm btn-link p-0 d-block" (click)="set({ kind: 'page', pageId: ctx.homeNodeId })">+ aggiungi collegamento</button></ng-container>
      <ng-container *ngIf="val">
        <div class="d-flex gap-1"><select class="form-select form-select-sm" [ngModel]="val.kind" (ngModelChange)="set(newLink($event))"><option value="page">Pagina del sito</option><option value="url">Indirizzo web</option><option value="anchor">Sezione (ancora)</option><option value="phone">Telefono</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="business">Azione attivita'</option></select>
          <button *ngIf="!required" class="btn btn-sm btn-link text-danger" (click)="set(undefined)" title="Rimuovi">×</button></div>
        <select *ngIf="val.kind === 'page'" class="form-select form-select-sm mt-1" [(ngModel)]="val.pageId" (ngModelChange)="emit()"><option *ngFor="let p of ctx.pages" [value]="p.nodeId">{{ p.title }}</option></select>
        <input *ngIf="val.kind === 'url'" class="form-control form-control-sm mt-1" placeholder="https://" [(ngModel)]="val.url" (ngModelChange)="emit()">
        <input *ngIf="val.kind === 'anchor'" class="form-control form-control-sm mt-1" placeholder="contatti" [(ngModel)]="val.anchor" (ngModelChange)="emit()">
        <input *ngIf="['phone','email','whatsapp'].includes(val.kind)" class="form-control form-control-sm mt-1" [placeholder]="val.kind === 'email' ? 'info@...' : '+39...'" [(ngModel)]="val.value" (ngModelChange)="emit()">
        <select *ngIf="val.kind === 'business'" class="form-select form-select-sm mt-1" [(ngModel)]="val.businessAction" (ngModelChange)="emit()"><option value="call">Chiama</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="directions">Indicazioni</option><option value="website">Sito web</option></select>
        <div class="form-check fs-8 mt-1" *ngIf="val.kind === 'url'"><input type="checkbox" class="form-check-input" [(ngModel)]="val.newTab" (ngModelChange)="emit()"> Apri in nuova scheda</div>
      </ng-container></div>
    <!-- rich text -->
    <div *ngSwitchCase="'richText'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <textarea class="form-control form-control-sm" rows="6" [ngModel]="richText" (ngModelChange)="richText = $event; set(richFromText($event))"></textarea>
      <div class="fs-8 text-muted">Riga vuota = nuovo paragrafo; "- " elenco; **grassetto**, *corsivo*, [testo](https://...).</div></div>
    <!-- video -->
    <div *ngSwitchCase="'video'" class="mb-2"><label class="form-label fs-8 mb-0">Video (YouTube o Vimeo)</label>
      <input class="form-control form-control-sm" [ngModel]="videoUrl" (ngModelChange)="setVideo($event)" placeholder="https://www.youtube.com/watch?v=..."><div class="fs-8 text-danger" *ngIf="videoErr">Indirizzo non riconosciuto</div></div>
    <!-- sede -->
    <div *ngSwitchCase="'location'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <select class="form-select form-select-sm" [ngModel]="val ?? 'primary'" (ngModelChange)="set($event)"><option value="primary">Sede principale</option><option value="all">Tutte le sedi</option><option *ngFor="let l of ctx.locations" [ngValue]="l.id">{{ l.name }}</option></select></div>
    <!-- costante -->
    <div *ngSwitchCase="'const'" class="form-check fs-7 mb-2"><input type="checkbox" class="form-check-input" checked disabled> {{ lbl }} (obbligatorio)</div>
    <!-- enum -->
    <div *ngSwitchCase="'enum'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <select class="form-select form-select-sm" [ngModel]="val" (ngModelChange)="set($event)"><option *ngIf="!required" [ngValue]="undefined">—</option><option *ngFor="let o of s.enum" [ngValue]="o">{{ o }}</option></select></div>
    <!-- booleano -->
    <div *ngSwitchCase="'boolean'" class="form-check form-switch mb-2"><input type="checkbox" class="form-check-input" [id]="uid" [ngModel]="!!val" (ngModelChange)="set($event)"><label class="form-check-label fs-7" [for]="uid">{{ lbl }}</label></div>
    <!-- numero -->
    <div *ngSwitchCase="'number'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }} <span class="text-muted" *ngIf="s.minimum !== undefined">({{ s.minimum }}–{{ s.maximum }})</span></label>
      <input type="number" class="form-control form-control-sm" [min]="s.minimum" [max]="s.maximum" [step]="s.type === 'integer' ? 1 : 0.05" [ngModel]="val" (ngModelChange)="setNum($event)"></div>
    <!-- testo -->
    <div *ngSwitchCase="'string'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <textarea *ngIf="(s.maxLength || 0) > 300" class="form-control form-control-sm" rows="3" [maxlength]="s.maxLength" [ngModel]="val" (ngModelChange)="setStr($event)"></textarea>
      <input *ngIf="(s.maxLength || 0) <= 300" class="form-control form-control-sm" [maxlength]="s.maxLength || 500" [ngModel]="val" (ngModelChange)="setStr($event)"></div>
    <!-- array di enum -->
    <div *ngSwitchCase="'enumArray'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <div class="d-flex flex-wrap gap-2"><div class="form-check fs-7" *ngFor="let o of itemSchema.enum"><input type="checkbox" class="form-check-input" [checked]="(val || []).includes(o)" (change)="toggle(o)"> {{ o }}</div></div></div>
    <!-- selezione servizi/prodotti -->
    <div *ngSwitchCase="'selection'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }} <span class="text-muted">(vuoto = tutti)</span></label>
      <div class="border rounded p-1" style="max-height:140px;overflow:auto"><div class="form-check fs-7" *ngFor="let o of ctx.selection"><input type="checkbox" class="form-check-input" [checked]="(val || []).includes(o.id)" (change)="toggle(o.id)"> {{ o.name }}</div></div></div>
    <!-- galleria -->
    <div *ngSwitchCase="'mediaArray'" class="mb-2"><label class="form-label fs-8 mb-0">{{ lbl }}</label>
      <div class="d-flex flex-wrap gap-1"><img *ngFor="let m of ctx.media" [src]="m.url" [alt]="m.alt_text || ''" (click)="toggleMedia(m)" class="rounded" style="width:52px;height:52px;object-fit:cover;cursor:pointer" [style.outline]="hasMedia(m) ? '3px solid #2D46E6' : 'none'"></div></div>
    <!-- oggetto -->
    <fieldset *ngSwitchCase="'object'" class="border rounded p-2 mb-2"><legend class="fs-8 fw-semibold float-none w-auto px-1 mb-0">{{ lbl }}</legend>
      <ng-container *ngIf="val; else addObj"><ins-field *ngFor="let p of props" [parent]="val" [key]="p" [schema]="s.properties[p]" [required]="(s.required || []).includes(p)" [ctx]="ctx" (changed)="emit()"></ins-field>
        <button *ngIf="!required" class="btn btn-sm btn-link text-danger p-0 fs-8" (click)="set(undefined)">Rimuovi</button></ng-container>
      <ng-template #addObj><button class="btn btn-sm btn-link p-0" (click)="set(newValue())">+ imposta</button></ng-template>
    </fieldset>
    <!-- array di oggetti -->
    <div *ngSwitchCase="'array'" class="mb-2"><label class="form-label fs-8 mb-1">{{ lbl }}</label>
      <div class="border rounded p-2 mb-1 bg-light-subtle" *ngFor="let it of (val || []); let i = index">
        <div class="d-flex justify-content-between align-items-center mb-1"><span class="fs-8 fw-semibold">{{ itemTitle(it, i) }}</span>
          <span><button class="btn btn-sm btn-link p-0 me-1" (click)="moveItem(i, -1)" [disabled]="i === 0">↑</button><button class="btn btn-sm btn-link p-0 me-1" (click)="moveItem(i, 1)" [disabled]="i === val.length - 1">↓</button><button class="btn btn-sm btn-link text-danger p-0" (click)="removeItem(i)">×</button></span></div>
        <ins-field [parent]="val" [key]="i" [schema]="s.items" [required]="true" [ctx]="ctx" (changed)="emit()" [bare]="true"></ins-field>
      </div>
      <button class="btn btn-sm btn-outline-secondary" (click)="addItem()" [disabled]="s.maxItems && (val || []).length >= s.maxItems">+ Aggiungi</button></div>
    <div *ngSwitchDefault class="fs-8 text-muted mb-2">{{ lbl }}: campo non modificabile qui</div>
  </ng-container>`,
})
export class FieldComponent implements OnChanges {
  @Input() parent: any; @Input() key: string | number = ''; @Input() schema: any; @Input() required = false; @Input() ctx!: FieldCtx; @Input() bare = false;
  @Output() changed = new EventEmitter<void>();
  s: any = {}; kind = ''; ref: string | null = null; itemSchema: any; props: string[] = []; richText = ''; videoUrl = ''; videoErr = false; colorMode = '';
  uid = 'f' + Math.random().toString(36).slice(2); tokens = ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'muted'];
  richFromText = richFromText;
  get val() { return this.parent?.[this.key as any]; }
  get lbl() { return this.bare ? '' : label(this.key); }

  ngOnChanges() {
    this.ref = refName(this.schema);
    this.s = resolve(this.schema, this.ctx.defs);
    this.kind = this.detect();
    if (this.kind === 'object') { this.props = Object.keys(this.s.properties || {}); }
    if (this.kind === 'richText') { this.richText = richToText(this.val); }
    if (this.kind === 'video') { const v = this.val; this.videoUrl = v?.provider === 'youtube' ? 'https://www.youtube.com/watch?v=' + v.videoId : v?.provider === 'vimeo' ? 'https://vimeo.com/' + v.videoId : ''; }
    if (this.kind === 'color') { this.colorMode = !this.val ? '' : String(this.val).startsWith('token:') ? this.val : 'custom'; }
  }
  private detect(): string {
    const s = this.s; const r = this.ref;
    if (r === 'color') { return 'color'; }
    if (r === 'mediaRef') { return 'mediaRef'; }
    if (r === 'link') { return 'link'; }
    if (r === 'richText') { return 'richText'; }
    if (this.key === 'locationId') { return 'location'; }
    if (this.key === 'source' && s.oneOf) { return 'video'; }
    if (s.const !== undefined) { return 'const'; }
    if (s.enum) { return 'enum'; }
    if (s.type === 'boolean') { return 'boolean'; }
    if (s.type === 'integer' || s.type === 'number') { return 'number'; }
    if (s.type === 'string') { return 'string'; }
    if (s.type === 'array') {
      this.itemSchema = resolve(s.items, this.ctx.defs);
      if (refName(s.items) === 'mediaRef') { return 'mediaArray'; }
      if (this.key === 'selection') { return 'selection'; }
      if (this.itemSchema.enum) { return 'enumArray'; }
      return 'array';
    }
    if (s.type === 'object' || s.properties) { return 'object'; }
    return '';
  }
  emit() { this.changed.emit(); }
  set(v: any) { if (v === undefined) { if (Array.isArray(this.parent)) { this.parent[this.key as number] = v; } else { delete this.parent[this.key]; } } else { this.parent[this.key as any] = v; } if (this.kind === 'color') { this.colorMode = !v ? '' : String(v).startsWith('token:') ? v : 'custom'; } this.emit(); }
  setStr(v: string) { this.set(v === '' && !this.required ? undefined : v); }
  setNum(v: any) { this.set(v === null || v === '' ? (this.required ? this.s.minimum ?? 0 : undefined) : Number(v)); }
  setColorMode(m: string) { if (!m) { this.set(undefined); } else if (m === 'custom') { this.set('#2D46E6'); } else { this.set(m); } }
  newValue() { return defaultsFor(this.schema, this.ctx.defs, String(this.key), this.ctx) ?? {}; }
  newLink(kind: string) { const l: any = { kind }; if (kind === 'page') { l.pageId = this.ctx.homeNodeId; } if (kind === 'url') { l.url = 'https://'; } if (kind === 'anchor') { l.anchor = 'contatti'; } if (['phone', 'email', 'whatsapp'].includes(kind)) { l.value = ''; } if (kind === 'business') { l.businessAction = 'call'; } return l; }
  setAlt(v: string) { if (v) { this.val.alt = v; } else { delete this.val.alt; } this.emit(); }
  mediaUrl(id: number) { return this.ctx.media.find(m => m.id === id)?.url; }
  mediaAlt(id: number) { return this.ctx.media.find(m => m.id === id)?.alt_text || undefined; }
  setVideo(url: string) {
    this.videoUrl = url; let m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (m) { this.videoErr = false; return this.set({ provider: 'youtube', videoId: m[1] }); }
    m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) { this.videoErr = false; return this.set({ provider: 'vimeo', videoId: m[1] }); }
    this.videoErr = !!url;
  }
  toggle(o: any) { const a: any[] = [...(this.val || [])]; const i = a.indexOf(o); i >= 0 ? a.splice(i, 1) : a.push(o); this.set(a.length || this.required ? a : undefined); }
  hasMedia(m: any) { return (this.val || []).some((x: any) => x.mediaId === m.id); }
  toggleMedia(m: any) { const a: any[] = [...(this.val || [])]; const i = a.findIndex(x => x.mediaId === m.id); i >= 0 ? a.splice(i, 1) : a.push({ mediaId: m.id, ...(m.alt_text ? { alt: m.alt_text } : {}) }); this.set(a); }
  itemTitle(it: any, i: number) { return (it && typeof it === 'object' && (it.title || it.label || it.question || it.author)) || '#' + (i + 1); }
  addItem() { const a = this.val || []; let v = defaultsFor(this.s.items, this.ctx.defs, String(this.key), this.ctx); if (v && typeof v === 'object' && 'id' in (resolve(this.s.items, this.ctx.defs).properties || {}) && !v.id) { v.id = nid(); } a.push(v ?? {}); this.set(a); }
  removeItem(i: number) { const a = [...this.val]; a.splice(i, 1); this.set(a); }
  moveItem(i: number, d: number) { const a = [...this.val]; [a[i], a[i + d]] = [a[i + d], a[i]]; this.set(clone(a)); }
}

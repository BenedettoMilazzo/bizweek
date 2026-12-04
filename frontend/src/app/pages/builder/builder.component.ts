import { Component, ElementRef, HostListener, Inject, NgZone, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { Observable, Subject, Subscription, debounceTime, forkJoin, of, catchError, map } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { environment } from '../../../environments/environment';
import { FieldComponent, FieldCtx } from './field.component';
import { clone, defaultsFor, nid, resolve } from './schema.util';

interface Loc { list: any[]; index: number; node: any; parent: any | null; }

/**
 * Editor visuale: struttura (drag & drop), palette componenti, proprietà generate dallo schema,
 * anteprima con lo stesso renderer del sito pubblico, autosalvataggio con revisione, annulla/ripeti, pubblicazione.
 */
@Component({
  selector: 'ins-builder', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, DragDropModule, FieldComponent],
  styles: [`
    :host{display:flex;flex-direction:column;height:100vh;min-height:560px;background:#F6F5F1;color:#0E1A33}
    .bar{height:56px;background:#0E1A33;color:#fff;display:flex;align-items:center;gap:.5rem;padding:0 .75rem;flex-shrink:0}
    .bar .btn{--bs-btn-color:#fff}
    .main{flex:1;display:flex;min-height:0}
    .left{width:280px;background:#fff;border-right:1px solid #e7e5df;display:flex;flex-direction:column;min-height:0;flex-shrink:0}
    .right{width:330px;background:#fff;border-left:1px solid #e7e5df;overflow:auto;padding:.75rem;flex-shrink:0}
    .center{flex:1;overflow:auto;display:flex;justify-content:center;padding:1rem}
    .frame{background:#fff;box-shadow:0 8px 30px rgba(14,26,51,.12);border:0;height:100%;transition:width .2s}
    .scroll{overflow:auto;flex:1;padding:.5rem}
    .pal{display:grid;grid-template-columns:1fr 1fr;gap:.35rem}
    .pal button{border:1px solid #e7e5df;background:#fff;border-radius:8px;padding:.45rem .3rem;font-size:.75rem;display:flex;flex-direction:column;align-items:center;gap:.2rem}
    .pal button:hover{border-color:#2D46E6;color:#2D46E6}
    .preset-chips{display:flex;flex-wrap:wrap;gap:.3rem;margin-bottom:.55rem}
    .preset-chips button{
      border:1px solid #e7e5df;background:#fff;border-radius:999px;padding:.2rem .55rem;
      font-size:.68rem;font-weight:700;color:#475569;cursor:pointer;
    }
    .preset-chips button.on{background:#2D46E6;border-color:#2D46E6;color:#fff}
    .preset-grid{display:flex;flex-direction:column;gap:.45rem}
    .preset-card{
      display:grid;grid-template-columns:52px 1fr;gap:.65rem;align-items:center;
      border:1px solid #e7e5df;background:#fff;border-radius:12px;padding:.55rem .65rem;
      text-align:left;cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .15s;
    }
    .preset-card:hover{border-color:#2D46E6;box-shadow:0 8px 20px rgba(45,70,230,.12);transform:translateY(-1px)}
    .preset-card:disabled{opacity:.55;cursor:wait;transform:none;box-shadow:none}
    .preset-thumb{
      width:52px;height:40px;border-radius:8px;display:grid;place-items:center;color:#fff;
      background:linear-gradient(145deg,#1E1B4B,#2D46E6 55%,#FF6A3D);
    }
    .preset-card .t{font-size:.8rem;font-weight:800;color:#0E1A33;line-height:1.2}
    .preset-card .d{font-size:.68rem;color:#697386;line-height:1.35;margin-top:.1rem}
    .preset-card .g{font-size:.62rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#2D46E6;margin-bottom:.1rem}
    .node{display:flex;align-items:center;gap:.25rem;padding:.2rem .35rem;border-radius:6px;font-size:.8rem;cursor:pointer;background:#fff}
    .node:hover{background:#F1F3FE}.node.sel{background:#2D46E6;color:#fff}
    .node .acts{margin-left:auto;display:none}.node:hover .acts,.node.sel .acts{display:flex}
    .node .acts button{border:0;background:transparent;color:inherit;padding:0 .15rem;font-size:.75rem}
    .kids{padding-left:.9rem;border-left:1px dashed #d9d6ce;margin-left:.45rem;min-height:4px}
    .cdk-drag-preview{box-shadow:0 6px 18px rgba(0,0,0,.2)}.cdk-drag-placeholder{opacity:.3}
    .fs-8{font-size:.72rem}
    .panel-title{font-size:.74rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#697386}
    .preview-empty{max-width:420px;text-align:center;margin:auto;padding:2rem;color:#697386}
    @media (max-width: 900px){
      .bar{height:auto;min-height:56px;flex-wrap:wrap;padding:.45rem .6rem}
      .bar .save-state{order:10;width:100%;min-width:0!important}
      .main{position:relative}
      .left,.right{position:absolute;z-index:5;top:0;bottom:0;box-shadow:0 12px 30px rgba(14,26,51,.18);transition:transform .2s ease}
      .left{left:0;transform:translateX(-105%)}.left.mobile-open{transform:translateX(0)}
      .right{right:0;transform:translateX(105%)}.right.mobile-open{transform:translateX(0)}
      .center{width:100%;padding:.75rem}
      .frame{min-height:calc(100vh - 100px)}
    }
    @media (max-width: 560px){
      .bar select{max-width:150px}.bar .btn{padding:.35rem .45rem}.bar .btn-accent{flex:1}
      .center{padding:.4rem}.frame{width:100%!important}
    }
  `],
  template: `
  <div class="bar">
    <a class="btn btn-sm btn-link" routerLink="/admin/sito" title="Torna al sito attivita'"><lucide-icon name="chevron-left" [size]="18"></lucide-icon><span class="d-none d-lg-inline ms-1">Sito attivita'</span></a>
    <strong class="d-none d-md-inline text-truncate" style="max-width:190px" [title]="siteChromeTitle">{{ site?.name }}</strong>
    <select class="form-select form-select-sm w-auto" [ngModel]="pageId" (ngModelChange)="goPage($event)"><option *ngFor="let p of site?.pages" [ngValue]="p.id">{{ p.title }}</option></select>
    <button class="btn btn-sm btn-outline-light d-lg-none" (click)="leftOpen = !leftOpen" title="Apri componenti"><lucide-icon name="layers" [size]="16"></lucide-icon></button>
    <div class="vr bg-white mx-1"></div>
    <button class="btn btn-sm" (click)="undo()" [disabled]="!undoStack.length" title="Annulla (Ctrl+Z)"><lucide-icon name="undo-2" [size]="16"></lucide-icon></button>
    <button class="btn btn-sm" (click)="redo()" [disabled]="!redoStack.length" title="Ripeti (Ctrl+Y)"><lucide-icon name="redo-2" [size]="16"></lucide-icon></button>
    <span class="fs-7 ms-1 save-state" [class.text-warning]="saveState === 'error'" style="min-width:150px">{{ saveLabel }}</span>
    <div class="ms-auto btn-group btn-group-sm">
      <button class="btn" [class.btn-light]="device === 'desktop'" (click)="device = 'desktop'" title="Desktop"><lucide-icon name="monitor" [size]="16"></lucide-icon></button>
      <button class="btn" [class.btn-light]="device === 'tablet'" (click)="device = 'tablet'" title="Tablet"><lucide-icon name="tablet" [size]="16"></lucide-icon></button>
      <button class="btn" [class.btn-light]="device === 'mobile'" (click)="device = 'mobile'" title="Mobile"><lucide-icon name="smartphone" [size]="16"></lucide-icon></button>
    </div>
    <button class="btn btn-sm btn-outline-light" (click)="showHistory = !showHistory" title="Cronologia"><lucide-icon name="history" [size]="16"></lucide-icon></button>
    <button class="btn btn-sm btn-outline-light d-lg-none" (click)="rightOpen = !rightOpen" title="Apri impostazioni"><lucide-icon name="sliders-horizontal" [size]="16"></lucide-icon></button>
    <button class="btn btn-sm btn-outline-light" (click)="saveNow('manual')" [disabled]="saving"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button>
    <a class="btn btn-sm btn-outline-light" *ngIf="previewUrl" [href]="previewBase + pageSlug" target="_blank" rel="noopener"><lucide-icon name="external-link" [size]="16"></lucide-icon></a>
    <button class="btn btn-sm btn-accent" (click)="publish()" [disabled]="saving || publishing"><lucide-icon name="send" [size]="16"></lucide-icon> Pubblica</button>
  </div>
  <div class="alert alert-warning m-0 rounded-0 py-2 d-flex justify-content-between align-items-center" *ngIf="conflict">La pagina e' stata modificata da un'altra sessione. Le tue ultime modifiche non sono state salvate. <button class="btn btn-sm btn-warning" (click)="reloadPage()">Ricarica la versione aggiornata</button></div>
  <div class="alert alert-danger m-0 rounded-0 py-2 fs-7" *ngIf="saveError">{{ saveError }}</div>
  <div class="main" *ngIf="content; else loadingTpl">
    <div class="left" [class.mobile-open]="leftOpen">
      <div class="btn-group btn-group-sm m-2 flex-wrap">
        <button class="btn" [class.btn-primary]="leftTab === 'sections'" [class.btn-outline-primary]="leftTab !== 'sections'" (click)="leftTab = 'sections'"><lucide-icon name="layout-template" [size]="14"></lucide-icon> Sezioni</button>
        <button class="btn" [class.btn-primary]="leftTab === 'tree'" [class.btn-outline-primary]="leftTab !== 'tree'" (click)="leftTab = 'tree'"><lucide-icon name="layers" [size]="14"></lucide-icon> Struttura</button>
        <button class="btn" [class.btn-primary]="leftTab === 'add'" [class.btn-outline-primary]="leftTab !== 'add'" (click)="leftTab = 'add'"><lucide-icon name="plus" [size]="14"></lucide-icon> Blocchi</button>
      </div>
      <div class="scroll" *ngIf="leftTab === 'sections'">
        <div class="d-flex justify-content-between align-items-center mb-2"><span class="panel-title">Sezioni pronte</span><button class="btn-close d-lg-none" (click)="leftOpen = false" aria-label="Chiudi sezioni"></button></div>
        <input class="form-control form-control-sm mb-2" [(ngModel)]="presetQuery" placeholder="Cerca sezione..." aria-label="Cerca sezione">
        <div class="preset-chips">
          <button type="button" [class.on]="!presetGroup" (click)="presetGroup = ''">Tutte</button>
          <button type="button" *ngFor="let g of presetGroups" [class.on]="presetGroup === g" (click)="presetGroup = g">{{ g }}</button>
        </div>
        <div class="fs-8 text-muted mb-2">Clicca per aggiungere la sezione alla pagina. Poi selezionala e modifica i contenuti.</div>
        <div class="preset-grid">
          <button type="button" class="preset-card" *ngFor="let p of filteredPresets" (click)="addPreset(p)" [disabled]="presetBusy === p.id" [title]="p.description">
            <span class="preset-thumb" [attr.data-thumb]="p.thumb"><lucide-icon [name]="p.icon || 'layout-template'" [size]="18"></lucide-icon></span>
            <span>
              <span class="g">{{ p.group }}</span>
              <span class="t d-block">{{ p.title }}</span>
              <span class="d d-block">{{ p.description }}</span>
            </span>
          </button>
        </div>
        <ins-empty *ngIf="!filteredPresets.length" icon="search" title="Nessuna sezione" text="Prova un altro filtro o termine."></ins-empty>
      </div>
      <div class="scroll" *ngIf="leftTab === 'add'">
        <div class="d-flex justify-content-between align-items-center mb-2"><span class="panel-title">Componenti</span><button class="btn-close d-lg-none" (click)="leftOpen = false" aria-label="Chiudi componenti"></button></div>
        <input class="form-control form-control-sm mb-2" [(ngModel)]="paletteQuery" placeholder="Cerca un blocco..." aria-label="Cerca blocco">
        <div class="fs-8 text-muted mb-2">Header e footer in Layout. {{ selected ? 'Inserimento dentro/dopo: ' + title(selected) : 'Altri blocchi in fondo alla pagina' }}</div>
        <ng-container *ngFor="let g of filteredGroups"><div class="fs-8 text-uppercase fw-bold text-muted mt-2 mb-1">{{ g.name }}</div>
          <div class="pal"><button *ngFor="let c of g.items" (click)="add(c.type)" [title]="c.title"><lucide-icon [name]="c.icon || 'store'" [size]="18"></lucide-icon>{{ c.title }}</button></div></ng-container>
        <ins-empty *ngIf="!filteredGroups.length" icon="search" title="Nessun blocco trovato" text="Prova con un altro termine."></ins-empty>
      </div>
      <div class="scroll" *ngIf="leftTab === 'tree'">
        <ng-template #tree let-list="list">
          <div cdkDropList [cdkDropListData]="list" (cdkDropListDropped)="drop($event)">
            <div *ngFor="let n of list; let i = index" cdkDrag [cdkDragData]="n">
              <div class="node" [class.sel]="selected?.id === n.id" (click)="select(n)">
                <lucide-icon name="grip-vertical" [size]="13" cdkDragHandle style="cursor:grab"></lucide-icon>
                <lucide-icon [name]="def(n.type)?.icon || 'square'" [size]="13"></lucide-icon>
                <span class="text-truncate" [class.text-decoration-line-through]="n.hidden">{{ n.label || title(n) }}</span>
                <span class="acts"><button (click)="$event.stopPropagation(); moveBy(n, -1)" title="Su">↑</button><button (click)="$event.stopPropagation(); moveBy(n, 1)" title="Giu">↓</button><button (click)="$event.stopPropagation(); duplicate(n)" title="Duplica">⧉</button><button (click)="$event.stopPropagation(); remove(n)" title="Elimina">✕</button></span>
              </div>
              <div class="kids" *ngIf="n.children"><ng-container *ngTemplateOutlet="tree; context: { list: n.children }"></ng-container></div>
            </div>
          </div>
        </ng-template>
        <ng-container *ngTemplateOutlet="tree; context: { list: content.sections }"></ng-container>
        <ins-empty *ngIf="!content.sections.length" icon="layers" title="Pagina vuota" text="Aggiungi header, footer o una sezione da Blocchi / Sezioni."></ins-empty>
      </div>
    </div>
    <div class="center"><iframe #frame class="frame" *ngIf="previewUrl" [src]="previewUrl" [style.width]="device === 'desktop' ? '100%' : (device === 'tablet' ? '820px' : '390px')" title="Anteprima del sito" (load)="onFrameLoad()"></iframe><div class="preview-empty" *ngIf="!previewUrl && !loadError"><ins-spinner></ins-spinner><p class="mt-3 mb-0">Sto preparando l'anteprima del tuo sito...</p></div></div>
    <div class="right" [class.mobile-open]="rightOpen">
      <div class="d-flex justify-content-end d-lg-none"><button class="btn-close" (click)="rightOpen = false" aria-label="Chiudi impostazioni"></button></div>
      <ng-container *ngIf="showHistory">
        <div class="d-flex justify-content-between"><h3 class="h6">Cronologia bozza</h3><button class="btn-close" (click)="showHistory = false"></button></div>
        <div class="d-flex justify-content-between align-items-center border-bottom py-1 fs-7" *ngFor="let h of history"><span>Rev. {{ h.revision }} · {{ h.reason }}<br><span class="text-muted">{{ h.created_at | date:'d/M HH:mm':'':'it' }}</span></span><button class="btn btn-sm btn-outline-primary" (click)="restore(h)" [disabled]="h.revision === revision">Ripristina</button></div>
        <hr>
      </ng-container>
      <ng-container *ngIf="selected as n; else noSel">
        <div class="d-flex justify-content-between align-items-center mb-2"><h3 class="h6 mb-0">{{ def(n.type)?.title }}</h3><button class="btn btn-sm btn-link" (click)="select(null)">Chiudi</button></div>
        <ul class="nav nav-pills nav-fill mb-2 fs-7"><li class="nav-item" *ngFor="let t of rightTabs"><button class="nav-link py-1" [class.active]="rightTab === t.k" (click)="rightTab = t.k">{{ t.l }}</button></li></ul>
        <ng-container *ngIf="rightTab === 'props'">
          <ins-field *ngFor="let p of propKeys(n); trackBy: trackStr" [parent]="n.props" [key]="p" [schema]="propSchema(n).properties[p]" [required]="(propSchema(n).required || []).includes(p)" [ctx]="ctx" (changed)="changed()"></ins-field>
          <div *ngIf="!propKeys(n).length" class="fs-7 text-muted">Nessuna proprietà per questo componente: i dati arrivano dalla scheda attività.</div>
        </ng-container>
        <ng-container *ngIf="rightTab === 'data'">
          <div class="fs-7 text-muted mb-2">Collega un campo ai dati della scheda: si aggiornerà automaticamente.</div>
          <div class="mb-2" *ngFor="let b of def(n.type)?.bindable_props"><label class="form-label fs-8 mb-0">{{ b }}</label>
            <select class="form-select form-select-sm" [ngModel]="n.bindings?.[b]?.source || ''" (ngModelChange)="bind(n, b, $event)"><option value="">Contenuto fisso</option><option *ngFor="let s of sourcesFor(n, b); trackBy: trackSrc" [value]="s.source">{{ s.label }}{{ s.value ? ' — ' + (s.value + '').slice(0, 30) : '' }}</option></select></div>
          <div *ngIf="!def(n.type)?.bindable_props?.length" class="fs-7 text-muted">Questo componente non ha campi collegabili.</div>
        </ng-container>
        <ng-container *ngIf="rightTab === 'style'">
          <div class="btn-group btn-group-sm w-100 mb-2"><button class="btn" *ngFor="let d of ['desktop','tablet','mobile']" [class.btn-primary]="styleDevice === d" [class.btn-outline-primary]="styleDevice !== d" (click)="styleDevice = d">{{ d }}</button></div>
          <ins-field [parent]="stylesOf(n)" [key]="styleDevice" [schema]="{ $ref: '#/$defs/styleProps' }" [required]="false" [ctx]="ctx" (changed)="styleChanged(n)" [bare]="true"></ins-field>
        </ng-container>
        <ng-container *ngIf="rightTab === 'vis'">
          <label class="form-label fs-8 mb-0">Nome nel pannello struttura</label><input class="form-control form-control-sm mb-2" maxlength="60" [ngModel]="n.label" (ngModelChange)="setMeta(n, 'label', $event || undefined)">
          <div class="form-check form-switch" *ngFor="let d of ['desktop','tablet','mobile']"><input type="checkbox" class="form-check-input" [ngModel]="n.visibility?.[d] !== false" (ngModelChange)="setVis(n, d, $event)"><label class="form-check-label fs-7">Visibile su {{ d }}</label></div>
          <div class="form-check form-switch"><input type="checkbox" class="form-check-input" [ngModel]="!!n.hidden" (ngModelChange)="setMeta(n, 'hidden', $event || undefined)"><label class="form-check-label fs-7">Nascondi ovunque</label></div>
          <div class="fs-8 text-muted mt-2">ID nodo: {{ n.id }}</div>
        </ng-container>
      </ng-container>
      <ng-template #noSel><div class="text-muted fs-7 text-center mt-4"><lucide-icon name="mouse-pointer-click" [size]="28"></lucide-icon><p class="mt-2">Seleziona un elemento nell'anteprima o nella struttura per modificarlo.</p></div></ng-template>
    </div>
  </div>
  <ng-template #loadingTpl><div class="p-5"><ins-spinner></ins-spinner><div class="text-danger text-center" *ngIf="loadError">{{ loadError }}</div></div></ng-template>`,
})
export class BuilderComponent implements OnInit, OnDestroy {
  @ViewChild('frame') frame?: ElementRef<HTMLIFrameElement>;
  siteId = 0; pageId = 0; site: any; page: any; content: any; revision = 0; components: any[] = []; groups: any[] = []; schema: any; sources: any[] = [];
  ctx: FieldCtx = { defs: {}, media: [], pages: [], locations: [], selection: [] };
  selected: any = null; leftTab: 'sections' | 'add' | 'tree' = 'sections'; rightTab = 'props'; styleDevice = 'desktop'; device = 'desktop';
  leftOpen = false; rightOpen = false; paletteQuery = '';
  presets: any[] = []; presetQuery = ''; presetGroup = ''; presetBusy: string | null = null;
  rightTabs = [{ k: 'props', l: 'Contenuto' }, { k: 'data', l: 'Dati' }, { k: 'style', l: 'Stile' }, { k: 'vis', l: 'Visibilità' }];
  undoStack: string[] = []; redoStack: string[] = []; private last = '';
  saveState: 'saved' | 'dirty' | 'saving' | 'error' = 'saved'; saving = false; publishing = false; conflict = false; saveError = ''; loadError = '';
  previewUrl: SafeResourceUrl | null = null; previewBase = ''; showHistory = false; history: any[] = []; services: any[] = []; products: any[] = [];
  private autosave$ = new Subject<void>(); private subs: Subscription[] = []; private browser: boolean; private pendingAgain = false;

  constructor(private api: ApiService, private toast: ToastService, private route: ActivatedRoute, private router: Router, private san: DomSanitizer, private zone: NgZone, @Inject(PLATFORM_ID) pid: object) {
    this.browser = isPlatformBrowser(pid);
  }
  get saveLabel() { return ({ saved: 'Tutte le modifiche salvate', dirty: 'Modifiche non salvate…', saving: 'Salvataggio…', error: 'Salvataggio non riuscito' } as any)[this.saveState]; }
  get siteChromeTitle() { return 'Editor del sito della tua attivita: ' + (this.site?.name || ''); }
  get pageSlug() { const s = this.page?.slug || '/'; return s === '/' ? '' : s.replace(/^\//, ''); }
  get previewOrigin() { return new URL(environment.backendUrl, environment.siteUrl).origin; }
  get filteredGroups() {
    const q = this.paletteQuery.trim().toLocaleLowerCase();
    if (!q) { return this.groups; }
    return this.groups.map(g => ({ ...g, items: g.items.filter((c: any) => `${c.title} ${c.type}`.toLocaleLowerCase().includes(q)) })).filter(g => g.items.length);
  }
  get presetGroups(): string[] {
    return Array.from(new Set(this.presets.map(p => p.group).filter(Boolean)));
  }
  get filteredPresets() {
    const q = this.presetQuery.trim().toLocaleLowerCase();
    return this.presets.filter(p => {
      if (this.presetGroup && p.group !== this.presetGroup) { return false; }
      if (!q) { return true; }
      return `${p.title} ${p.description} ${p.group}`.toLocaleLowerCase().includes(q);
    });
  }

  ngOnInit() {
    if (!this.browser) { return; }
    this.subs.push(this.autosave$.pipe(debounceTime(1500)).subscribe(() => this.saveNow('autosave')));
    this.subs.push(this.route.paramMap.subscribe(pm => { this.siteId = +pm.get('siteId')!; this.pageId = +pm.get('pageId')!; this.loadAll(); }));
  }
  ngOnDestroy() { this.subs.forEach(s => s.unsubscribe()); }

  @HostListener('window:message', ['$event']) onMessage(e: MessageEvent) {
    if (!this.content || e.origin !== this.previewOrigin || e.data?.type !== 'ins-select') { return; }
    const loc = this.locate(e.data.id); if (loc) { this.select(loc.node); this.leftTab = 'tree'; }
  }
  @HostListener('window:keydown', ['$event']) onKey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') { return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
    if ((e.key === 'Delete') && this.selected) { this.remove(this.selected); }
  }
  @HostListener('window:beforeunload', ['$event']) onUnload(e: BeforeUnloadEvent) { if (this.saveState === 'dirty' || this.saving) { e.preventDefault(); e.returnValue = ''; } }

  private loadAll() {
    this.loadError = '';
    const first = !this.site || this.site.id !== this.siteId;
    const meta = first ? forkJoin({
      site: this.api.get<any>('/websites/' + this.siteId), comps: this.api.get<any[]>('/builder/components'), schema: this.api.getRaw('/builder/schema').pipe(map((r: any) => r.data ?? r)),
      presets: this.api.get<any[]>('/builder/section-presets').pipe(catchError(() => of([]))),
      sources: this.api.get<any[]>('/builder/data-sources').pipe(catchError(() => of([]))), media: this.api.get<any[]>('/business/media').pipe(catchError(() => of([]))),
      locations: this.api.get<any[]>('/business/locations').pipe(catchError(() => of([]))), services: this.api.get<any[]>('/business/services').pipe(catchError(() => of([]))), products: this.api.get<any[]>('/business/products').pipe(catchError(() => of([]))),
    }) : of(null);
    (meta as Observable<any>).subscribe({ next: (m: any) => {
      if (m) {
        this.site = m.site; this.components = m.comps; this.schema = m.schema; this.presets = m.presets || []; this.sources = m.sources; this.services = m.services; this.products = m.products;
        const cats: Record<string, any[]> = {}; m.comps.filter((c: any) => c.type !== 'column').forEach((c: any) => (cats[c.category] = cats[c.category] || []).push(c));
        const order = ['Layout', 'Struttura', 'Contenuti', 'Aziendali dinamici', 'Avanzati'];
        const layoutOrder = ['header', 'footer', 'navigation-menu', 'section'];
        this.groups = [
          ...order.filter(k => cats[k]).map(k => ({
            name: k,
            items: k === 'Layout'
              ? [...(cats[k] || [])].sort((a, b) => {
                  const ia = layoutOrder.indexOf(a.type); const ib = layoutOrder.indexOf(b.type);
                  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.title.localeCompare(b.title);
                })
              : cats[k],
          })),
          ...Object.keys(cats).filter(k => !order.includes(k)).map(k => ({ name: k, items: cats[k] })),
        ];
        const images = m.media.filter((x: any) => x.kind === 'image');
        this.ctx = { defs: m.schema.$defs, media: images, locations: m.locations, pages: [], selection: [], firstMediaId: images[0]?.id };
        const pageRequests = (m.site.pages || []).map((p: any) => this.api.get<any>(`/websites/${this.siteId}/pages/${p.id}`));
        (pageRequests.length ? forkJoin(pageRequests) : of([])).subscribe((pages: any) => {
          this.ctx.pages = pages.map((p: any) => ({ nodeId: p.content?.nodeId, title: p.title })).filter((p: any) => p.nodeId);
          this.ctx.homeNodeId = pages.find((p: any) => p.page_type === 'home')?.content?.nodeId || this.ctx.pages[0]?.nodeId;
        });
      }
      this.loadPage();
    }, error: (e: any) => this.loadError = apiError(e) });
  }
  private loadPage() {
    this.api.get<any>(`/websites/${this.siteId}/pages/${this.pageId}`).subscribe({ next: p => {
      this.page = p; this.revision = p.draft_revision; this.content = p.content || { nodeId: nid(), sections: [] };
      this.content.sections = this.content.sections || [];
      this.last = JSON.stringify(this.content); this.undoStack = []; this.redoStack = []; this.selected = null; this.conflict = false; this.saveError = ''; this.saveState = 'saved';
      this.refreshPreview(true); this.loadHistory();
    }, error: e => this.loadError = apiError(e) });
  }
  reloadPage() { this.loadPage(); }
  loadHistory() { this.api.get<any[]>(`/websites/${this.siteId}/pages/${this.pageId}/history`).subscribe(h => this.history = h); }
  goPage(id: number | string) {
    const nextId = Number(id);
    if (!nextId || nextId === this.pageId) { return; }
    const go = () => this.router.navigate(['/builder', this.siteId, nextId]);
    if (this.saveState === 'dirty') { this.saveNow('manual', go); } else { go(); }
  }

  // ---------- anteprima
  private refreshPreview(newToken = false) {
    const load = () => { this.previewUrl = this.san.bypassSecurityTrustResourceUrl(this.previewBase + this.pageSlug + '?r=' + this.revision + '&t=' + Date.now()); };
    if (newToken || !this.previewBase) {
      this.api.post<any>(`/websites/${this.siteId}/preview`).subscribe({ next: r => { this.previewBase = r.url.replace(/\/?$/, '/'); load(); }, error: e => this.toast.error(apiError(e)) });
    } else { load(); }
  }
  private highlight() {
    const w = this.frame?.nativeElement.contentWindow; if (w) { w.postMessage({ type: 'ins-highlight', id: this.selected?.id || null }, this.previewOrigin); }
  }
  onFrameLoad() { setTimeout(() => this.highlight()); }

  // ---------- struttura documento
  def(type: string) { return this.components.find(c => c.type === type); }
  title(n: any) { const p = n.props || {}; const t = p.title || p.text || p.label || ''; return (this.def(n.type)?.title || n.type) + (t ? ': ' + String(t).slice(0, 24) : ''); }
  locate(id: string, list: any[] = this.content.sections, parent: any = null): Loc | null {
    for (let i = 0; i < list.length; i++) {
      const n = list[i]; if (n.id === id) { return { list, index: i, node: n, parent }; }
      if (n.children) { const r = this.locate(id, n.children, n); if (r) { return r; } }
    }
    return null;
  }
  private cache = new Map<string, any>();
  private memo<T>(k: string, f: () => T): T { if (!this.cache.has(k)) { this.cache.set(k, f()); } return this.cache.get(k); }
  trackStr = (_: number, s: string) => s;
  trackSrc = (_: number, s: any) => s.source;
  propSchema(n: any) { return this.memo('ps:' + n.type, () => resolve(this.def(n.type)?.props_schema || {}, this.ctx.defs)); }
  propKeys(n: any): string[] { return this.memo('pk:' + n.type, () => Object.keys(this.propSchema(n).properties || {})); }
  sourcesFor(n: any, prop: string) { return this.memo('src:' + n.type + ':' + prop, () => this.sourcesCalc(n, prop)); }
  private sourcesCalc(n: any, prop: string) {
    const allowed = this.def(n.type)?.bindings_schema?.properties?.[prop]?.allOf?.[1]?.properties?.source?.enum as string[] | undefined;
    return this.sources.filter(s => !allowed || allowed.includes(s.source));
  }
  select(n: any) {
    this.selected = n; this.rightTab = 'props';
    if (n) { this.ctx = { ...this.ctx, selection: n.type === 'business-products' ? this.products : this.services }; }
    setTimeout(() => this.highlight());
  }
  private newNode(type: string): any {
    const d = this.def(type); const node: any = { id: nid(), type, props: defaultsFor(d.props_schema, this.ctx.defs, '', this.ctx) || {} };
    if (d.accepts_children) { node.children = []; }
    if (type === 'section') { node.children = [{ id: nid(), type: 'container', props: { maxWidth: 'lg' }, children: [] }]; }
    if (type === 'row') { node.children = [this.newNode('column'), this.newNode('column')]; }
    if (type === 'column') { node.props = { span: { desktop: 6, tablet: 6, mobile: 12 } }; }
    if (type === 'grid') { node.props = { columns: { desktop: 3, tablet: 2, mobile: 1 }, gap: 24 }; }
    if (type === 'spacer') { node.props = { height: { desktop: 48, tablet: 32, mobile: 24 } }; }
    if (type === 'header') {
      node.props = { logoSource: 'business', showBusinessName: true, sticky: true, transparentOnTop: false };
      node.children = [this.newNode('navigation-menu')];
    }
    if (type === 'footer') {
      node.props = { columns: 3, showBusinessInfo: true, showSocial: true, showLegal: true, copyrightText: '' };
    }
    if (type === 'navigation-menu') {
      node.props = { source: 'auto', orientation: 'horizontal', mobileStyle: 'drawer', items: [] };
    }
    if (type === 'contact-form') { node.props = { ...node.props, fields: [{ id: 'nome', type: 'text', label: 'Nome', required: true }, { id: 'email', type: 'email', label: 'Email', required: true }, { id: 'messaggio', type: 'textarea', label: 'Messaggio', required: true }], privacyConsent: true }; }
    if (type === 'business-contacts') { node.props.fields = ['phone', 'email', 'whatsapp']; }
    if (type === 'business-info') { node.props.fields = ['name', 'address', 'phone', 'hours']; }
    if (type === 'google-maps') { node.props.query = 'Catania'; }
    return node;
  }
  private findRootByType(type: string): any | null {
    return (this.content?.sections || []).find((n: any) => n.type === type) || null;
  }
  private setChromeNodeId(kind: 'header' | 'footer', nodeId: string) {
    const key = kind === 'header' ? 'headerNodeId' : 'footerNodeId';
    this.api.put(`/websites/${this.siteId}`, { site_settings: { [key]: nodeId } }).subscribe({
      next: (s: any) => {
        if (this.site) { this.site.site_settings = { ...(this.site.site_settings || {}), [key]: nodeId }; }
        if (s?.site_settings) { this.site = { ...this.site, ...s, site_settings: s.site_settings }; }
      },
      error: () => { /* la pagina resta comunque con il nodo; il chrome globale e' opzionale */ },
    });
  }
  add(type: string) {
    const d = this.def(type);
    if ((type === 'image' || type === 'image-gallery') && !this.ctx.firstMediaId) { this.toast.show('Carica prima almeno un\'immagine nella sezione Foto e video', 'warning'); return; }
    if (type === 'video') { const url = prompt('Indirizzo del video YouTube o Vimeo'); if (!url) { return; } const yt = url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{6,})/); const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/); if (!yt && !vm) { this.toast.error('Indirizzo video non riconosciuto'); return; } const n = this.newNode('video'); n.props.source = yt ? { provider: 'youtube', videoId: yt[1] } : { provider: 'vimeo', videoId: vm![1] }; return this.insert(n, d); }
    if (type === 'header' || type === 'footer') {
      const existing = this.findRootByType(type);
      if (existing) {
        this.select(existing);
        this.leftTab = 'tree';
        this.toast.show((type === 'header' ? 'Header' : 'Footer') + ' gia\' presente: selezionato nella struttura', 'info');
        return;
      }
      const node = this.newNode(type);
      const root = this.content.sections;
      if (type === 'header') { root.unshift(node); } else { root.push(node); }
      this.changed();
      this.select(node);
      this.leftTab = 'tree';
      this.setChromeNodeId(type, node.id);
      this.toast.ok((type === 'header' ? 'Header' : 'Footer') + ' aggiunto alla pagina');
      return;
    }
    this.insert(this.newNode(type), d);
  }
  addPreset(p: { id: string; title?: string }) {
    if (this.presetBusy) { return; }
    this.presetBusy = p.id;
    this.api.get<any>('/builder/section-presets/' + p.id).subscribe({
      next: (res) => {
        const nodes = res?.nodes || [];
        if (!nodes.length) { this.toast.error('Sezione vuota'); this.presetBusy = null; return; }
        const root = this.content.sections;
        const sel = this.selected;
        let top = -1;
        if (sel) {
          top = root.findIndex((s: any) => s === sel || JSON.stringify(s).includes('"' + sel.id + '"'));
        }
        const at = top >= 0 ? top + 1 : root.length;
        root.splice(at, 0, ...nodes);
        this.changed();
        this.select(nodes[0]);
        this.leftTab = 'tree';
        this.leftOpen = false;
        this.toast.ok((p.title || 'Sezione') + ' aggiunta');
        this.presetBusy = null;
      },
      error: (e) => { this.toast.error(apiError(e)); this.presetBusy = null; },
    });
  }
  private insert(node: any, d: any) {
    const sel = this.selected; const sd = sel ? this.def(sel.type) : null; const root = this.content.sections;
    const wrapCol = (n: any) => { const c = this.newNode('column'); c.children = [n]; return c; };
    if (d.root_only) {
      const top = sel ? root.findIndex((s: any) => s === sel || JSON.stringify(s).includes('"' + sel.id + '"')) : -1;
      root.splice(top >= 0 ? top + 1 : root.length, 0, node);
    } else if (sel && sd?.accepts_children) {
      sel.children = sel.children || [];
      sel.children.push(sd.children_type === 'columnNode' && node.type !== 'column' ? wrapCol(node) : node);
    } else if (sel) {
      const loc = this.locate(sel.id)!; const pd = loc.parent ? this.def(loc.parent.type) : null;
      loc.list.splice(loc.index + 1, 0, pd?.children_type === 'columnNode' && node.type !== 'column' ? wrapCol(node) : node);
    } else {
      root.push(node.type === 'column' ? { ...this.newNode('row'), children: [node] } : node);
    }
    this.changed(); this.select(node);
  }
  remove(n: any) { const l = this.locate(n.id); if (!l) { return; } l.list.splice(l.index, 1); if (this.selected?.id === n.id) { this.select(null); } this.changed(); }
  duplicate(n: any) {
    const l = this.locate(n.id); if (!l) { return; }
    const copy = clone(n); const re = (x: any) => { x.id = nid(); (x.children || []).forEach(re); (x.props?.items || []).forEach((it: any) => { if (it && typeof it === 'object' && typeof it.id === 'string' && it.id.startsWith('n_')) { it.id = nid(); } }); }; re(copy);
    l.list.splice(l.index + 1, 0, copy); this.changed(); this.select(copy);
  }
  moveBy(n: any, d: number) { const l = this.locate(n.id); if (!l) { return; } const j = l.index + d; if (j < 0 || j >= l.list.length) { return; } moveItemInArray(l.list, l.index, j); this.changed(); }
  drop(e: CdkDragDrop<any[]>) { if (e.previousIndex === e.currentIndex) { return; } moveItemInArray(e.container.data, e.previousIndex, e.currentIndex); this.changed(); }
  bind(n: any, prop: string, source: string) {
    n.bindings = n.bindings || {};
    if (source) { n.bindings[prop] = { source }; } else { delete n.bindings[prop]; }
    if (!Object.keys(n.bindings).length) { delete n.bindings; }
    this.changed();
  }
  stylesOf(n: any) { if (!n.styles) { n.styles = {}; } return n.styles; }
  styleChanged(n: any) { Object.keys(n.styles || {}).forEach(k => { if (!n.styles[k] || !Object.keys(n.styles[k]).length) { delete n.styles[k]; } }); if (n.styles && !Object.keys(n.styles).length) { delete n.styles; } this.changed(); }
  setMeta(n: any, k: string, v: any) { if (v === undefined) { delete n[k]; } else { n[k] = v; } this.changed(); }
  setVis(n: any, d: string, on: boolean) { n.visibility = { ...(n.visibility || {}) }; if (on) { delete n.visibility[d]; } else { n.visibility[d] = false; } if (!Object.keys(n.visibility).length) { delete n.visibility; } this.changed(); }

  // ---------- annulla / ripeti / salvataggio
  changed() {
    const now = JSON.stringify(this.content); if (now === this.last) { return; }
    this.undoStack.push(this.last); if (this.undoStack.length > 100) { this.undoStack.shift(); } this.redoStack = []; this.last = now;
    this.saveState = 'dirty'; this.saveError = ''; this.autosave$.next();
  }
  private restoreState(json: string) {
    const selId = this.selected?.id; this.content = JSON.parse(json); this.last = json;
    this.selected = selId ? this.locate(selId)?.node || null : null; this.saveState = 'dirty'; this.autosave$.next();
  }
  undo() { const s = this.undoStack.pop(); if (s === undefined) { return; } this.redoStack.push(this.last); this.restoreState(s); }
  redo() { const s = this.redoStack.pop(); if (s === undefined) { return; } this.undoStack.push(this.last); this.restoreState(s); }
  saveNow(reason: 'autosave' | 'manual', after?: () => void) {
    if (this.conflict) { return; }
    if (this.saving) { this.pendingAgain = true; return; }
    if (this.saveState === 'saved' && reason === 'autosave') { after?.(); return; }
    this.saving = true; this.saveState = 'saving';
    const sent = this.last;
    this.api.put<any>(`/websites/${this.siteId}/pages/${this.pageId}/content`, { base_revision: this.revision, content: JSON.parse(sent), reason }).subscribe({
      next: p => {
        this.saving = false; this.revision = p.draft_revision; this.saveState = this.last === sent ? 'saved' : 'dirty';
        this.refreshPreview(); this.loadHistory();
        if (this.pendingAgain || this.saveState === 'dirty') { this.pendingAgain = false; this.autosave$.next(); }
        after?.();
      },
      error: e => {
        this.saving = false; this.saveState = 'error'; this.pendingAgain = false;
        if (e.status === 409) { this.conflict = true; return; }
        const f = e?.error?.error?.details; const first = f?.errors?.[0] || (f?.fields ? Object.values(f.fields)[0] : null);
        this.saveError = apiError(e) + (first && !apiError(e).includes(String(first)) ? ' — ' + first : '');
      },
    });
  }
  restore(h: any) {
    if (!confirm('Ripristinare la revisione ' + h.revision + '? La bozza attuale verra\' sostituita (resta nella cronologia).')) { return; }
    this.api.post<any>(`/websites/${this.siteId}/pages/${this.pageId}/history/${h.revision}/restore`).subscribe({ next: () => { this.toast.ok('Revisione ripristinata'); this.loadPage(); }, error: e => this.toast.error(apiError(e)) });
  }
  publish() {
    const doIt = () => { this.publishing = true; this.api.post<any>(`/websites/${this.siteId}/publish`, { note: null }).subscribe({ next: r => { this.publishing = false; this.toast.ok('Sito pubblicato (versione ' + r.version.version_number + ')'); }, error: e => { this.publishing = false; this.toast.error(apiError(e)); } }); };
    if (this.saveState !== 'saved') { this.saveNow('manual', doIt); } else { doIt(); }
  }
}

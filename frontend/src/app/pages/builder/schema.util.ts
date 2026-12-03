/** Utilita' per lo schema JSON del builder (risoluzione $ref, valori predefiniti, rich text). */

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function nid(): string { let s = 'n_'; for (let i = 0; i < 10; i++) { s += ALNUM[Math.floor(Math.random() * ALNUM.length)]; } return s; }
export function clone<T>(v: T): T { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

export function refName(s: any): string | null { return s?.$ref ? String(s.$ref).split('/').pop() || null : null; }

/** Risolve $ref e allOf (unendo le proprieta'). */
export function resolve(s: any, defs: any): any {
  if (!s) { return {}; }
  let out = s;
  if (s.$ref) { const { $ref, ...rest } = s; out = { ...resolve(defs[refName(s)!], defs), ...rest }; }
  if (out.allOf) {
    const parts = out.allOf.map((p: any) => resolve(p, defs)).filter((p: any) => !p.if);
    const merged: any = { ...out }; delete merged.allOf;
    parts.forEach((p: any) => { merged.type = merged.type || p.type; merged.properties = { ...(merged.properties || {}), ...(p.properties || {}) }; merged.required = [...(merged.required || []), ...(p.required || [])]; });
    out = merged;
  }
  return out;
}

const TEXT_DEFAULTS: Record<string, string> = { text: 'Nuovo titolo', title: 'Titolo', label: 'Scopri di piu\'', query: 'Catania', name: 'star', question: 'Domanda?', answer: 'Risposta', author: 'Cliente', quote: 'Esperienza eccellente', content: 'Contenuto' };

export function richFromText(text: string): any {
  const blocks = (text || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const inline = (line: string) => {
    const out: any[] = []; const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g; let last = 0; let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      if (m.index > last) { out.push({ type: 'text', text: line.slice(last, m.index) }); }
      if (m[1]) { out.push({ type: 'text', text: m[1], marks: ['bold'] }); } else if (m[2]) { out.push({ type: 'text', text: m[2], marks: ['italic'] }); } else { out.push({ type: 'text', text: m[3], marks: [{ type: 'link', link: { kind: 'url', url: m[4], newTab: true } }] }); }
      last = re.lastIndex;
    }
    if (last < line.length) { out.push({ type: 'text', text: line.slice(last) }); }
    return out.filter(x => x.text !== '');
  };
  const lines = (b: string) => b.split('\n');
  const content = blocks.map(b => {
    const ls = lines(b);
    if (ls.every(l => /^[-*] /.test(l))) { return { type: 'bulletList', items: ls.map(l => ({ content: inline(l.slice(2)) })) }; }
    if (ls.every(l => /^\d+\. /.test(l))) { return { type: 'orderedList', items: ls.map(l => ({ content: inline(l.replace(/^\d+\. /, '')) })) }; }
    if (ls.every(l => /^> ?/.test(l))) { return { type: 'blockquote', content: joinLines(ls.map(l => l.replace(/^> ?/, '')), inline) }; }
    return { type: 'paragraph', content: joinLines(ls, inline) };
  });
  return { type: 'doc', content };
}
function joinLines(ls: string[], inline: (l: string) => any[]) { const out: any[] = []; ls.forEach((l, i) => { if (i) { out.push({ type: 'hardBreak' }); } out.push(...inline(l)); }); return out; }

export function richToText(doc: any): string {
  const inl = (c: any[] = []) => c.map(n => {
    if (n.type === 'hardBreak') { return '\n'; }
    let t = n.text || ''; const marks = n.marks || [];
    const link = marks.find((m: any) => typeof m === 'object' && m.type === 'link');
    if (marks.includes('bold')) { t = '**' + t + '**'; }
    if (marks.includes('italic')) { t = '*' + t + '*'; }
    if (link?.link?.url) { t = '[' + t + '](' + link.link.url + ')'; }
    return t;
  }).join('');
  return (doc?.content || []).map((b: any) => {
    if (b.type === 'bulletList') { return b.items.map((i: any) => '- ' + inl(i.content)).join('\n'); }
    if (b.type === 'orderedList') { return b.items.map((i: any, k: number) => (k + 1) + '. ' + inl(i.content)).join('\n'); }
    if (b.type === 'blockquote') { return inl(b.content).split('\n').map(l => '> ' + l).join('\n'); }
    return inl(b.content);
  }).join('\n\n');
}

/** Valore iniziale per uno schema (default dichiarati + campi obbligatori). */
export function defaultsFor(schema: any, defs: any, key = '', ctx: any = {}): any {
  const ref = refName(schema);
  const s = resolve(schema, defs);
  if (s.default !== undefined) { return clone(s.default); }
  if (ref === 'richText') { return richFromText('Scrivi qui il tuo testo.'); }
  if (ref === 'mediaRef') { return ctx.firstMediaId ? { mediaId: ctx.firstMediaId } : undefined; }
  if (ref === 'link') { return { kind: 'page', pageId: ctx.homeNodeId } ; }
  if (ref === 'nodeId') { return nid(); }
  if (ref === 'color') { return 'token:primary'; }
  if (s.const !== undefined) { return s.const; }
  if (s.enum) { return s.enum[0]; }
  if (s.oneOf) { return s.oneOf[0].enum ? s.oneOf[0].enum[0] : defaultsFor(s.oneOf[0], defs, key, ctx); }
  if (s.type === 'boolean') { return false; }
  if (s.type === 'integer' || s.type === 'number') { return s.minimum ?? 1; }
  if (s.type === 'string') { if (s.pattern === '^[a-z][a-z0-9_]*$') { return 'campo_' + Math.floor(Math.random() * 900 + 100); } return TEXT_DEFAULTS[key] || 'Testo'; }
  if (s.type === 'array') {
    const n = s.minItems || 0; const it = resolve(s.items, defs);
    if (it.enum) { return it.enum.slice(0, Math.max(n, 1)); }
    const arr: any[] = []; for (let i = 0; i < n; i++) { const v = defaultsFor(s.items, defs, key, ctx); if (v !== undefined) { arr.push(v); } }
    return arr;
  }
  if (s.type === 'object' || s.properties) {
    const o: any = {}; const req: string[] = s.required || [];
    Object.entries(s.properties || {}).forEach(([k, p]: [string, any]) => {
      const rp = resolve(p, defs);
      if (req.includes(k) || rp.default !== undefined) { const v = defaultsFor(p, defs, k, ctx); if (v !== undefined) { o[k] = v; } }
    });
    return o;
  }
  return undefined;
}

export const LABELS: Record<string, string> = {
  anchor: 'Ancora', fullWidth: 'Larghezza piena', background: 'Sfondo', color: 'Colore', media: 'Immagine', overlayOpacity: 'Opacita\' velatura', minHeight: 'Altezza minima', verticalAlign: 'Allineamento verticale',
  maxWidth: 'Larghezza massima', gap: 'Spaziatura', align: 'Allineamento', justify: 'Distribuzione', wrap: 'A capo', span: 'Larghezza colonna (su 12)', columns: 'Colonne', height: 'Altezza', desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile',
  style: 'Stile', thickness: 'Spessore', widthPercent: 'Larghezza %', text: 'Testo', level: 'Livello', content: 'Contenuto', aspectRatio: 'Proporzioni', objectFit: 'Adattamento', link: 'Collegamento', caption: 'Didascalia', items: 'Elementi',
  layout: 'Layout', lightbox: 'Ingrandimento al click', source: 'Sorgente', autoplay: 'Avvio automatico', muted: 'Muto', controls: 'Controlli', name: 'Nome', size: 'Dimensione', label: 'Etichetta', variant: 'Variante', icon: 'Icona', iconPosition: 'Posizione icona',
  title: 'Titolo', body: 'Testo', allowMultiple: 'Apertura multipla', firstOpen: 'Primo aperto', orientation: 'Orientamento', maxHeight: 'Altezza massima', showVerifiedBadge: 'Badge verificato', maxLength: 'Lunghezza massima', contactType: 'Tipo contatto',
  asButton: 'Come pulsante', showIcon: 'Mostra icona', fields: 'Campi', locationId: 'Sede', showIcons: 'Mostra icone', format: 'Formato', showDirectionsLink: 'Link indicazioni', highlightToday: 'Evidenzia oggi', showOpenNowBadge: 'Badge "aperto ora"',
  includeSpecialHours: 'Includi orari speciali', zoom: 'Zoom', showDirectionsButton: 'Pulsante indicazioni', limit: 'Numero massimo', selection: 'Selezione manuale', showPrices: 'Mostra prezzi', showImages: 'Mostra immagini', showAvailability: 'Mostra disponibilita\'',
  minRating: 'Voto minimo', sort: 'Ordinamento', showAverage: 'Mostra media', showReplies: 'Mostra risposte', networks: 'Social', shape: 'Forma', action: 'Azione', prefilledMessage: 'Messaggio precompilato', subtitle: 'Sottotitolo', primaryButton: 'Pulsante principale',
  secondaryButton: 'Pulsante secondario', showLogo: 'Mostra logo', logoSource: 'Logo', customLogo: 'Logo personalizzato', showBusinessName: 'Mostra nome', sticky: 'Fisso in alto', transparentOnTop: 'Trasparente in cima', mobileStyle: 'Menu mobile',
  showBusinessInfo: 'Info attivita\'', showSocial: 'Social', showLegal: 'Dati legali', copyrightText: 'Testo copyright', submitLabel: 'Testo pulsante', successMessage: 'Messaggio di conferma', recipient: 'Destinatario', privacyConsent: 'Consenso privacy',
  captcha: 'Captcha', query: 'Indirizzo o luogo', mapType: 'Tipo mappa', author: 'Autore', role: 'Ruolo', quote: 'Citazione', rating: 'Voto', question: 'Domanda', answer: 'Risposta', emitSchemaOrg: 'Dati strutturati FAQ', button: 'Pulsante', kind: 'Tipo',
  pageId: 'Pagina', url: 'URL', value: 'Valore', businessAction: 'Azione', newTab: 'Nuova scheda', mediaId: 'Immagine', alt: 'Testo alternativo', id: 'ID', type: 'Tipo', required: 'Obbligatorio', placeholder: 'Segnaposto', options: 'Opzioni', children: 'Sottovoci',
  margin: 'Margine', padding: 'Spaziatura interna', top: 'Sopra', right: 'Destra', bottom: 'Sotto', left: 'Sinistra', textAlign: 'Allineamento testo', backgroundColor: 'Colore sfondo', typography: 'Tipografia', font: 'Font', weight: 'Peso',
  lineHeight: 'Interlinea', letterSpacing: 'Spaziatura lettere', transform: 'Maiuscole', border: 'Bordo', width: 'Spessore', radius: 'Raggio', shadow: 'Ombra', provider: 'Piattaforma', videoId: 'ID video',
};
export function label(k: string | number): string { return typeof k === 'number' ? '#' + (k + 1) : (LABELS[k] || k); }

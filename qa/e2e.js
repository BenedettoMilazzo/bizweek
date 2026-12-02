// Verifica E2E dell'interfaccia (Puppeteer). La password demo arriva da variabile d'ambiente, mai stampata.
const puppeteer = require('/workspace/tools/node_modules/puppeteer');
const BASE = 'http://localhost:4200', SHOTS = '/workspace/bizdirectory/screens/';
const PW = process.env.DEMO_PW;
const results = []; let errors = [];
const ok = (name, cond, extra = '') => { results.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const crypto = require('crypto');
/** TOTP RFC 6238 (SHA1, 30s, 6 cifre) per provare la 2FA senza app esterne. */
function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) { bits += A.indexOf(c).toString(2).padStart(5, '0'); }
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', key).update(ctr).digest(); const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0');
}
const api = async (page, method, path, body) => page.evaluate(async (m, pth, b) => {
  const r = await fetch('http://localhost:8000/api/v1' + pth, { method: m, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('ins_token') }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
}, method, path, body);
const text = page => page.evaluate(() => document.body.innerText);
/** Sostituisce il valore di un campo (seleziona tutto il contenuto prima di digitare). */
async function setVal(page, sel, v) { await page.$eval(sel, e => { e.focus(); e.select(); }); await page.keyboard.press('Backspace'); await page.type(sel, v); }

async function login(page, email) {
  await page.goto(BASE + '/accedi', { waitUntil: 'networkidle0' });
  await page.type('#em', email); await page.type('#pw', PW);
  await Promise.all([page.click('form button'), page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {})]);
  await sleep(800);
}
async function visit(page, path, text, shot) {
  errors = [];
  await page.goto(BASE + path, { waitUntil: 'networkidle0' }); await sleep(700);
  const body = await page.evaluate(() => document.body.innerText);
  const has = text ? body.includes(text) : true;
  ok('pagina ' + path, has && !errors.length, (has ? '' : 'testo "' + text + '" assente ') + errors.slice(0, 2).join(' | '));
  if (shot) { await page.screenshot({ path: SHOTS + shot, fullPage: false }); }
  return body;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1440, height: 900 } });
  const page = await browser.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) { errors.push(m.text().slice(0, 160)); } });
  page.on('pageerror', e => errors.push('JS: ' + e.message.slice(0, 160)));

  // pubblico
  await visit(page, '/', 'Insegna');
  ok('cookie banner visibile al primo accesso', await page.$('.cookie') !== null);
  await page.evaluate(() => { const b = [...document.querySelectorAll('.cookie button')].find(x => x.textContent.includes('Rifiuta')); b && b.click(); }); await sleep(300);
  ok('cookie banner: scelta salvata', await page.$('.cookie') === null && await page.evaluate(() => !!localStorage.getItem('ins_cookie_consent')));
  ok('nessun tracker senza consenso', await page.evaluate(() => !document.querySelector('#ins-gtag,#ins-gtm,#ins-meta,#ins-tiktok,#ins-linkedin')));
  await page.screenshot({ path: SHOTS + '01-home.png' });
  await visit(page, '/cerca?q=trattoria', 'Trattoria');
  await visit(page, '/attivita/trattoria-del-duomo-demo-catania', 'Trattoria del Duomo', '02-scheda-attivita.png');
  await visit(page, '/categorie', 'Ristorazione');
  await visit(page, '/prezzi', 'Premium');

  // area aziendale
  await login(page, 'titolare@insegna.test');
  ok('login titolare', page.url().includes('/area'), page.url());
  await visit(page, '/area', 'Andamento', '03-dashboard.png');
  for (const [p, t] of [['/area/scheda', 'Nome attivita'], ['/area/contatti-orari', 'Orari settimanali'], ['/area/sedi', 'Sede principale'], ['/area/catalogo', 'Pasta alla Norma'], ['/area/media', 'Carica in'], ['/area/recensioni', 'Recensioni'], ['/area/statistiche', 'Azioni di contatto'], ['/area/team', 'Elena'], ['/area/abbonamento', 'Piano attuale'], ['/area/sito', 'Apri editor'], ['/area/sito/tema', 'Colori'], ['/area/sito/domini', 'Sottodominio'], ['/area/sito/versioni', 'v1'], ['/area/sito/messaggi', '']]) {
    await visit(page, p, t);
  }
  // salvataggio reale: SEO della scheda (valore ripristinato subito dopo)
  await page.goto(BASE + '/area/scheda', { waitUntil: 'networkidle0' });
  const tabs = await page.$$('.nav-tabs button'); await tabs[3].click(); await sleep(300);
  await page.$eval('input[name=st]', el => { el.value = ''; });
  await page.type('input[name=st]', 'TEST QA titolo SEO');
  errors = [];
  await page.click('form button.btn-primary'); await sleep(1200);
  const seoSaved = await page.evaluate(() => document.body.innerText.includes('SEO salvata'));
  ok('salvataggio SEO (API reale)', seoSaved, errors.join(' | '));
  await page.$eval('input[name=st]', el => { el.value = ''; el.dispatchEvent(new Event('input')); });
  await page.click('form button.btn-primary'); await sleep(1000);

  // builder
  errors = [];
  await page.goto(BASE + '/area/sito', { waitUntil: 'networkidle0' });
  await Promise.all([page.click('a.btn-primary[href*="/builder/"]'), page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {})]);
  await page.waitForSelector('iframe.frame', { timeout: 15000 }); await sleep(2500);
  const frame = await (await page.$('iframe.frame')).contentFrame();
  const frameText = frame ? await frame.evaluate(() => document.body.innerText) : '';
  ok('builder: anteprima renderizzata', frameText.includes('Anteprima bozza'), frameText.slice(0, 60));
  await page.screenshot({ path: SHOTS + '04-builder.png' });
  // click nell'anteprima -> selezione nel pannello
  if (frame) { await frame.evaluate(() => { const h = document.querySelector('[id^="n_"] h1, [id^="n_"] h2'); (h || document.querySelector('[id^="n_"]')).click(); }); await sleep(600); }
  const selected = await page.evaluate(() => !!document.querySelector('.node.sel'));
  ok('builder: selezione dal click in anteprima', selected);
  // aggiunta componente Titolo + modifica testo + autosalvataggio
  await page.evaluate(() => { const b = [...document.querySelectorAll('.btn-group button')].find(x => x.textContent.includes('Componenti')); b && b.click(); });
  await sleep(300);
  await page.evaluate(() => { const b = [...document.querySelectorAll('.pal button')].find(x => x.textContent.trim() === 'Titolo'); b.click(); });
  await sleep(400);
  const inp = await page.$('.right input.form-control');
  await inp.click({ clickCount: 3 }); await inp.type('TEST QA titolo builder');
  await page.waitForFunction(() => document.body.innerText.includes('Tutte le modifiche salvate'), { timeout: 15000 }).catch(() => {});
  await sleep(2500);
  const f2 = await (await page.$('iframe.frame')).contentFrame();
  const has = f2 ? await f2.evaluate(() => document.body.innerText.includes('TEST QA titolo builder')) : false;
  ok('builder: autosalvataggio + anteprima aggiornata', has, errors.slice(0, 2).join(' | '));
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluate(() => { const b = document.querySelector('button[title="Mobile"]'); b && b.click(); }); await sleep(800);
  await page.screenshot({ path: SHOTS + '05-builder-mobile.png' });
  // annulla l'inserimento (ctrl+z fuori dai campi) e verifica il salvataggio
  await page.evaluate(() => (document.activeElement && document.activeElement.blur && document.activeElement.blur()));
  await page.evaluate(() => { const b = document.querySelector('button[title^="Annulla"]'); for (let i = 0; i < 30 && !b.disabled; i++) { b.click(); } });
  await page.waitForFunction(() => document.body.innerText.includes('Tutte le modifiche salvate'), { timeout: 15000 }).catch(() => {});
  await sleep(2500);
  const f3 = await (await page.$('iframe.frame')).contentFrame();
  const gone = f3 ? await f3.evaluate(() => !document.body.innerText.includes('TEST QA titolo builder')) : false;
  ok('builder: annulla + salvataggio', gone);

  // sito pubblicato
  errors = [];
  await page.goto('http://localhost:8000/sites/trattoria-del-duomo-demo', { waitUntil: 'networkidle0' });
  await page.screenshot({ path: SHOTS + '06-sito-pubblicato.png' });
  ok('sito pubblicato', (await page.evaluate(() => document.body.innerText)).includes('Trattoria'));

  // admin
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await login(page, 'admin@insegna.test');
  await visit(page, '/admin', 'Dashboard piattaforma', '07-admin.png');
  for (const [p, t] of [['/admin/attivita', 'Trattoria'], ['/admin/moderazione', 'Moderazione'], ['/admin/siti', 'trattoria'], ['/admin/categorie', 'Ristorazione'], ['/admin/archivi/tags', 'Tag'], ['/admin/archivi/cms-pages', 'Pagine CMS'], ['/admin/piani', 'PREMIUM'], ['/admin/abbonamenti', 'Abbonamenti'], ['/admin/utenti', 'titolare@insegna.test'], ['/admin/impostazioni', 'non ha i permessi'], ['/admin/audit', 'website.published']]) {
    await visit(page, p, t);
  }

  // ===== impostazioni del pannello di controllo (super amministratore) =====
  await page.evaluate(() => localStorage.removeItem('ins_token'));
  await login(page, 'superadmin@insegna.test');
  const groups = ['general', 'company', 'branding', 'social', 'seo', 'tracking', 'google', 'mail', 'notifications', 'telegram', 'whatsapp', 'newsletter', 'ai', 'payments', 'moderation', 'directory', 'sites', 'uploads', 'security', 'gdpr'];
  errors = [];
  await page.goto(BASE + '/admin/impostazioni', { waitUntil: 'networkidle0' }); await sleep(600);
  const shotsMap = { general: '08-impostazioni-generale.png', branding: '09-impostazioni-branding.png', payments: '10-impostazioni-pagamenti.png', gdpr: '11-impostazioni-privacy.png', tracking: '12-impostazioni-tracking.png', whatsapp: '13-impostazioni-whatsapp.png', security: '14-impostazioni-sicurezza.png' };
  for (const g of groups) {
    await page.click(`[data-tab="${g}"]`); await sleep(250);
    const n = await page.$$eval(`section[data-group="${g}"] [data-key]`, els => els.length).catch(() => 0);
    ok('impostazioni: scheda ' + g, n > 0, n + ' campi ' + errors.slice(0, 1).join(''));
    if (shotsMap[g]) { await page.screenshot({ path: SHOTS + shotsMap[g] }); }
  }
  // salvataggio reale + persistenza + effetto sul portale, poi ripristino del valore originale
  await page.click('[data-tab="general"]'); await sleep(250);
  const tagSel = '[data-key="site.tagline"] input';
  const origTag = (await api(page, 'GET', '/public/settings')).json.data['site.tagline'];
  await setVal(page, tagSel, 'TEST QA tagline piattaforma');
  await page.click('section[data-group="general"] [data-action="save"]'); await sleep(1200);
  await page.reload({ waitUntil: 'networkidle0' }); await sleep(500);
  await page.click('[data-tab="general"]'); await sleep(250);
  ok('impostazioni: salvataggio persistente', (await page.$eval(tagSel, e => e.value)) === 'TEST QA tagline piattaforma');
  const pub = await api(page, 'GET', '/public/settings');
  ok('impostazioni: valore pubblico aggiornato', pub.json?.data?.['site.tagline'] === 'TEST QA tagline piattaforma');
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' }); await sleep(400);
  ok('portale: tagline dal pannello nel footer', (await text(page)).includes('TEST QA tagline piattaforma'));
  await page.goto(BASE + '/admin/impostazioni?sezione=general', { waitUntil: 'networkidle0' }); await sleep(500);
  await setVal(page, tagSel, origTag);
  await page.click('section[data-group="general"] [data-action="save"]'); await sleep(1200);
  const pub2 = await api(page, 'GET', '/public/settings');
  ok('impostazioni: valore originale ripristinato', pub2.json?.data?.['site.tagline'] === origTag);
  if (pub2.json?.data?.['site.tagline'] !== origTag) { await api(page, 'PUT', '/admin/settings', { values: { 'site.tagline': origTag } }); } // rete di sicurezza
  // validazione lato server mostrata sul campo
  await page.click('[data-tab="directory"]'); await sleep(250);
  const ppSel = '[data-key="search.per_page"] input';
  await setVal(page, ppSel, '999');
  await page.click('section[data-group="directory"] [data-action="save"]'); await sleep(900);
  ok('impostazioni: errore di validazione sul campo', await page.$('[data-key="search.per_page"] .invalid-feedback') !== null);
  await page.evaluate(() => { const b = [...document.querySelectorAll('section[data-group="directory"] button')].find(x => x.textContent.includes('Annulla modifiche')); b.click(); }); await sleep(200);
  ok('impostazioni: valore non salvato', (await api(page, 'GET', '/public/settings')).json?.data?.['search.per_page'] === 20);
  // segreti: mai restituiti in chiaro
  const adm = await api(page, 'GET', '/admin/settings');
  const secrets = adm.json.data.groups.flatMap(g => g.fields).filter(f => f.type === 'secret');
  ok('impostazioni: segreti non esposti', secrets.length >= 8 && secrets.every(f => f.value === null), secrets.length + ' segreti');
  // ambiente in sola lettura
  await page.click('[data-tab="ambiente"]'); await sleep(250);
  ok('impostazioni: ambiente server in sola lettura', (await text(page)).includes('Dominio base siti'));

  // ruoli e permessi: crea ruolo TEST QA, assegna permesso, salva, elimina
  await page.click('[data-tab="ruoli"]'); await sleep(600);
  ok('ruoli: matrice permessi', (await text(page)).includes('admin.settings.manage'));
  await page.type('#nr-l', 'TEST QA ruolo'); await page.click('section[data-group="ruoli"] form button'); await sleep(1200);
  let roles = (await api(page, 'GET', '/admin/roles')).json.data; let qa = roles.find(r => r.label === 'TEST QA ruolo');
  ok('ruoli: creazione', !!qa);
  if (qa) {
    await page.click(`input[aria-label="TEST QA ruolo - admin.audit.view"]`); await sleep(150);
    await page.evaluate(() => { const th = [...document.querySelectorAll('thead th')]; const i = th.findIndex(x => x.textContent.includes('TEST QA ruolo')); const td = document.querySelectorAll('tfoot td')[i]; td.querySelector('button.btn-primary').click(); }); await sleep(900);
    roles = (await api(page, 'GET', '/admin/roles')).json.data; qa = roles.find(r => r.label === 'TEST QA ruolo');
    ok('ruoli: salvataggio permessi', qa.permissions.includes('admin.audit.view'));
    await page.screenshot({ path: SHOTS + '15-impostazioni-ruoli.png' });
    page.once('dialog', d => d.accept());
    await page.evaluate(() => { const th = [...document.querySelectorAll('thead th')]; const i = th.findIndex(x => x.textContent.includes('TEST QA ruolo')); const td = document.querySelectorAll('tfoot td')[i]; [...td.querySelectorAll('button')].find(b => b.textContent.includes('Elimina')).click(); }); await sleep(900);
    ok('ruoli: eliminazione', !(await api(page, 'GET', '/admin/roles')).json.data.some(r => r.label === 'TEST QA ruolo'));
  }

  // categorie: selettore della categoria padre al posto dell'ID
  await page.goto(BASE + '/admin/categorie', { waitUntil: 'networkidle0' }); await sleep(500);
  await page.evaluate(() => { const tr = [...document.querySelectorAll('tbody tr')].find(r => r.children[3] && r.children[3].textContent.trim() === '1'); tr.querySelector('button').click(); }); await sleep(900);
  const parent = await page.evaluate(() => { const s = document.querySelector('select[data-field="parent_id"]'); if (!s) { return null; } const name = document.querySelector('.modal-body input').value; return { sel: s.options[s.selectedIndex].text.trim(), n: s.options.length, self: [...s.options].some(o => o.text.replace(/[\u2003\u2514 ]/g, '') === name.replace(/ /g, '')) }; });
  ok('categorie: selettore padre con albero', !!parent && parent.n > 5 && !parent.self && parent.sel !== '', JSON.stringify(parent));
  await page.screenshot({ path: SHOTS + '16-categorie-selettore-padre.png' });
  await page.click('.modal .btn-close'); await sleep(200);
  await page.goto(BASE + '/admin/archivi/banners', { waitUntil: 'networkidle0' }); await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Nuovo')).click()); await sleep(900);
  const bsel = await page.evaluate(() => ({ c: document.querySelector('select[data-field="category_id"]')?.options.length, p: document.querySelector('select[data-field="province_id"]')?.options.length }));
  ok('banner: selettori categoria e provincia', bsel.c > 5 && bsel.p > 100, JSON.stringify(bsel));
  await page.click('.modal .btn-close'); await sleep(200);
  await page.goto(BASE + '/admin/archivi/featured-placements', { waitUntil: 'networkidle0' }); await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Nuovo')).click()); await sleep(500);
  await page.type('input[data-field="business_id"]', 'Tratt'); await sleep(1000);
  ok('vetrine: ricerca attivita\' per nome', (await page.$$('.modal .list-group-item')).length > 0);
  await page.click('.modal .btn-close'); await sleep(200);
  await page.goto(BASE + '/admin/utenti', { waitUntil: 'networkidle0' }); await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Nuovo utente')).click()); await sleep(400);
  ok('utenti: modulo nuovo utente con ruoli', (await text(page)).includes('Ruoli di backoffice'));
  await page.click('.modal .btn-close'); await sleep(200);

  // 2FA: configurazione, login con codice, disattivazione (stato finale invariato)
  await page.goto(BASE + '/area/sicurezza', { waitUntil: 'networkidle0' }); await sleep(500);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Configura')).click()); await sleep(900);
  const secret = await page.$eval('code', e => e.textContent.trim()).catch(() => '');
  ok('2FA: QR e chiave', !!secret && await page.$('.qr svg') !== null);
  await page.screenshot({ path: SHOTS + '17-sicurezza-2fa.png' });
  await page.type('#tc', totp(secret)); await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Conferma e attiva')).click());
  await page.waitForSelector('.codes div', { timeout: 15000 }).catch(() => {});
  const codes = await page.$$eval('.codes div', els => els.length).catch(() => 0);
  ok('2FA: attivazione e codici di recupero', codes === 8);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('Li ho salvati')).click()); await sleep(200);
  await page.evaluate(() => localStorage.removeItem('ins_token'));
  await page.goto(BASE + '/accedi', { waitUntil: 'networkidle0' });
  await page.type('#em', 'superadmin@insegna.test'); await page.type('#pw', PW); await page.click('form button'); await page.waitForSelector('#otp', { timeout: 10000 }).catch(() => {});
  ok('2FA: login chiede il codice', await page.$('#otp') !== null);
  await page.screenshot({ path: SHOTS + '18-login-2fa.png' });
  await sleep(30500 - (Date.now() % 30000)); // nuovo intervallo TOTP: codice diverso da quello usato per l'attivazione
  await page.type('#otp', totp(secret));
  await Promise.all([page.click('form button.btn-primary'), page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {})]); await sleep(800);
  ok('2FA: accesso con codice', page.url().includes('/admin') || page.url().includes('/area'), page.url());
  await page.goto(BASE + '/area/sicurezza', { waitUntil: 'networkidle0' }); await sleep(500);
  await page.type('#dp', PW); await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Disattiva').click());
  await page.waitForFunction(() => document.body.innerText.includes('Configura'), { timeout: 15000 }).catch(() => {});
  ok('2FA: disattivazione', (await api(page, 'GET', '/account/two-factor')).json?.data?.enabled === false);

  await browser.close();
  console.log(results.join('\n'));
  console.log('\nTOTALE: ' + results.filter(r => r.startsWith('PASS')).length + ' PASS / ' + results.filter(r => r.startsWith('FAIL')).length + ' FAIL');
})().catch(e => { console.log(results.join('\n')); console.error('ERRORE', e); process.exit(1); });

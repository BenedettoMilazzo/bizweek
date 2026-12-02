# Insegna - stato avanzamento (aggiornato 30/11/2026 22:17, Europe/Rome)

## Backend Laravel 10 (backend/) - verificato con `php artisan test` (MySQL insegna_test)
- Fase 2 Fondamenta: auth Sanctum, ruoli/permessi, multi-tenant (X-Business-Id), envelope API, audit. FATTO
- Fase 3 Classificatore: categorie, ISTAT 7.896 comuni, ricerca fulltext/geo, landing. FATTO
- Fase 4 Pannello attivita': scheda, contatti, orari, sedi, catalogo, media, recensioni, statistiche, team. FATTO
- Fase 5 Website Builder: schema JSON v1, renderer unico (anteprima = live), 13 template, versioni,
  lock ottimistico, anteprima firmata con selezione click-to-select, sottodominio/dominio personalizzato (TXT), moduli, redirect. FATTO
- Fase 6 Monetizzazione: piani/prezzi da DB, Stripe dietro interfaccia (503 senza chiavi: nessun pagamento simulato),
  webhook firmati idempotenti, fatture numerate con PDF, past_due con tolleranza, manutenzione schedulata. FATTO
- Fase 7 Backoffice API. FATTO
- Fase 8 (backend): security headers, CORS, health, sitemap/robots, rate limit. FATTO
- Test: 62 passati / 469 asserzioni.

## Frontend Angular 16 + Universal (frontend/) - FATTO
- Portale pubblico SSR (home, ricerca, categorie, landing, scheda, prezzi, CMS, auth, 404 con status HTTP reale).
- Area attivita': dashboard Chart.js, scheda (generale/categorie/caratteristiche/social/SEO/fiscale), contatti e orari,
  sedi, catalogo con drag&drop, media, recensioni, statistiche + CSV, team, abbonamento, nuova attivita', inviti.
- Sito web: modelli, pagine, tema, domini+DNS, redirect, versioni, messaggi.
- Editor visuale (/builder/:sito/:pagina): palette, struttura con drag&drop, proprieta' generate dallo schema JSON,
  collegamenti dati, stili per dispositivo, visibilita', anteprima con lo stesso renderer, autosalvataggio con revisione
  (409 su conflitto), annulla/ripeti, cronologia e ripristino, pubblicazione.
- Backoffice: dashboard, attivita' (azioni singole e massive), moderazione, siti, archivi, piani, abbonamenti, utenti, impostazioni, audit.
- Build: `ng build` (production) OK, `ng run frontend:server` OK; build development + SSR verificata con E2E Puppeteer.
- E2E Puppeteer: 39 PASS / 0 FAIL (pagine pubbliche, area, salvataggio reale, builder, sito pubblicato, admin).
- Build di produzione finale (`npm run build:ssr`) rieseguita dopo le ultime modifiche: OK.

## Pacchetto VS Code - FATTO
- README.md in italiano (setup passo-passo, account DEMO), .vscode/ (extensions, settings, launch Xdebug/Angular/SSR, tasks), insegna.code-workspace.
- backend/.env.example (senza segreti), frontend/.env.example; docs/openapi.yaml; docs/database/ (schema + schema con dati DEMO);
  docs/deploy/ (Caddyfile on-demand TLS, supervisor, cron); docs/screens/; qa/e2e.js.
- Zip /workspace/bizdirectory/insegna-vscode.zip senza vendor/node_modules/dist/.env. Verificato: estrazione, composer install,
  migrate --seed su DB vuoto e import del dump su DB vuoto.

## Impostazioni complete del pannello di controllo - FATTO (richiesta del 30/11/2026)
- Backend: catalogo impostazioni (20 gruppi, 124 voci) in SettingsRegistry, validazione per tipo, segreti cifrati e mai restituiti,
  override runtime del .env (mail, Stripe, sanctum, emittente ricevute), GET /public/settings, upload loghi/favicon/immagine social,
  prove integrazioni (email, Telegram, WhatsApp, Mailchimp/GetResponse, OpenAI, Stripe), reCAPTCHA v3, manutenzione, registrazioni
  chiuse, verifica email obbligatoria, policy password, 2FA TOTP con codici di recupero (obbligatoria per admin se attivata),
  ruoli personalizzati e permessi granulari applicati a tutte le rotte /admin, notifiche staff (email/Telegram/WhatsApp),
  moderazione automatica, SEO globale (robots/sitemap), badge siti, domini personalizzati on/off, GDPR (anonimizzazione, conservazione log).
- Admin categorie: salvataggio transazionale, la categoria padre non puo' essere se stessa o una discendente (422 sul campo).
- Messaggi di validazione in italiano (lang/it).
- Frontend: pagina Impostazioni a schede generata dal catalogo (tipi testo, colore, immagine, elenco, selezione, multiselezione,
  pagina CMS, segreto con "rimuovi"), pulsanti Prova, Ambiente server in sola lettura, matrice Ruoli e permessi (crea/salva/elimina);
  selettori al posto degli ID (categoria padre ad albero, categoria, provincia, piano, attivita' con ricerca); utenti: nuovo utente
  con invito, ruoli, eliminazione; menu admin filtrato per permesso; Area > Sicurezza (dati, password, 2FA con QR); login in due passaggi;
  portale: branding da impostazioni (colori, loghi, favicon), piede con dati aziendali/social/pagine legali, banner cookie con
  tracciamenti solo dopo consenso, widget WhatsApp, pagina di manutenzione, Google Maps o OSM, reCAPTCHA su login/registrazione/
  recensioni/segnalazioni, "Genera con AI" nella scheda attivita'.
- Test: backend 74 passati / 637 asserzioni; E2E Puppeteer 83 PASS / 0 FAIL (tutte le 20 schede, salvataggio reale con ripristino,
  validazione, segreti, ruoli TEST QA creati ed eliminati, selettori, 2FA attivata-usata-disattivata).
- Limiti: integrazioni provate solo con risposte simulate (nessuna chiave reale, nessun messaggio a destinatari reali);
  non presenti impersonificazione utenti, creazione attivita' per conto terzi, creazione nuovi piani/funzionalita'.

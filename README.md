# BizWeek – Directory di attività + Website Builder (SaaS multi-tenant)

Marchio pubblico: **BizWeek**. Nel codice e nei dump storici può comparire ancora il nome legacy **Insegna** (migrazioni, domini, account demo).

Porte HTTP uniche in sviluppo: frontend `4200`, API Laravel `8000`. MySQL su `3306` (database `bizweek`, schema allineato a `insegna`).

Monorepo con:

| Cartella | Contenuto |
|---|---|
| `backend/` | API Laravel 10 (PHP 8.2+), Sanctum, MySQL 8 – REST `/api/v1`, renderer dei siti pubblicati |
| `frontend/` | Angular 16 + Angular Universal (SSR), Bootstrap 5, SCSS, Chart.js, Lucide |
| `docs/openapi.yaml` | Specifica OpenAPI 3 di tutte le API `/api/v1` |
| `docs/database/` | Dump SQL: `insegna_schema.sql` (solo struttura) e `insegna_schema_demo.sql` (struttura + dati DEMO) |
| `docs/deploy/` | Esempi per la produzione: Caddyfile (TLS on-demand per i domini personalizzati), supervisor, cron |
| `docs/screens/` | Screenshot delle schermate principali |
| `docs/PROGRESS.md` | Stato di avanzamento per fase |
| `qa/e2e.js` | Test end-to-end Puppeteer (opzionale) |
| `.vscode/`, `insegna.code-workspace` | Configurazione di Visual Studio Code (estensioni, debug Xdebug/Angular, task) |

## Funzionalità principali

- Directory pubblica con ricerca, filtri geografici e schede attività responsive con rendering SSR.
- Gestione completa dell'attività: anagrafica, categorie, caratteristiche, contatti, sedi, orari, recensioni, statistiche, team e abbonamento.
- Catalogo prodotti/servizi con media, impostazioni SEO dedicate e anteprima dei social card Open Graph e Twitter.
- Moduli messaggi associati alle attività, con stato, moderazione e notifica.
- Website Builder multi-tenant con template, pagine, temi, versioni, domini personalizzati, redirect e pubblicazione.
- Backoffice con ruoli e permessi granulari, moderazione, utenti, piani, pagamenti e audit.
- Impostazioni centralizzate per branding, SEO, tracking, email, integrazioni, privacy, cookie e sicurezza.
- Carosello partner configurabile da pannello admin, con logo, nome e link opzionale.

## Requisiti

- PHP **8.2+** con estensioni `pdo_mysql`, `mbstring`, `intl`, `gd`, `zip`, `bcmath`, `curl`, `fileinfo` (+ Xdebug per il debug)
- Composer 2
- MySQL **8**
- Node.js **18** (LTS) e npm – Angular 16 non supporta Node 20+ ufficialmente
- Visual Studio Code

## 1. Aprire il progetto in VS Code

1. Estrarre lo zip, ad esempio in `C:\progetti\insegna` o `~/progetti/insegna`.
2. In VS Code: **File → Apri area di lavoro da file…** e scegliere `insegna.code-workspace`.
3. Accettare l'installazione delle **estensioni consigliate** (Intelephense, PHP Debug, Angular Language Service, Prettier, OpenAPI, SQLTools…).

Tutti i comandi qui sotto sono disponibili anche come task: **Terminale → Esegui attività…**.

## 2. Database

```sql
CREATE DATABASE bizweek CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

In locale il database si chiama **`bizweek`**. Lo schema e i dati DEMO possono essere allineati al database storico `insegna` (phpMyAdmin) clonandolo, oppure creati così (scegliere **una** procedura):

- **A – migrazioni + seed (consigliata su DB vuoto):** al passo 3 eseguire `php artisan migrate --seed`.
- **B – import del dump:** `mysql -u root -p bizweek < docs/database/insegna_schema_demo.sql`.
- **C – clone da `insegna`:** `mysqldump -u root insegna | mysql -u root bizweek` (non mischiare con A/B sullo stesso schema).

## 3. Backend (Laravel)

```bash
cd backend
composer install
cp .env.example .env          # su Windows: copy .env.example .env
php artisan key:generate
# in .env: DB_DATABASE=bizweek, DB_USERNAME, DB_PASSWORD (e DB_PORT se diverso da 3306)
php artisan migrate --seed    # solo con l'alternativa A
php artisan storage:link
php artisan serve --host=127.0.0.1 --port=8000
```

API: <http://127.0.0.1:8000/api/v1> – health: <http://127.0.0.1:8000/api/v1/health>.

In sviluppo le email (verifica, reset password, inviti) vengono scritte in `storage/logs/laravel.log` (`MAIL_MAILER=log`).

Scheduler (rinnovi/scadenze abbonamenti ogni 15 minuti): `php artisan schedule:work` in sviluppo, cron in produzione (`docs/deploy/crontab.txt`).

Test automatici (usano un database separato, vedere `phpunit.xml`, default `insegna_test`):

```bash
mysql -u root -p -e "CREATE DATABASE insegna_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
php artisan test
```

## 4. Frontend (Angular 16 + SSR)

```bash
cd frontend
npm ci
npm start
# equivalente: npx ng serve --host 127.0.0.1 --port 4200 --proxy-config proxy.conf.json
```

Portale: <http://127.0.0.1:4200/>. Il proxy (`proxy.conf.json`) inoltra `/api` e `/storage` a `http://127.0.0.1:8000`. Verifica: <http://127.0.0.1:4200/api/v1/health>.

Gli URL sono in `src/environments/environment.ts` (browser: `/api/v1` relativo) e `environment.prod.ts`, vedere `frontend/.env.example`.

Server-side rendering:

```bash
npm run build:ssr:dev && npm run serve:ssr:dev   # SSR con API locali su http://localhost:4200
npm run build:ssr                                # build di produzione (environment.prod.ts)
PORT=4000 node dist/frontend/server/main.js      # server SSR di produzione
```

## 5. Account DEMO

Tutti gli account DEMO hanno la stessa password: **`Demo!Insegna2026`**

| Email | Ruolo |
|---|---|
| `superadmin@insegna.test` | Super amministratore (piani, impostazioni, ruoli e permessi) |
| `admin@insegna.test` | Amministratore / moderatore (senza impostazioni, ruoli e piani) |
| `titolare@insegna.test` | Titolare delle 8 attività DEMO (area aziendale + Website Builder) |
| `editor@insegna.test` | Editor invitato su un'attività |
| `cliente@insegna.test`, `cliente2@insegna.test`, `cliente3@insegna.test` | Utenti/clienti (recensioni, preferiti) |

I dati DEMO sono marcati "(DEMO)" e vengono creati solo fuori produzione (`SEED_DEMO=true`). Siti pubblicati DEMO in locale: <http://localhost:8000/sites/trattoria-del-duomo-demo> e <http://localhost:8000/sites/bb-ai-benedettini-demo>.

**Cambiare o disattivare questi account prima di qualsiasi messa online.**

## 6. Debug in VS Code

- **Backend: Xdebug (ascolto)** – porta 9003. In `php.ini`: `xdebug.mode=debug` e `xdebug.start_with_request=yes` (oppure trigger).
- **Backend: PHPUnit con Xdebug** – esegue `php artisan test` sotto debugger.
- **Frontend: Chrome su ng serve (4200)** – avvia `ng serve` e apre Chrome con i breakpoint TypeScript.
- **Frontend: server SSR (Node)** – compila in modalità dev e lancia il server SSR sotto debugger.
- **Full stack** – Xdebug + Chrome insieme.

## 7. Pagamenti (Stripe)

Le chiavi si possono impostare anche da **Admin → Impostazioni → Pagamenti** (cifrate nel database, hanno precedenza sul `.env`; interruttore "Pagamenti attivi", aliquota IVA, prefisso ricevute, giorni di tolleranza). I pagamenti sono **disattivati** finché la chiave segreta è vuota o l'interruttore è spento: la pagina Abbonamento mostra un avviso e i pulsanti di checkout sono disabilitati. Per attivarli impostare `STRIPE_KEY`, `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET` (chiavi di **test** in sviluppo), collegare i price ID ai piani dal pannello Admin → Piani e configurare il webhook Stripe su `POST /api/v1/webhooks/payments/stripe`. L'integrazione non è stata provata con le API reali di Stripe.

## 8. Impostazioni della piattaforma (pannello admin)

**Admin → Impostazioni** (permesso `admin.settings.manage`, di default solo il super amministratore) raccoglie in 20 schede tutta la configurazione, salvata nel database con validazione per tipo, registrata nell'audit e applicata subito (senza riavvii):

| Scheda | Contenuto |
|---|---|
| Generale | nome, slogan, contatti di supporto, registrazioni aperte/chiuse, verifica email obbligatoria, modalità manutenzione e messaggio |
| Dati aziendali | ragione sociale, P.IVA, CF, sede, PEC, SDI, REA, capitale sociale (piede del portale e ricevute PDF) |
| Branding | logo, logo chiaro, logo backoffice, favicon, immagine social, colori principale/accento/scuro, testo nel piede |
| Social | Facebook, Instagram, LinkedIn, X, YouTube, TikTok |
| SEO | suffisso titoli, titolo home, descrizione predefinita, indicizzazione globale, sitemap, verifica Google/Bing |
| Tracking e pubblicità | GA4, Tag Manager, Google Ads (+ conversione registrazione), Meta Pixel, TikTok, LinkedIn: caricati solo dopo il consenso cookie |
| Google API | mappe OpenStreetMap o Google Maps (chiave), reCAPTCHA v3 (chiavi e punteggio minimo) |
| Email | SMTP (host, porta, utente, password, cifratura, mittente) + "Invia email di prova" |
| Notifiche staff | destinatari e canali (email, Telegram, WhatsApp) per attività da approvare, recensioni, segnalazioni, abbonamenti, pagamenti falliti |
| Telegram / WhatsApp | bot e chat; widget WhatsApp sul portale e WhatsApp Business API (Cloud API) |
| Newsletter | Mailchimp o GetResponse: iscrizione automatica di chi dà il consenso marketing |
| Intelligenza artificiale | OpenAI (chiave, modello, token): pulsanti "Genera con AI" nella scheda attività |
| Pagamenti | Stripe (modalità, chiavi, webhook secret, tax rate), IVA, tolleranza, prefisso ricevute |
| Moderazione | pubblicazione automatica attività, approvazione automatica recensioni, lunghezza minima, parole vietate, soglia segnalazioni |
| Directory, Siti web, Upload | categorie per attività, risultati per pagina, raggio; domini personalizzati, CNAME, badge "Creato con"; partner con nome, logo e link; dimensione e formati dei file |
| Sicurezza | 2FA obbligatoria per gli admin, lunghezza minima password, tentativi di login, durata token |
| Privacy e cookie | banner cookie e testo, pagine privacy/cookie/termini (pagine CMS), DPO, conservazione log ricerche, anonimizzazione account eliminati |

Inoltre: **Ruoli e permessi** (matrice ruoli × permessi, ruoli personalizzati di backoffice; i permessi filtrano menu e API) e **Ambiente server** (domini e infrastruttura del `.env`, sola lettura).

I campi segreti (password SMTP, token, chiavi API) sono cifrati con `APP_KEY` e non vengono mai restituiti dalle API: si possono solo sostituire o rimuovere. I pulsanti **Prova** usano i valori salvati. Le chiavi del `.env` restano il valore di partenza finché non si compila la relativa impostazione.

**Verifica in due passaggi (2FA)**: ogni utente la attiva da **Area → Sicurezza** (QR per app di autenticazione + 8 codici di recupero). Se in Sicurezza si attiva "2FA obbligatoria per admin", il backoffice risponde `403 TWO_FACTOR_REQUIRED` finché l'amministratore non l'ha configurata.

## 9. Produzione (sintesi)

- Backend dietro PHP-FPM, `APP_ENV=production`, `APP_DEBUG=false`, `SEED_DEMO=false`, `php artisan config:cache route:cache`.
- Frontend: `npm run build:ssr`, server SSR con supervisor (`docs/deploy/supervisor-insegna.conf`).
- Siti generati: DNS wildcard `*.insegna.site` verso il server; i domini personalizzati puntano con CNAME a `sites.insegna.site` e ottengono il certificato on-demand tramite Caddy (`docs/deploy/Caddyfile`, endpoint `GET /api/v1/public/domains/ask?domain=`).

## 10. Limiti noti

- Laravel 10 è fuori supporto di sicurezza: pianificare l'aggiornamento a Laravel 11/12.
- Nessuna fatturazione elettronica SDI: le ricevute PDF non sostituiscono la fattura elettronica.
- Stripe non provato con chiavi reali; nessun pagamento reale eseguito.
- Antispam dei moduli: honeypot + rate limit; reCAPTCHA v3 attivabile dalle impostazioni. Nessun Redis: cache/code su file/database.
- Integrazioni (SMTP, Telegram, WhatsApp, Mailchimp, GetResponse, OpenAI, Stripe, reCAPTCHA, Google Maps) verificate solo con risposte simulate nei test automatici: nessuna chiave reale disponibile e nessun messaggio inviato a destinatari reali. WhatsApp Business API: i messaggi liberi arrivano solo entro 24 ore dall'ultimo messaggio del destinatario, altrimenti servono template approvati da Meta.
- Non presenti: impersonificazione utenti da admin, creazione di attività per conto di un utente, creazione di nuovi piani/funzionalità dal pannello (si modificano quelli esistenti).
- Builder: il drag & drop nell'albero funziona all'interno dello stesso livello (frecce su/giù per il resto); il testo ricco usa una sintassi tipo markdown.

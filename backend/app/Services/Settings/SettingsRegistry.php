<?php

namespace App\Services\Settings;

/**
 * Catalogo di TUTTE le impostazioni di piattaforma modificabili dal backoffice (Super Admin).
 * Ogni voce: tipo, etichetta, regole di validazione, valore predefinito, visibilita' pubblica (esposta al portale)
 * e segretezza (cifrata con APP_KEY, mai restituita in chiaro). Il pannello Angular e' generato da questo catalogo.
 *
 * Tipi: string, text, email, url, bool, int, number, select, multiselect, color, image, list (una voce per riga), secret.
 */
final class SettingsRegistry
{
    public static function groups(): array
    {
        return [
            'general' => ['label' => 'Generale', 'icon' => 'settings', 'fields' => [
                'site.name' => ['type' => 'string', 'label' => 'Nome della piattaforma', 'rules' => 'required|string|max:80', 'default' => 'BizWeek', 'public' => true],
                'site.tagline' => ['type' => 'string', 'label' => 'Slogan', 'rules' => 'nullable|string|max:160', 'default' => 'L\'elenco multimediale delle attivita\' locali italiane, con sito web integrato.', 'public' => true],
                'site.support_email' => ['type' => 'email', 'label' => 'Email di supporto', 'rules' => 'nullable|email|max:191', 'default' => 'bizweek.italia@gmail.com', 'public' => true],
                'site.support_phone' => ['type' => 'string', 'label' => 'Telefono di supporto', 'rules' => 'nullable|string|max:30', 'default' => null, 'public' => true],
                'site.registration_open' => ['type' => 'bool', 'label' => 'Registrazioni aperte', 'rules' => 'boolean', 'default' => true, 'public' => true, 'help' => 'Se disattivo, POST /auth/register risponde 403 e il portale nasconde l\'iscrizione.'],
                'auth.email_verification_required' => ['type' => 'bool', 'label' => 'Email verificata obbligatoria per creare un\'attivita\'', 'rules' => 'boolean', 'default' => false, 'public' => true],
                'site.maintenance_mode' => ['type' => 'bool', 'label' => 'Modalita\' manutenzione', 'rules' => 'boolean', 'default' => false, 'public' => true, 'help' => 'Il portale mostra il messaggio di manutenzione; le API di scrittura rispondono 503 tranne login e backoffice.'],
                'site.maintenance_message' => ['type' => 'text', 'label' => 'Messaggio di manutenzione', 'rules' => 'nullable|string|max:500', 'default' => 'Stiamo aggiornando la piattaforma. Torniamo online a breve.', 'public' => true],
                'topbar.enabled' => ['type' => 'bool', 'label' => 'Topbar attiva sul portale', 'rules' => 'boolean', 'default' => true, 'public' => true, 'help' => 'Barra sottile sopra la navigazione con contatti e messaggio.'],
                'topbar.text' => ['type' => 'string', 'label' => 'Testo topbar', 'rules' => 'nullable|string|max:160', 'default' => '', 'public' => true, 'help' => 'Lascia vuoto per non mostrare testo. Telefono ed email si gestiscono da Mostra contatti + Navbar/Impostazioni sito.'],
                'topbar.cta_label' => ['type' => 'string', 'label' => 'Etichetta CTA topbar', 'rules' => 'nullable|string|max:40', 'default' => '', 'public' => true, 'help' => 'Lascia vuoto per nascondere il pulsante CTA nella topbar.'],
                'topbar.cta_url' => ['type' => 'string', 'label' => 'URL CTA topbar', 'rules' => 'nullable|string|max:255', 'default' => '', 'public' => true],
                'topbar.show_contacts' => ['type' => 'bool', 'label' => 'Mostra telefono ed email in topbar', 'rules' => 'boolean', 'default' => true, 'public' => true],
                'topbar.show_social' => ['type' => 'bool', 'label' => 'Mostra social in topbar', 'rules' => 'boolean', 'default' => true, 'public' => true],
                'navbar.show_add_business' => ['type' => 'bool', 'label' => 'Mostra pulsante Aggiungi attivita\' in navbar', 'rules' => 'boolean', 'default' => true, 'public' => true],
                'navbar.add_business_label' => ['type' => 'string', 'label' => 'Etichetta pulsante Aggiungi attivita\'', 'rules' => 'nullable|string|max:40', 'default' => 'Aggiungi attivita\'', 'public' => true],
                'navbar.show_login' => ['type' => 'bool', 'label' => 'Mostra pulsante Accedi in navbar', 'rules' => 'boolean', 'default' => true, 'public' => true],
                'navbar.login_label' => ['type' => 'string', 'label' => 'Etichetta pulsante Accedi', 'rules' => 'nullable|string|max:40', 'default' => 'Accedi', 'public' => true],
                'navbar.links' => [
                    'type' => 'json',
                    'label' => 'Voci menu navbar',
                    'rules' => 'nullable|array|max:12',
                    'public' => true,
                    'default' => [
                        ['label' => "Attivita'", 'url' => '/attivita', 'visible' => true],
                        ['label' => 'Categorie', 'url' => '/categorie', 'visible' => true],
                        ['label' => 'Prezzi', 'url' => '/prezzi', 'visible' => true],
                    ],
                ],
            ]],
            'company' => ['label' => 'Dati aziendali', 'icon' => 'building-2', 'help' => 'Dati del gestore della piattaforma: compaiono nel piede del portale e sulle ricevute PDF.', 'fields' => [
                'company.legal_name' => ['type' => 'string', 'label' => 'Ragione sociale', 'rules' => 'nullable|string|max:191', 'default' => null, 'public' => true],
                'company.vat_number' => ['type' => 'string', 'label' => 'Partita IVA', 'rules' => ['nullable', 'regex:/^(IT)?\d{11}$/'], 'default' => null, 'public' => true],
                'company.tax_code' => ['type' => 'string', 'label' => 'Codice fiscale', 'rules' => ['nullable', 'regex:/^([A-Z0-9]{16}|\d{11})$/i'], 'default' => null, 'public' => false],
                'company.address' => ['type' => 'string', 'label' => 'Indirizzo sede legale', 'rules' => 'nullable|string|max:191', 'default' => null, 'public' => true],
                'company.postal_code' => ['type' => 'string', 'label' => 'CAP', 'rules' => ['nullable', 'regex:/^\d{5}$/'], 'default' => null, 'public' => true],
                'company.city' => ['type' => 'string', 'label' => 'Comune', 'rules' => 'nullable|string|max:100', 'default' => null, 'public' => true],
                'company.province' => ['type' => 'string', 'label' => 'Provincia (sigla)', 'rules' => ['nullable', 'regex:/^[A-Z]{2}$/i'], 'default' => null, 'public' => true],
                'company.pec' => ['type' => 'email', 'label' => 'PEC', 'rules' => 'nullable|email|max:191', 'default' => null, 'public' => true],
                'company.sdi_code' => ['type' => 'string', 'label' => 'Codice destinatario SDI', 'rules' => ['nullable', 'regex:/^[A-Z0-9]{7}$/i'], 'default' => null, 'public' => false],
                'company.rea' => ['type' => 'string', 'label' => 'Numero REA', 'rules' => 'nullable|string|max:30', 'default' => null, 'public' => true],
                'company.share_capital' => ['type' => 'string', 'label' => 'Capitale sociale', 'rules' => 'nullable|string|max:40', 'default' => null, 'public' => true],
            ]],
            'branding' => ['label' => 'Branding', 'icon' => 'palette', 'fields' => [
                'brand.logo' => ['type' => 'image', 'label' => 'Logo (barra di navigazione)', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true, 'help' => 'Se vuoto viene mostrato il logotipo testuale.'],
                'brand.logo_white' => ['type' => 'image', 'label' => 'Logo bianco (piede di pagina)', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true],
                'brand.logo_admin' => ['type' => 'image', 'label' => 'Logo barra laterale (aree riservate)', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true],
                'brand.favicon' => ['type' => 'image', 'label' => 'Favicon', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true],
                'brand.og_image' => ['type' => 'image', 'label' => 'Immagine di condivisione predefinita (Open Graph)', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true],
                'brand.color_primary' => ['type' => 'color', 'label' => 'Colore primario', 'rules' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'], 'default' => '#2D46E6', 'public' => true],
                'brand.color_accent' => ['type' => 'color', 'label' => 'Colore di accento', 'rules' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'], 'default' => '#FF6A3D', 'public' => true],
                'brand.color_dark' => ['type' => 'color', 'label' => 'Colore scuro (testi, piede)', 'rules' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'], 'default' => '#0E1A33', 'public' => true],
                'brand.footer_text' => ['type' => 'text', 'label' => 'Testo del piede di pagina', 'rules' => 'nullable|string|max:500', 'default' => null, 'public' => true],
                'footer.columns' => [
                    'type' => 'json',
                    'label' => 'Colonne footer',
                    'rules' => 'nullable|array|max:4',
                    'public' => true,
                    'help' => 'Fino a 4 colonne con titolo e voci. Gestite da Edit home → Footer.',
                    'default' => [
                        [
                            'title' => 'Esplora',
                            'items' => [
                                ['type' => 'link', 'label' => 'Cerca', 'url' => '/cerca', 'icon' => ''],
                                ['type' => 'link', 'label' => 'Categorie', 'url' => '/categorie', 'icon' => ''],
                            ],
                        ],
                        [
                            'title' => "Per le attivita'",
                            'items' => [
                                ['type' => 'link', 'label' => 'Iscriviti gratis', 'url' => '/registrati', 'icon' => ''],
                                ['type' => 'link', 'label' => 'Piani e prezzi', 'url' => '/prezzi', 'icon' => ''],
                                ['type' => 'link', 'label' => 'Area riservata', 'url' => '/area', 'icon' => ''],
                            ],
                        ],
                        [
                            'title' => 'Info',
                            'items' => [
                                ['type' => 'link', 'label' => 'Chi siamo', 'url' => '/chi-siamo', 'icon' => ''],
                            ],
                        ],
                        [
                            'title' => 'Social',
                            'items' => [],
                        ],
                    ],
                ],
            ]],
            'social' => ['label' => 'Social', 'icon' => 'share-2', 'help' => 'Profili della piattaforma: link nel piede e "sameAs" nei dati strutturati.', 'fields' => [
                'social.facebook' => ['type' => 'url', 'label' => 'Facebook', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
                'social.instagram' => ['type' => 'url', 'label' => 'Instagram', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
                'social.linkedin' => ['type' => 'url', 'label' => 'LinkedIn', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
                'social.x' => ['type' => 'url', 'label' => 'X (Twitter)', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
                'social.youtube' => ['type' => 'url', 'label' => 'YouTube', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
                'social.tiktok' => ['type' => 'url', 'label' => 'TikTok', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true],
            ]],
            'seo' => ['label' => 'SEO', 'icon' => 'search', 'fields' => [
                'seo.default_title_suffix' => ['type' => 'string', 'label' => 'Suffisso dei titoli', 'rules' => 'nullable|string|max:60', 'default' => ' | BizWeek', 'public' => true],
                'seo.home_title' => ['type' => 'string', 'label' => 'Titolo della home', 'rules' => 'nullable|string|max:120', 'default' => 'BizWeek - Scopri le migliori attivita\' vicino a te', 'public' => true],
                'seo.default_description' => ['type' => 'text', 'label' => 'Meta description predefinita', 'rules' => 'nullable|string|max:300', 'default' => 'Trova attivita\' locali in tutta Italia: orari, contatti, recensioni e siti web.', 'public' => true],
                'seo.indexing_enabled' => ['type' => 'bool', 'label' => 'Indicizzazione motori di ricerca', 'rules' => 'boolean', 'default' => true, 'public' => true, 'help' => 'Se disattivo: meta robots noindex su tutto il portale e robots.txt "Disallow: /".'],
                'seo.sitemap_enabled' => ['type' => 'bool', 'label' => 'Sitemap XML attiva', 'rules' => 'boolean', 'default' => true, 'public' => false],
                'seo.google_site_verification' => ['type' => 'string', 'label' => 'Google Search Console (codice di verifica)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{10,100}$/'], 'default' => null, 'public' => true],
                'seo.bing_site_verification' => ['type' => 'string', 'label' => 'Bing Webmaster (codice di verifica)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9]{10,64}$/'], 'default' => null, 'public' => true],
            ]],
            'tracking' => ['label' => 'Tracking e pubblicita\'', 'icon' => 'chart-bar', 'help' => 'Gli script vengono caricati solo nel browser e solo dopo il consenso cookie (statistiche o marketing).', 'fields' => [
                'tracking.ga4_id' => ['type' => 'string', 'label' => 'Google Analytics 4 (G-XXXX)', 'rules' => ['nullable', 'regex:/^G-[A-Z0-9]{4,15}$/'], 'default' => null, 'public' => true, 'consent' => 'analytics'],
                'tracking.gtm_id' => ['type' => 'string', 'label' => 'Google Tag Manager (GTM-XXXX)', 'rules' => ['nullable', 'regex:/^GTM-[A-Z0-9]{4,10}$/'], 'default' => null, 'public' => true, 'consent' => 'analytics'],
                'tracking.google_ads_id' => ['type' => 'string', 'label' => 'Google Ads (AW-XXXX)', 'rules' => ['nullable', 'regex:/^AW-\d{6,15}$/'], 'default' => null, 'public' => true, 'consent' => 'marketing'],
                'tracking.google_ads_signup_label' => ['type' => 'string', 'label' => 'Google Ads: etichetta conversione "registrazione"', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{4,40}$/'], 'default' => null, 'public' => true],
                'tracking.meta_pixel_id' => ['type' => 'string', 'label' => 'Meta (Facebook) Pixel ID', 'rules' => ['nullable', 'regex:/^\d{8,20}$/'], 'default' => null, 'public' => true, 'consent' => 'marketing'],
                'tracking.tiktok_pixel_id' => ['type' => 'string', 'label' => 'TikTok Pixel ID', 'rules' => ['nullable', 'regex:/^[A-Z0-9]{10,30}$/'], 'default' => null, 'public' => true, 'consent' => 'marketing'],
                'tracking.linkedin_partner_id' => ['type' => 'string', 'label' => 'LinkedIn Insight (Partner ID)', 'rules' => ['nullable', 'regex:/^\d{4,12}$/'], 'default' => null, 'public' => true, 'consent' => 'marketing'],
            ]],
            'google' => ['label' => 'Google API', 'icon' => 'map', 'fields' => [
                'google.maps_provider' => ['type' => 'select', 'label' => 'Mappe sulle schede', 'options' => ['osm' => 'OpenStreetMap (senza chiave)', 'google' => 'Google Maps Embed API'], 'rules' => 'required|in:osm,google', 'default' => 'osm', 'public' => true],
                'google.maps_api_key' => ['type' => 'string', 'label' => 'Chiave Google Maps (browser, limitata per referrer)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{20,60}$/', 'required_if:google.maps_provider,google'], 'default' => null, 'public' => true],
                'google.maps_libraries' => ['type' => 'multiselect', 'label' => 'Librerie Maps JS da caricare', 'options' => ['places' => 'places', 'geometry' => 'geometry', 'marker' => 'marker'], 'rules' => 'nullable|array', 'item_rules' => 'in:places,geometry,marker', 'default' => ['places', 'marker'], 'public' => true, 'help' => 'Elenco librerie per l\'API JavaScript (places, geometry, marker).'],
                'google.maps_map_id' => ['type' => 'string', 'label' => 'Map ID (mappe cloud-based)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{6,60}$/'], 'default' => null, 'public' => true, 'help' => 'ID mappa da Google Cloud Console per stili cloud.'],
                'google.places_api_key' => ['type' => 'string', 'label' => 'Chiave Places API (server/browser)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{20,60}$/'], 'default' => null],
                'google.geocoding_api_key' => ['type' => 'string', 'label' => 'Chiave Geocoding API', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{20,60}$/'], 'default' => null],
                'google.timezone_api_key' => ['type' => 'string', 'label' => 'Chiave Time Zone API', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{20,60}$/'], 'default' => null],
                'google.search_console_property' => ['type' => 'string', 'label' => 'Search Console: URL proprieta\'', 'rules' => 'nullable|string|max:255', 'default' => null, 'help' => 'Es. https://bizweek.it/ oppure sc-domain:bizweek.it'],
                'google.oauth_enabled' => ['type' => 'bool', 'label' => 'Accesso e registrazione con Google', 'rules' => 'boolean', 'default' => false, 'public' => true, 'help' => 'Mostra il pulsante "Continua con Google" su Accedi e Registrati. Richiede Client ID (tipo applicazione Web).'],
                'google.oauth_client_id' => ['type' => 'string', 'label' => 'OAuth: Client ID', 'rules' => ['nullable', 'regex:/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/'], 'default' => null, 'public' => true, 'help' => 'Client ID OAuth 2.0 (applicazione Web) da Google Cloud Console. Origini JavaScript autorizzate: URL del frontend.'],
                'google.oauth_client_secret' => ['type' => 'secret', 'label' => 'OAuth: Client Secret', 'rules' => 'nullable|string|max:100', 'default' => null, 'help' => 'Opzionale per il flusso ID token (GIS). Utile se in futuro si usa lo scambio codice server-side.'],
                'google.youtube_api_key' => ['type' => 'string', 'label' => 'Chiave YouTube Data API', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{20,60}$/'], 'default' => null],
                'google.tag_manager_server_key' => ['type' => 'secret', 'label' => 'Tag Manager: chiave server (opzionale)', 'rules' => 'nullable|string|max:200', 'default' => null],
                'recaptcha.enabled' => ['type' => 'bool', 'label' => 'reCAPTCHA v3 su registrazione, accesso, recensioni e segnalazioni', 'rules' => 'boolean', 'default' => false, 'public' => true],
                'recaptcha.site_key' => ['type' => 'string', 'label' => 'reCAPTCHA: chiave del sito', 'rules' => ['nullable', 'string', 'max:100', 'required_if_accepted:recaptcha.enabled'], 'default' => null, 'public' => true],
                'recaptcha.secret_key' => ['type' => 'secret', 'label' => 'reCAPTCHA: chiave segreta', 'rules' => 'nullable|string|max:100', 'default' => null],
                'recaptcha.min_score' => ['type' => 'number', 'label' => 'reCAPTCHA: punteggio minimo (0.1 - 0.9)', 'rules' => 'required|numeric|between:0.1,0.9', 'default' => 0.5],
            ]],
            'mail' => ['label' => 'Email', 'icon' => 'mail', 'help' => 'Se l\'host non e\' compilato resta in uso la configurazione del file .env.', 'test' => 'mail', 'fields' => [
                'mail.mailer' => ['type' => 'select', 'label' => 'Metodo di invio', 'options' => ['smtp' => 'SMTP', 'log' => 'Solo log (sviluppo)', 'sendmail' => 'Sendmail'], 'rules' => 'required|in:smtp,log,sendmail', 'default' => 'smtp'],
                'mail.host' => ['type' => 'string', 'label' => 'Host SMTP', 'rules' => 'nullable|string|max:191', 'default' => null],
                'mail.port' => ['type' => 'int', 'label' => 'Porta', 'rules' => 'nullable|integer|between:1,65535', 'default' => 587],
                'mail.username' => ['type' => 'string', 'label' => 'Utente', 'rules' => 'nullable|string|max:191', 'default' => null],
                'mail.password' => ['type' => 'secret', 'label' => 'Password SMTP', 'rules' => 'nullable|string|max:191', 'default' => null],
                'mail.encryption' => ['type' => 'select', 'label' => 'Cifratura', 'options' => ['tls' => 'TLS (STARTTLS)', 'ssl' => 'SSL', 'none' => 'Nessuna'], 'rules' => 'required|in:tls,ssl,none', 'default' => 'tls'],
                'mail.from_address' => ['type' => 'email', 'label' => 'Mittente (indirizzo)', 'rules' => 'nullable|email|max:191', 'default' => null],
                'mail.from_name' => ['type' => 'string', 'label' => 'Mittente (nome)', 'rules' => 'nullable|string|max:100', 'default' => null],
            ]],
            'notifications' => ['label' => 'Notifiche admin', 'icon' => 'bell', 'help' => 'Avvisi allo staff della piattaforma sugli eventi che richiedono attenzione.', 'fields' => [
                'notify.emails' => ['type' => 'list', 'label' => 'Email destinatarie (una per riga)', 'rules' => 'nullable|array|max:20', 'item_rules' => 'email|max:191', 'default' => []],
                'notify.via_email' => ['type' => 'bool', 'label' => 'Invia via email', 'rules' => 'boolean', 'default' => true],
                'notify.via_telegram' => ['type' => 'bool', 'label' => 'Invia via Telegram', 'rules' => 'boolean', 'default' => false],
                'notify.via_whatsapp' => ['type' => 'bool', 'label' => 'Invia via WhatsApp Business API', 'rules' => 'boolean', 'default' => false],
                'notify.business_pending' => ['type' => 'bool', 'label' => 'Nuova scheda da moderare', 'rules' => 'boolean', 'default' => true],
                'notify.review_pending' => ['type' => 'bool', 'label' => 'Nuova recensione da moderare', 'rules' => 'boolean', 'default' => true],
                'notify.report_created' => ['type' => 'bool', 'label' => 'Nuova segnalazione', 'rules' => 'boolean', 'default' => true],
                'notify.subscription_started' => ['type' => 'bool', 'label' => 'Nuovo abbonamento', 'rules' => 'boolean', 'default' => true],
                'notify.payment_failed' => ['type' => 'bool', 'label' => 'Pagamento non riuscito', 'rules' => 'boolean', 'default' => true],
            ]],
            'telegram' => ['label' => 'Telegram', 'icon' => 'send', 'test' => 'telegram', 'fields' => [
                'telegram.bot_token' => ['type' => 'secret', 'label' => 'Token del bot (@BotFather)', 'rules' => ['nullable', 'regex:/^\d{5,15}:[A-Za-z0-9_\-]{30,50}$/'], 'default' => null],
                'telegram.chat_id' => ['type' => 'string', 'label' => 'Chat ID dello staff', 'rules' => ['nullable', 'regex:/^-?\d{4,20}$/'], 'default' => null],
            ]],
            'whatsapp' => ['label' => 'WhatsApp', 'icon' => 'message-circle', 'test' => 'whatsapp', 'fields' => [
                'whatsapp.widget_enabled' => ['type' => 'bool', 'label' => 'Pulsante WhatsApp sul portale', 'rules' => 'boolean', 'default' => false, 'public' => true],
                'whatsapp.widget_number' => ['type' => 'string', 'label' => 'Numero del pulsante (formato internazionale)', 'rules' => ['nullable', 'regex:/^\+?\d{8,15}$/', 'required_if_accepted:whatsapp.widget_enabled'], 'default' => null, 'public' => true],
                'whatsapp.widget_message' => ['type' => 'string', 'label' => 'Messaggio precompilato', 'rules' => 'nullable|string|max:200', 'default' => 'Ciao, vorrei informazioni su Insegna', 'public' => true],
                'whatsapp.widget_position' => ['type' => 'select', 'label' => 'Posizione del pulsante', 'options' => ['right' => 'In basso a destra', 'left' => 'In basso a sinistra'], 'rules' => 'required|in:right,left', 'default' => 'right', 'public' => true],
                'whatsapp.api_phone_number_id' => ['type' => 'string', 'label' => 'Business API: Phone number ID', 'rules' => ['nullable', 'regex:/^\d{6,25}$/'], 'default' => null],
                'whatsapp.api_token' => ['type' => 'secret', 'label' => 'Business API: token di accesso', 'rules' => 'nullable|string|max:500', 'default' => null],
                'whatsapp.admin_recipient' => ['type' => 'string', 'label' => 'Business API: numero dello staff per le notifiche', 'rules' => ['nullable', 'regex:/^\+?\d{8,15}$/'], 'default' => null],
            ]],
            'newsletter' => ['label' => 'Newsletter', 'icon' => 'mails', 'help' => 'Iscrizione dalla registrazione (consenso marketing) e dal form pubblico del sito. Collega Mailchimp o GetResponse.', 'test' => 'newsletter', 'fields' => [
                'newsletter.provider' => ['type' => 'select', 'label' => 'Servizio', 'options' => ['none' => 'Nessuno', 'mailchimp' => 'Mailchimp', 'getresponse' => 'GetResponse'], 'rules' => 'required|in:none,mailchimp,getresponse', 'default' => 'none'],
                'newsletter.public_enabled' => ['type' => 'bool', 'label' => 'Mostra form newsletter sul sito pubblico', 'rules' => 'boolean', 'default' => true, 'public' => true],
                'newsletter.title' => ['type' => 'string', 'label' => 'Titolo form pubblico', 'rules' => 'nullable|string|max:120', 'default' => 'Resta aggiornato', 'public' => true],
                'newsletter.subtitle' => ['type' => 'string', 'label' => 'Sottotitolo form pubblico', 'rules' => 'nullable|string|max:240', 'default' => 'Novita\', consigli e attivita\' in evidenza nella tua zona. Niente spam.', 'public' => true],
                'newsletter.button_label' => ['type' => 'string', 'label' => 'Etichetta pulsante', 'rules' => 'nullable|string|max:40', 'default' => 'Iscriviti', 'public' => true],
                'newsletter.success_message' => ['type' => 'string', 'label' => 'Messaggio di conferma', 'rules' => 'nullable|string|max:200', 'default' => 'Grazie! Controlla la casella email per confermare l\'iscrizione.', 'public' => true],
                'mailchimp.api_key' => ['type' => 'secret', 'label' => 'Mailchimp: API key (es. xxxx-us21)', 'rules' => ['nullable', 'regex:/^[a-f0-9]{32}-[a-z]{2,4}\d{1,3}$/'], 'default' => null],
                'mailchimp.list_id' => ['type' => 'string', 'label' => 'Mailchimp: ID audience', 'rules' => ['nullable', 'regex:/^[a-z0-9]{6,20}$/'], 'default' => null],
                'getresponse.api_key' => ['type' => 'secret', 'label' => 'GetResponse: API key', 'rules' => 'nullable|string|max:100', 'default' => null],
                'getresponse.campaign_id' => ['type' => 'string', 'label' => 'GetResponse: ID lista (campaign)', 'rules' => 'nullable|string|max:40', 'default' => null],
            ]],
            'ai' => ['label' => 'OpenAI', 'icon' => 'sparkles', 'help' => 'Abilita "Genera con AI" per descrizioni e meta SEO nella scheda attivita\'.', 'test' => 'openai', 'fields' => [
                'openai.enabled' => ['type' => 'bool', 'label' => 'Funzioni AI attive', 'rules' => 'boolean', 'default' => false, 'public' => true],
                'openai.api_key' => ['type' => 'secret', 'label' => 'API key', 'rules' => ['nullable', 'regex:/^sk-[A-Za-z0-9_\-]{20,200}$/'], 'default' => null],
                'openai.model' => ['type' => 'string', 'label' => 'Modello', 'rules' => ['required', 'regex:/^[a-z0-9.\-:]{3,60}$/i'], 'default' => 'gpt-4o-mini'],
                'openai.max_tokens' => ['type' => 'int', 'label' => 'Lunghezza massima risposta (token)', 'rules' => 'required|integer|between:50,2000', 'default' => 400],
            ]],
            'payments' => ['label' => 'Pagamenti', 'icon' => 'credit-card', 'help' => 'Chiavi Stripe: se vuote resta in uso il file .env. Con pagamenti disattivi il checkout risponde 503.', 'test' => 'stripe', 'fields' => [
                'payments.enabled' => ['type' => 'bool', 'label' => 'Pagamenti online attivi', 'rules' => 'boolean', 'default' => true],
                'stripe.mode' => ['type' => 'select', 'label' => 'Ambiente Stripe', 'options' => ['test' => 'Test', 'live' => 'Produzione'], 'rules' => 'required|in:test,live', 'default' => 'test'],
                'stripe.publishable_key' => ['type' => 'string', 'label' => 'Chiave pubblicabile (pk_...)', 'rules' => ['nullable', 'regex:/^pk_(test|live)_[A-Za-z0-9]{10,}$/'], 'default' => null],
                'stripe.secret_key' => ['type' => 'secret', 'label' => 'Chiave segreta (sk_... / rk_...)', 'rules' => ['nullable', 'regex:/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/'], 'default' => null],
                'stripe.webhook_secret' => ['type' => 'secret', 'label' => 'Segreto del webhook (whsec_...)', 'rules' => ['nullable', 'regex:/^whsec_[A-Za-z0-9]{10,}$/'], 'default' => null],
                'stripe.tax_rate_id' => ['type' => 'string', 'label' => 'ID aliquota IVA Stripe (txr_...)', 'rules' => ['nullable', 'regex:/^txr_[A-Za-z0-9]{6,}$/'], 'default' => null],
                'billing.vat_rate' => ['type' => 'number', 'label' => 'Aliquota IVA delle ricevute (%)', 'rules' => 'required|numeric|between:0,50', 'default' => 22],
                'billing.grace_days' => ['type' => 'int', 'label' => 'Giorni di tolleranza dopo un pagamento fallito', 'rules' => 'required|integer|between:0,60', 'default' => 7],
                'billing.invoice_prefix' => ['type' => 'string', 'label' => 'Prefisso numerazione ricevute', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9\-]{0,10}$/'], 'default' => null],
            ]],
            'moderation' => ['label' => 'Moderazione', 'icon' => 'shield-check', 'fields' => [
                'moderation.auto_publish' => ['type' => 'bool', 'label' => 'Pubblica le schede senza moderazione', 'rules' => 'boolean', 'default' => false],
                'reviews.auto_approve' => ['type' => 'bool', 'label' => 'Approva automaticamente le recensioni (da utenti con email verificata)', 'rules' => 'boolean', 'default' => false],
                'reviews.min_length' => ['type' => 'int', 'label' => 'Lunghezza minima recensione (caratteri)', 'rules' => 'required|integer|between:1,500', 'default' => 20, 'public' => true],
                'reviews.banned_words' => ['type' => 'list', 'label' => 'Parole vietate (una per riga): la recensione va sempre in moderazione', 'rules' => 'nullable|array|max:500', 'item_rules' => 'string|max:60', 'default' => []],
                'reports.auto_hide_threshold' => ['type' => 'int', 'label' => 'Nascondi una recensione dopo N segnalazioni aperte (0 = mai)', 'rules' => 'required|integer|between:0,100', 'default' => 0],
            ]],
            'directory' => ['label' => 'Classificatore', 'icon' => 'folder-kanban', 'fields' => [
                'listing.max_categories' => ['type' => 'int', 'label' => 'Categorie massime per attivita\'', 'rules' => 'required|integer|between:1,20', 'default' => 5],
                'search.per_page' => ['type' => 'int', 'label' => 'Risultati per pagina nella ricerca', 'rules' => 'required|integer|between:5,50', 'default' => 20, 'public' => true],
                'search.default_radius_km' => ['type' => 'int', 'label' => 'Raggio predefinito ricerca "vicino a me" (km)', 'rules' => 'required|integer|between:1,200', 'default' => 10, 'public' => true],
            ]],
            'sites' => ['label' => 'Siti e domini', 'icon' => 'globe', 'fields' => [
                'sites.custom_domains_enabled' => ['type' => 'bool', 'label' => 'Domini personalizzati abilitati', 'rules' => 'boolean', 'default' => true],
                'domains.cname_target' => ['type' => 'string', 'label' => 'Destinazione CNAME per i domini dei clienti', 'rules' => ['required', 'regex:/^(?=.{4,191}$)([a-z0-9-]+\.)+[a-z]{2,}$/i'], 'default' => 'sites.insegna.site'],
                'sites.badge_text' => ['type' => 'string', 'label' => 'Testo del badge sui siti (piani senza "rimuovi branding")', 'rules' => 'required|string|max:60', 'default' => 'Realizzato da BizWeek'],
                'sites.badge_url' => ['type' => 'url', 'label' => 'Link del badge', 'rules' => 'required|url|max:191', 'default' => 'https://insegna.it'],
            ]],
            'uploads' => ['label' => 'Media e upload', 'icon' => 'image', 'fields' => [
                'uploads.max_kb' => ['type' => 'int', 'label' => 'Dimensione massima file (KB)', 'rules' => 'required|integer|between:256,51200', 'default' => 8192, 'public' => true],
                'uploads.allowed_types' => ['type' => 'multiselect', 'label' => 'Formati immagine ammessi', 'options' => ['jpg' => 'JPG', 'jpeg' => 'JPEG', 'png' => 'PNG', 'webp' => 'WebP', 'gif' => 'GIF', 'avif' => 'AVIF'], 'rules' => 'required|array|min:1', 'item_rules' => 'in:jpg,jpeg,png,webp,gif,avif', 'default' => ['jpg', 'jpeg', 'png', 'webp'], 'public' => true],
            ]],
            'security' => ['label' => 'Sicurezza', 'icon' => 'lock', 'fields' => [
                'security.admin_2fa_required' => ['type' => 'bool', 'label' => 'Autenticazione a due fattori obbligatoria per admin', 'rules' => 'boolean', 'default' => false, 'help' => 'Gli amministratori senza 2FA attiva ricevono 403 TWO_FACTOR_REQUIRED sul backoffice finche\' non la configurano in Account > Sicurezza.'],
                'security.password_min_length' => ['type' => 'int', 'label' => 'Lunghezza minima password (con maiuscole, minuscole e numeri)', 'rules' => 'required|integer|between:8,64', 'default' => 10, 'public' => true],
                'security.login_max_attempts' => ['type' => 'int', 'label' => 'Tentativi di accesso al minuto (per email + IP)', 'rules' => 'required|integer|between:3,60', 'default' => 10],
                'security.token_ttl_days' => ['type' => 'int', 'label' => 'Durata delle sessioni (giorni, 0 = senza scadenza)', 'rules' => 'required|integer|between:0,365', 'default' => 30],
            ]],
            'gdpr' => ['label' => 'Privacy e cookie', 'icon' => 'cookie', 'fields' => [
                'gdpr.cookie_banner_enabled' => ['type' => 'bool', 'label' => 'Banner cookie sul portale', 'rules' => 'boolean', 'default' => true, 'public' => true, 'help' => 'Senza banner non viene caricato nessuno script di tracciamento.'],
                'gdpr.cookie_banner_text' => ['type' => 'text', 'label' => 'Testo del banner', 'rules' => 'required|string|max:600', 'default' => 'Usiamo cookie tecnici e, con il tuo consenso, cookie statistici e di marketing per migliorare il servizio.', 'public' => true],
                'gdpr.privacy_page' => ['type' => 'cms_page', 'label' => 'Pagina privacy policy', 'rules' => 'nullable|string|exists:cms_pages,slug', 'default' => null, 'public' => true],
                'gdpr.cookie_page' => ['type' => 'cms_page', 'label' => 'Pagina cookie policy', 'rules' => 'nullable|string|exists:cms_pages,slug', 'default' => null, 'public' => true],
                'gdpr.terms_page' => ['type' => 'cms_page', 'label' => 'Pagina termini e condizioni', 'rules' => 'nullable|string|exists:cms_pages,slug', 'default' => null, 'public' => true],
                'gdpr.dpo_email' => ['type' => 'email', 'label' => 'Email del DPO / privacy', 'rules' => 'nullable|email|max:191', 'default' => null, 'public' => true],
                'gdpr.search_logs_retention_days' => ['type' => 'int', 'label' => 'Conservazione log delle ricerche (giorni)', 'rules' => 'required|integer|between:7,3650', 'default' => 365],
                'gdpr.deleted_accounts_anonymize_days' => ['type' => 'int', 'label' => 'Anonimizza gli account eliminati dopo (giorni)', 'rules' => 'required|integer|between:1,3650', 'default' => 30],
            ]],
        ];
    }

    /** Mappa piatta chiave => definizione (con il gruppo). */
    public static function fields(): array
    {
        static $flat = null;
        if ($flat === null) {
            $flat = [];
            foreach (self::groups() as $g => $grp) {
                foreach ($grp['fields'] as $k => $f) {
                    $flat[$k] = $f + ['group' => $g, 'public' => false];
                }
            }
        }
        return $flat;
    }

    public static function has(string $key): bool
    {
        return isset(self::fields()[$key]);
    }

    public static function isSecret(string $key): bool
    {
        return (self::fields()[$key]['type'] ?? null) === 'secret';
    }
}

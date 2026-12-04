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
                                ['type' => 'link', 'label' => 'Area riservata', 'url' => '/admin', 'icon' => ''],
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
            'partners' => ['label' => 'Partners', 'icon' => 'heart-handshake', 'help' => 'Loghi e link dei partner mostrati nel carosello sopra la newsletter.', 'fields' => [
                'partners.items' => [
                    'type' => 'json',
                    'label' => 'Partner pubblicati',
                    'rules' => 'nullable|array|max:24',
                    'public' => true,
                    'default' => [],
                    'help' => 'Ogni partner puo\' avere nome, URL e logo. Il carosello viene nascosto se l\'elenco e\' vuoto.',
                ],
            ]],
            'seo' => ['label' => 'SEO', 'icon' => 'search', 'help' => 'Meta tag, Open Graph, Twitter Card e JSON-LD del portale pubblico.', 'fields' => [
                'seo.default_title_suffix' => ['type' => 'string', 'label' => 'Suffisso title sito pubblico', 'rules' => 'nullable|string|max:60', 'default' => ' | BizWeek', 'public' => true],
                'seo.admin_title_suffix' => ['type' => 'string', 'label' => 'Suffisso title pannello', 'rules' => 'nullable|string|max:60', 'default' => ' | Bizweek', 'public' => true],
                'seo.home_title' => ['type' => 'string', 'label' => 'Titolo della home', 'rules' => 'nullable|string|max:120', 'default' => 'BizWeek - Scopri le migliori attivita\' vicino a te', 'public' => true],
                'seo.default_description' => ['type' => 'text', 'label' => 'Meta description predefinita', 'rules' => 'nullable|string|max:300', 'default' => 'Trova attivita\' locali in tutta Italia: orari, contatti, recensioni e siti web.', 'public' => true],
                'seo.keywords' => ['type' => 'list', 'label' => 'Parole chiave (una per riga)', 'rules' => 'nullable|array|max:40', 'item_rules' => 'string|max:60', 'default' => [], 'public' => true, 'help' => 'Meta keywords del portale. Molti motori le ignorano; utili per coerenza editoriale.'],
                'seo.indexing_enabled' => ['type' => 'bool', 'label' => 'Indicizzazione motori di ricerca', 'rules' => 'boolean', 'default' => true, 'public' => true, 'help' => 'Se disattivo: meta robots noindex su tutto il portale e robots.txt "Disallow: /".'],
                'seo.sitemap_enabled' => ['type' => 'bool', 'label' => 'Sitemap XML attiva', 'rules' => 'boolean', 'default' => true, 'public' => false],
                'seo.robots_extra' => ['type' => 'string', 'label' => 'Direttive robots aggiuntive', 'rules' => 'nullable|string|max:200', 'default' => 'max-image-preview:large, max-snippet:-1', 'public' => true, 'help' => 'Aggiunte al meta robots quando l\'indicizzazione e\' attiva (es. max-image-preview:large).'],
                'seo.canonical_base' => ['type' => 'url', 'label' => 'URL canonico del portale', 'rules' => 'nullable|url|max:255', 'default' => null, 'public' => true, 'help' => 'Base per link canonical e anteprime. Se vuoto si usa l\'URL frontend configurato.'],
                'seo.google_site_verification' => ['type' => 'string', 'label' => 'Google Search Console (codice di verifica)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9_\-]{10,100}$/'], 'default' => null, 'public' => true],
                'seo.bing_site_verification' => ['type' => 'string', 'label' => 'Bing Webmaster (codice di verifica)', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9]{10,64}$/'], 'default' => null, 'public' => true],
                'seo.auto_generate_enabled' => ['type' => 'bool', 'label' => 'Compilazione automatica SEO', 'rules' => 'boolean', 'default' => true, 'public' => false, 'help' => 'Abilita il pulsante "Compila automaticamente" nello studio SEO.'],
                'seo.og_title' => ['type' => 'string', 'label' => 'Open Graph: titolo', 'rules' => 'nullable|string|max:120', 'default' => null, 'public' => true, 'help' => 'Vuoto = titolo della home / pagina.'],
                'seo.og_description' => ['type' => 'text', 'label' => 'Open Graph: descrizione', 'rules' => 'nullable|string|max:300', 'default' => null, 'public' => true],
                'seo.og_image' => ['type' => 'image', 'label' => 'Open Graph: immagine', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true, 'help' => 'Consigliata 1200x630 px. Se vuota si usa l\'immagine di branding.'],
                'seo.og_type' => ['type' => 'select', 'label' => 'Open Graph: tipo', 'options' => ['website' => 'website', 'article' => 'article', 'business.business' => 'business.business'], 'rules' => 'required|in:website,article,business.business', 'default' => 'website', 'public' => true],
                'seo.og_locale' => ['type' => 'string', 'label' => 'Open Graph: locale', 'rules' => ['nullable', 'regex:/^[a-z]{2}_[A-Z]{2}$/'], 'default' => 'it_IT', 'public' => true, 'help' => 'Formato BCP 47 underscore, es. it_IT.'],
                'seo.twitter_card' => ['type' => 'select', 'label' => 'Twitter Card: tipo', 'options' => ['summary_large_image' => 'summary_large_image', 'summary' => 'summary'], 'rules' => 'required|in:summary_large_image,summary', 'default' => 'summary_large_image', 'public' => true],
                'seo.twitter_site' => ['type' => 'string', 'label' => 'Twitter: @account sito', 'rules' => ['nullable', 'regex:/^@?[A-Za-z0-9_]{1,15}$/'], 'default' => null, 'public' => true],
                'seo.twitter_creator' => ['type' => 'string', 'label' => 'Twitter: @creator', 'rules' => ['nullable', 'regex:/^@?[A-Za-z0-9_]{1,15}$/'], 'default' => null, 'public' => true],
                'seo.twitter_title' => ['type' => 'string', 'label' => 'Twitter: titolo', 'rules' => 'nullable|string|max:120', 'default' => null, 'public' => true],
                'seo.twitter_description' => ['type' => 'text', 'label' => 'Twitter: descrizione', 'rules' => 'nullable|string|max:300', 'default' => null, 'public' => true],
                'seo.twitter_image' => ['type' => 'image', 'label' => 'Twitter Card: immagine', 'rules' => 'nullable|string|max:255', 'default' => null, 'public' => true, 'help' => 'Se vuota si riusa l\'immagine Open Graph.'],
                'seo.schema_org_type' => ['type' => 'select', 'label' => 'Schema.org: tipo organizzazione', 'options' => ['Organization' => 'Organization', 'WebSite' => 'WebSite', 'LocalBusiness' => 'LocalBusiness'], 'rules' => 'required|in:Organization,WebSite,LocalBusiness', 'default' => 'Organization', 'public' => true],
                'seo.schema_org_extra' => ['type' => 'text', 'label' => 'Schema.org: JSON aggiuntivo', 'rules' => 'nullable|string|max:5000', 'default' => null, 'public' => true, 'help' => 'Oggetto JSON unito al JSON-LD Organization/WebSite (es. {"sameAs":["https://..."]}).'],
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
                'recaptcha.enabled' => ['type' => 'bool', 'label' => 'reCAPTCHA v3 su login, registrazione, contatti, messaggi, prenotazioni, recensioni, segnalazioni, newsletter e recupero password', 'rules' => 'boolean', 'default' => false, 'public' => true],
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
                'notify.user_registered' => ['type' => 'bool', 'label' => 'Nuova registrazione utente/cliente', 'rules' => 'boolean', 'default' => true],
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
                'openai.model' => ['type' => 'select', 'label' => 'Modelli', 'options' => [
                    'gpt-4o-mini' => 'GPT-4o mini',
                    'gpt-4o' => 'GPT-4o',
                    'gpt-4.1-mini' => 'GPT-4.1 mini',
                    'gpt-4.1' => 'GPT-4.1',
                    'gpt-4.1-nano' => 'GPT-4.1 nano',
                    'gpt-5-mini' => 'GPT-5 mini',
                ], 'rules' => 'required|in:gpt-4o-mini,gpt-4o,gpt-4.1-mini,gpt-4.1,gpt-4.1-nano,gpt-5-mini', 'default' => 'gpt-4o-mini'],
                'openai.max_tokens' => ['type' => 'int', 'label' => 'Lunghezza massima risposta (token)', 'rules' => 'required|integer|between:50,2000', 'default' => 400],
            ]],
            'payments' => ['label' => 'Pagamenti', 'icon' => 'credit-card', 'help' => 'Gateway piattaforma per abbonamenti BizWeek. Chiavi Stripe vuote: resta il file .env. Con pagamenti disattivi il checkout risponde 503.', 'test' => 'stripe', 'fields' => [
                'payments.enabled' => ['type' => 'bool', 'label' => 'Pagamenti online attivi', 'rules' => 'boolean', 'default' => true, 'help' => 'Interruttore generale. Lo spegnimento non nasconde i metodi: usa i toggle di Stripe/PayPal/Nexi sulla card.'],
                'payments.default_gateway' => ['type' => 'select', 'label' => 'Gateway predefinito', 'options' => ['stripe' => 'Stripe', 'paypal' => 'PayPal', 'nexi' => 'Nexi', 'bank' => 'Bonifico manuale', 'cash' => 'Contante'], 'rules' => 'required|in:stripe,paypal,nexi,bank,cash', 'default' => 'stripe'],
                'payments.currency' => ['type' => 'select', 'label' => 'Valuta', 'options' => ['EUR' => 'EUR — Euro', 'USD' => 'USD — Dollaro', 'CHF' => 'CHF — Franco svizzero'], 'rules' => 'required|in:EUR,USD,CHF', 'default' => 'EUR', 'public' => true],
                'payments.statement_descriptor' => ['type' => 'string', 'label' => 'Descrizione estratto conto', 'rules' => ['nullable', 'regex:/^[A-Za-z0-9 \.\-&]{0,22}$/'], 'default' => 'BIZWEEK', 'help' => 'Max 22 caratteri, compare sull\'estratto della carta (Stripe).'],
                'payments.stripe_enabled' => ['type' => 'bool', 'label' => 'Stripe attivo', 'rules' => 'boolean', 'default' => true, 'help' => 'Mostra Carta (Stripe) tra i metodi di pagamento abbonamento.'],
                'stripe.mode' => ['type' => 'select', 'label' => 'Ambiente Stripe', 'options' => ['test' => 'Test', 'live' => 'Produzione'], 'rules' => 'required|in:test,live', 'default' => 'test'],
                // Solo prefisso ufficiale: il corpo può variare (Dashboard / Restricted key).
                'stripe.publishable_key' => ['type' => 'string', 'label' => 'Chiave pubblicabile (pk_...)', 'rules' => ['nullable', 'string', 'min:16', 'max:512', 'regex:/^pk_(test|live)_.{8,}$/'], 'default' => null, 'help' => 'Incolla la Publishable key da Dashboard Stripe (pk_test_… o pk_live_…). Senza virgolette.'],
                'stripe.secret_key' => ['type' => 'secret', 'label' => 'Chiave segreta (sk_... / rk_...)', 'rules' => ['nullable', 'string', 'min:16', 'max:512', 'regex:/^(sk|rk)_(test|live)_.{8,}$/'], 'default' => null, 'help' => 'Secret key (sk_…) o Restricted key (rk_…). Lascia vuoto per non modificarla. Senza virgolette.'],
                'stripe.webhook_secret' => ['type' => 'secret', 'label' => 'Segreto del webhook (whsec_...)', 'rules' => ['nullable', 'string', 'min:16', 'max:512', 'regex:/^whsec_.{8,}$/'], 'default' => null],
                'stripe.tax_rate_id' => ['type' => 'string', 'label' => 'ID aliquota IVA Stripe (txr_...)', 'rules' => ['nullable', 'string', 'max:64', 'regex:/^txr_.{6,}$/'], 'default' => null],
                'payments.paypal_enabled' => ['type' => 'bool', 'label' => 'PayPal attivo', 'rules' => 'boolean', 'default' => false],
                'paypal.mode' => ['type' => 'select', 'label' => 'Ambiente PayPal', 'options' => ['sandbox' => 'Sandbox', 'live' => 'Produzione'], 'rules' => 'required|in:sandbox,live', 'default' => 'sandbox'],
                'paypal.client_id' => ['type' => 'string', 'label' => 'PayPal Client ID', 'rules' => 'nullable|string|max:200', 'default' => null],
                'paypal.client_secret' => ['type' => 'secret', 'label' => 'PayPal Client Secret', 'rules' => 'nullable|string|max:200', 'default' => null],
                'paypal.webhook_id' => ['type' => 'string', 'label' => 'PayPal Webhook ID', 'rules' => 'nullable|string|max:100', 'default' => null],
                'payments.nexi_enabled' => ['type' => 'bool', 'label' => 'Nexi attivo', 'rules' => 'boolean', 'default' => false, 'help' => 'Pagamenti carta via Nexi XPay / POS online per abbonamenti piattaforma.'],
                'nexi.mode' => ['type' => 'select', 'label' => 'Ambiente Nexi', 'options' => ['test' => 'Test / Sandbox', 'live' => 'Produzione'], 'rules' => 'required|in:test,live', 'default' => 'test'],
                'nexi.merchant_code' => ['type' => 'string', 'label' => 'Nexi: codice esercente (alias)', 'rules' => 'nullable|string|max:64', 'default' => null],
                'nexi.terminal_id' => ['type' => 'string', 'label' => 'Nexi: Terminal ID', 'rules' => 'nullable|string|max:64', 'default' => null, 'help' => 'Opzionale, richiesto da alcuni flussi POS/XPay.'],
                'nexi.api_key' => ['type' => 'secret', 'label' => 'Nexi: API key', 'rules' => 'nullable|string|max:200', 'default' => null],
                'nexi.mac_key' => ['type' => 'secret', 'label' => 'Nexi: chiave MAC', 'rules' => 'nullable|string|max:200', 'default' => null, 'help' => 'Chiave per la firma delle richieste XPay.'],
                'payments.bank_enabled' => ['type' => 'bool', 'label' => 'Bonifico manuale attivo', 'rules' => 'boolean', 'default' => false],
                'payments.bank_holder' => ['type' => 'string', 'label' => 'Intestatario conto', 'rules' => 'nullable|string|max:120', 'default' => null],
                'payments.bank_iban' => ['type' => 'string', 'label' => 'IBAN', 'rules' => ['nullable', 'regex:/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/'], 'default' => null],
                'payments.bank_bic' => ['type' => 'string', 'label' => 'BIC / SWIFT', 'rules' => ['nullable', 'regex:/^[A-Z0-9]{8}([A-Z0-9]{3})?$/'], 'default' => null],
                'payments.bank_bank_name' => ['type' => 'string', 'label' => 'Nome banca', 'rules' => 'nullable|string|max:120', 'default' => null],
                'payments.bank_instructions' => ['type' => 'text', 'label' => 'Istruzioni bonifico', 'rules' => 'nullable|string|max:1000', 'default' => 'Causale: abbonamento BizWeek + ragione sociale. L\'attivazione avviene dopo la verifica dell\'accredito.', 'help' => 'Mostrate al cliente quando sceglie il bonifico.'],
                'payments.cash_enabled' => ['type' => 'bool', 'label' => 'Contante attivo', 'rules' => 'boolean', 'default' => false, 'help' => 'Pagamento in contanti / alla consegna o in sede (conferma manuale).'],
                'payments.cash_instructions' => ['type' => 'text', 'label' => 'Istruzioni contante', 'rules' => 'nullable|string|max:500', 'default' => 'Pagamento in contanti in sede. L\'abbonamento viene attivato dopo la conferma dello staff.', 'help' => 'Note mostrate al cliente se sceglie il contante.'],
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
            'sites' => ['label' => 'Siti e domini', 'icon' => 'globe', 'help' => 'Domini personalizzati, badge branding e FTP di piattaforma (valori di riferimento / pubblicazione globale).', 'fields' => [
                'sites.custom_domains_enabled' => ['type' => 'bool', 'label' => 'Domini personalizzati abilitati', 'rules' => 'boolean', 'default' => true],
                'domains.cname_target' => ['type' => 'string', 'label' => 'Destinazione CNAME per i domini dei clienti', 'rules' => ['required', 'regex:/^(?=.{4,191}$)([a-z0-9-]+\.)+[a-z]{2,}$/i'], 'default' => 'sites.insegna.site'],
                'sites.badge_text' => ['type' => 'string', 'label' => 'Testo del badge sui siti (piani senza "rimuovi branding")', 'rules' => 'required|string|max:60', 'default' => 'Realizzato da BizWeek'],
                'sites.badge_url' => ['type' => 'url', 'label' => 'Link del badge', 'rules' => 'required|url|max:191', 'default' => 'https://insegna.it'],
                'ftp.host' => ['type' => 'string', 'label' => 'FTP host', 'rules' => 'nullable|string|max:191', 'default' => null, 'help' => 'Host FTP di piattaforma (es. ftp.bizweek.it). Le attivita\' possono usare credenziali proprie in Area > Sito.'],
                'ftp.port' => ['type' => 'int', 'label' => 'FTP porta', 'rules' => 'nullable|integer|between:1,65535', 'default' => 21],
                'ftp.protocol' => ['type' => 'select', 'label' => 'FTP protocollo', 'options' => ['ftp' => 'FTP', 'ftps' => 'FTPS', 'sftp' => 'SFTP'], 'rules' => 'nullable|in:ftp,ftps,sftp', 'default' => 'ftp'],
                'ftp.username' => ['type' => 'string', 'label' => 'FTP username', 'rules' => 'nullable|string|max:191', 'default' => null],
                'ftp.password' => ['type' => 'secret', 'label' => 'FTP password', 'rules' => 'nullable|string|max:255', 'default' => null],
                'ftp.root_path' => ['type' => 'string', 'label' => 'FTP cartella remota', 'rules' => 'nullable|string|max:255', 'default' => '/'],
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

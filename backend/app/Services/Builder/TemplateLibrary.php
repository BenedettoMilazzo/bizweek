<?php

namespace App\Services\Builder;

/**
 * Libreria dei 13 template di settore. Ogni template e' un documento builder valido (pagine + tema)
 * che usa i binding ai dati aziendali: nessun contenuto aziendale fittizio, solo testi guida modificabili.
 */
class TemplateLibrary
{
    private int $seq = 0;

    public const SECTORS = [
        // code => [nome, settore, primario, secondario, accento, sfondo, testo, fontTitoli, fontTesto, icona, premium, testo hero, pagina servizi, raggio, pulsanti]
        'restaurant-classic' => ['Ristoranti', 'restaurant', '#B4442C', '#2F3E46', '#E9C46A', '#FFFDF8', '#1F2421', 'Playfair Display', 'Inter', 'utensils', false, 'La cucina che racconta il territorio', 'Menu', 'lg', 'solid'],
        'bar-lounge' => ['Bar e lounge bar', 'bar', '#C8963E', '#14141A', '#E76F51', '#FAF7F2', '#1B1B1F', 'Space Grotesk', 'Inter', 'heart', true, 'Colazioni, aperitivi e serate da ricordare', 'Carta', 'md', 'solid'],
        'hotel-bnb' => ['Hotel e B&B', 'hotel_bnb', '#264653', '#1D3557', '#E9C46A', '#F8F9FA', '#1D2D35', 'Cormorant Garamond', 'Nunito', 'home', true, 'Il tuo soggiorno, curato in ogni dettaglio', 'Camere', 'md', 'solid'],
        'holiday-home' => ['Case vacanza', 'holiday_home', '#2A9D8F', '#264653', '#F4A261', '#FFFFFF', '#1F2933', 'Poppins', 'Nunito', 'home', false, 'La tua casa per le vacanze', 'Alloggi', 'xl', 'solid'],
        'beauty-center' => ['Centri estetici', 'beauty', '#C2185B', '#4A1942', '#F8BBD0', '#FFF8FA', '#2D1B2E', 'Cormorant Garamond', 'DM Sans', 'sparkles', true, 'Prenditi cura di te', 'Trattamenti', 'full', 'soft'],
        'hair-salon' => ['Parrucchieri', 'hairdresser', '#9C2C77', '#1F1A24', '#F2B880', '#FFFFFF', '#1F1A24', 'Montserrat', 'Inter', 'scissors', false, 'Stile, colore e taglio su misura', 'Servizi', 'lg', 'solid'],
        'professional-office' => ['Studi professionali', 'professional_office', '#1E3A5F', '#0E1A33', '#C9A227', '#F7F8FA', '#14213D', 'Merriweather', 'Inter', 'briefcase', true, 'Competenza e affidabilita\' al tuo servizio', 'Aree di attivita\'', 'sm', 'solid'],
        'real-estate' => ['Agenzie immobiliari', 'real_estate', '#0E7C86', '#0B3C49', '#F2A541', '#FFFFFF', '#102A43', 'Manrope', 'Inter', 'home', true, 'Trova la casa giusta per te', 'Servizi', 'md', 'solid'],
        'garage' => ['Officine', 'garage', '#D62828', '#1D1D1D', '#F77F00', '#F5F5F5', '#161616', 'Space Grotesk', 'Inter', 'wrench', false, 'La tua auto in buone mani', 'Servizi', 'sm', 'solid'],
        'shop' => ['Negozi', 'shop', '#3A5A40', '#344E41', '#DDA15E', '#FEFAE0', '#283618', 'DM Sans', 'Inter', 'heart', false, 'Qualita\' e cortesia sotto casa', 'Prodotti', 'md', 'solid'],
        'construction' => ['Imprese edili', 'construction', '#F59E0B', '#1F2937', '#2563EB', '#FFFFFF', '#111827', 'Montserrat', 'Inter', 'home', true, 'Costruiamo e ristrutturiamo con serieta\'', 'Lavori', 'sm', 'solid'],
        'freelancer' => ['Professionisti', 'freelancer', '#2D46E6', '#0E1A33', '#FF6A3D', '#F6F5F1', '#0E1A33', 'Plus Jakarta Sans', 'Inter', 'briefcase', false, 'Soluzioni su misura per te', 'Servizi', 'lg', 'solid'],
        'personal-services' => ['Servizi alla persona', 'personal_services', '#12B886', '#0E3B43', '#FFC93C', '#F8FFFC', '#123034', 'Nunito', 'Nunito', 'heart', false, 'Al tuo fianco, ogni giorno', 'Servizi', 'xl', 'soft'],
    ];

    private function id(): string
    {
        return 'n_t'.str_pad(base_convert((string) (++$this->seq), 10, 36), 7, '0', STR_PAD_LEFT);
    }

    private function n(string $type, array $props = [], array $children = [], array $extra = []): array
    {
        $node = ['id' => $this->id(), 'type' => $type, 'props' => (object) $props];
        if ($children) { $node['children'] = $children; }
        return array_merge($node, $extra);
    }

    private function p(string $text): array
    {
        return ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]]]];
    }

    private function section(array $children, array $props = []): array
    {
        return $this->n('section', $props, [$this->n('container', ['maxWidth' => 'lg'], $children)]);
    }

    private function heading(string $text, string $level = 'h2', bool $center = true): array
    {
        return $this->n('heading', ['text' => $text, 'level' => $level], [], $center ? ['styles' => ['desktop' => ['textAlign' => 'center', 'margin' => ['bottom' => 24]]]] : []);
    }

    private function row(array $cols, int $gap = 32): array
    {
        return $this->n('row', ['gap' => $gap, 'align' => 'start'], array_map(fn ($c) => $this->n('column', ['span' => ['desktop' => $c[0], 'tablet' => $c[0] > 6 ? 12 : 6, 'mobile' => 12]], $c[1]), $cols));
    }

    public function build(string $code): array
    {
        $this->seq = abs(crc32($code)) % 100000;
        [$name, $sector, $primary, $secondary, $accent, $bg, $text, $hf, $bf, $icon, $premium, $heroText, $servicesTitle, $radius, $btn] = self::SECTORS[$code];
        $ids = ['home' => $this->id(), 'about' => $this->id(), 'services' => $this->id(), 'gallery' => $this->id(), 'contacts' => $this->id()];
        $isRoom = in_array($sector, ['hotel_bnb', 'holiday_home'], true);
        $cta = $isRoom ? 'whatsapp' : ($sector === 'shop' ? 'directions' : 'call');
        $ctaLabel = ['whatsapp' => 'Richiedi disponibilita\'', 'directions' => 'Vieni a trovarci', 'call' => 'Chiama ora'][$cta];

        $header = $this->n('header', ['logoSource' => 'business', 'showBusinessName' => true, 'sticky' => true], [
            $this->n('navigation-menu', ['source' => 'auto', 'orientation' => 'horizontal', 'mobileStyle' => 'drawer']),
            $this->n('business-cta', ['action' => $cta, 'label' => $cta === 'call' ? 'Chiama' : ($cta === 'whatsapp' ? 'WhatsApp' : 'Indicazioni'), 'variant' => 'primary', 'size' => 'sm'], [], ['visibility' => ['mobile' => false]]),
        ]);
        $footer = $this->n('footer', ['columns' => 3, 'showBusinessInfo' => true, 'showSocial' => true, 'showLegal' => true]);
        $hero = $this->n('hero', [
            'title' => 'Benvenuti', 'subtitle' => $heroText, 'height' => 'lg', 'align' => 'center', 'showLogo' => false,
            'background' => ['overlayOpacity' => 0.5],
            'primaryButton' => ['label' => $servicesTitle, 'link' => ['kind' => 'page', 'pageId' => $ids['services']], 'variant' => 'primary'],
            'secondaryButton' => ['label' => 'Contatti', 'link' => ['kind' => 'page', 'pageId' => $ids['contacts']], 'variant' => 'outline'],
        ], [], ['bindings' => ['title' => ['source' => 'business.name']]]);

        $intro = $this->section([
            $this->row([[7, [
                $this->n('heading', ['text' => 'Chi siamo', 'level' => 'h2']),
                $this->n('business-description', ['variant' => 'full', 'maxLength' => 600]),
                $this->n('button', ['label' => 'Scopri di piu\'', 'link' => ['kind' => 'page', 'pageId' => $ids['about']], 'variant' => 'outline']),
            ]], [5, [
                $this->n('business-info', ['fields' => ['phone', 'address', 'hours'], 'layout' => 'stacked'], [], ['styles' => ['desktop' => ['padding' => ['top' => 24, 'right' => 24, 'bottom' => 24, 'left' => 24], 'backgroundColor' => 'token:surface', 'border' => ['radius' => 12], 'shadow' => 'md']]]),
            ]]]),
        ]);
        $servicesBlock = $this->section([
            $this->heading($servicesTitle),
            $this->n($sector === 'shop' ? 'business-products' : 'business-services', ['layout' => $sector === 'restaurant' || $sector === 'bar' ? 'list' : 'cards', 'columns' => 3, 'limit' => 6, 'showPrices' => true]),
        ], ['background' => ['color' => 'token:surface']]);
        $reviews = $this->section([$this->heading('Dicono di noi'), $this->n('business-reviews', ['limit' => 3, 'layout' => 'grid', 'showAverage' => true, 'showReplies' => true, 'sort' => 'best'])]);
        $ctaBlock = $this->section([$this->n('call-to-action', ['title' => 'Hai domande?', 'text' => 'Contattaci: ti rispondiamo al piu\' presto.', 'button' => ['label' => $ctaLabel, 'link' => ['kind' => 'business', 'businessAction' => $cta], 'variant' => 'primary'], 'align' => 'center'])]);

        $pages = [
            ['id' => $ids['home'], 'slug' => '/', 'title' => 'Home', 'type' => 'home', 'status' => 'published', 'inMenu' => true, 'sections' => [$header, $hero, $intro, $servicesBlock, $reviews, $ctaBlock, $footer]],
            ['id' => $ids['about'], 'slug' => '/chi-siamo', 'title' => 'Chi siamo', 'type' => 'about', 'status' => 'published', 'inMenu' => true, 'sections' => [
                $this->section([$this->n('business-name', ['level' => 'h1', 'showVerifiedBadge' => true]), $this->n('business-description', ['variant' => 'full'])]),
                $this->section([$this->heading('La nostra galleria'), $this->n('business-gallery', ['limit' => 6, 'layout' => 'grid', 'columns' => 3, 'lightbox' => true])], ['background' => ['color' => 'token:surface']]),
            ]],
            ['id' => $ids['services'], 'slug' => '/'.\Illuminate\Support\Str::slug($servicesTitle), 'title' => $servicesTitle, 'type' => 'services', 'status' => 'published', 'inMenu' => true, 'sections' => [
                $this->section([$this->heading($servicesTitle, 'h1'), $this->n('text', ['content' => $this->p('Scopri la nostra offerta. Per informazioni e preventivi contattaci direttamente.')], [], ['styles' => ['desktop' => ['textAlign' => 'center', 'margin' => ['bottom' => 32]]]]),
                    $this->n($sector === 'shop' ? 'business-products' : 'business-services', $sector === 'shop' ? ['layout' => 'cards', 'columns' => 3, 'showPrices' => true, 'showAvailability' => true] : ['layout' => 'cards', 'columns' => 3, 'showPrices' => true, 'showImages' => true])]),
                $this->section([$this->n('faq', ['items' => [
                    ['id' => $this->id(), 'question' => 'Come posso prenotare o chiedere informazioni?', 'answer' => $this->p('Puoi chiamarci, scriverci su WhatsApp o usare il modulo nella pagina Contatti.')],
                    ['id' => $this->id(), 'question' => 'Quali metodi di pagamento accettate?', 'answer' => $this->p('Modifica questa risposta con i metodi di pagamento accettati dalla tua attivita\'.')],
                ], 'emitSchemaOrg' => true])], ['background' => ['color' => 'token:surface']]),
            ]],
            ['id' => $ids['gallery'], 'slug' => '/galleria', 'title' => 'Galleria', 'type' => 'gallery', 'status' => 'published', 'inMenu' => true, 'sections' => [
                $this->section([$this->heading('Galleria', 'h1'), $this->n('business-gallery', ['limit' => 24, 'layout' => 'masonry', 'columns' => 3, 'lightbox' => true])]),
            ]],
            ['id' => $ids['contacts'], 'slug' => '/contatti', 'title' => 'Contatti', 'type' => 'contacts', 'status' => 'published', 'inMenu' => true, 'sections' => [
                $this->section([$this->heading('Contatti', 'h1'), $this->row([[6, [
                    $this->n('business-contacts', ['fields' => ['phone', 'mobile', 'whatsapp', 'email'], 'layout' => 'list', 'showIcons' => true]),
                    $this->n('business-address', ['format' => 'multi-line', 'showDirectionsLink' => true]),
                    $this->n('business-opening-hours', ['layout' => 'table', 'highlightToday' => true, 'showOpenNowBadge' => true, 'includeSpecialHours' => true]),
                ]], [6, [
                    $this->n('heading', ['text' => 'Scrivici', 'level' => 'h3']),
                    $this->n('contact-form', ['fields' => [
                        ['id' => 'nome', 'type' => 'text', 'label' => 'Nome e cognome', 'required' => true, 'maxLength' => 100],
                        ['id' => 'email', 'type' => 'email', 'label' => 'Email', 'required' => true],
                        ['id' => 'telefono', 'type' => 'tel', 'label' => 'Telefono', 'required' => false],
                        ['id' => 'messaggio', 'type' => 'textarea', 'label' => 'Messaggio', 'required' => true, 'maxLength' => 2000],
                    ], 'submitLabel' => 'Invia richiesta', 'successMessage' => 'Grazie! Ti risponderemo al piu\' presto.', 'recipient' => 'business-primary-email', 'privacyConsent' => true, 'captcha' => false]),
                ]]])]),
                $this->n('section', ['fullWidth' => true], [$this->n('business-map', ['zoom' => 15, 'height' => 380, 'showDirectionsButton' => false])], ['styles' => ['desktop' => ['padding' => ['top' => 0, 'bottom' => 0, 'left' => 0, 'right' => 0]]]]),
            ]],
        ];

        return [
            'code' => $code,
            'name' => $name,
            'sector' => $sector,
            'premium' => $premium,
            'description' => 'Template '.$name.': home con presentazione, '.mb_strtolower($servicesTitle).', galleria, recensioni e contatti con modulo e mappa. Tutti i dati arrivano dalla scheda dell\'attivita\'.',
            'theme' => [
                'colors' => ['primary' => $primary, 'secondary' => $secondary, 'accent' => $accent, 'background' => $bg, 'surface' => '#FFFFFF', 'text' => $text, 'muted' => '#6B7280'],
                'typography' => ['headingFont' => $hf, 'bodyFont' => $bf, 'baseSize' => 16, 'scale' => 1.25],
                'radius' => $radius, 'spacing' => 'normal', 'buttonStyle' => $btn, 'mode' => 'light',
            ],
            'settings' => ['language' => 'it', 'cookieBanner' => true, 'headerNodeId' => $header['id'], 'footerNodeId' => $footer['id'], 'showPlatformBadge' => true],
            'pages' => $pages,
        ];
    }

    public function all(): array
    {
        return array_map(fn ($c) => $this->build($c), array_keys(self::SECTORS));
    }

    /** Converte stdClass vuoti (props {}) in array per l'uso lato PHP mantenendo la forma JSON. */
    public static function normalize(array $doc): array
    {
        return json_decode(json_encode($doc), true);
    }
}

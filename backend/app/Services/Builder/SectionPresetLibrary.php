<?php

namespace App\Services\Builder;

/**
 * Catalogo sezioni pronte per l'editor: alberi di nodi validi (schema v1),
 * con ID rigenerati a ogni richiesta.
 */
class SectionPresetLibrary
{
    private int $seq = 0;

    /** @return list<array{id:string,group:string,title:string,description:string,thumb:string,icon:string,tags:list<string>}> */
    public function catalog(): array
    {
        return array_map(fn (array $p) => [
            'id' => $p['id'],
            'group' => $p['group'],
            'title' => $p['title'],
            'description' => $p['description'],
            'thumb' => $p['thumb'],
            'icon' => $p['icon'],
            'tags' => $p['tags'],
        ], $this->defs());
    }

    /** @return array{id:string,group:string,title:string,nodes:list<array>}|null */
    public function build(string $id): ?array
    {
        foreach ($this->defs() as $p) {
            if ($p['id'] !== $id) {
                continue;
            }
            $this->seq = random_int(1000, 999999);
            $node = ($p['build'])();
            $re = Doc::reId(['sections' => [$node]]);

            return [
                'id' => $p['id'],
                'group' => $p['group'],
                'title' => $p['title'],
                'nodes' => $re['sections'],
            ];
        }

        return null;
    }

    /** @return list<array<string,mixed>> */
    private function defs(): array
    {
        return [
            // —— Hero ——
            [
                'id' => 'hero-center-cover',
                'group' => 'Hero',
                'title' => 'Hero centrato',
                'description' => 'Titolo, sottotitolo e due CTA su sfondo scuro',
                'thumb' => 'hero-center',
                'icon' => 'sparkles',
                'tags' => ['locale', 'home'],
                'build' => fn () => $this->n('hero', [
                    'title' => 'Benvenuti',
                    'subtitle' => 'La tua attivita\', raccontata al meglio',
                    'height' => 'lg',
                    'align' => 'center',
                    'showLogo' => false,
                    'background' => ['overlayOpacity' => 0.55, 'color' => 'token:secondary'],
                    'primaryButton' => ['label' => 'Contattaci', 'link' => ['kind' => 'business', 'businessAction' => 'call'], 'variant' => 'primary'],
                    'secondaryButton' => ['label' => 'WhatsApp', 'link' => ['kind' => 'business', 'businessAction' => 'whatsapp'], 'variant' => 'outline'],
                ], [], ['bindings' => ['title' => ['source' => 'business.name']], 'label' => 'Hero centrato']),
            ],
            [
                'id' => 'hero-split',
                'group' => 'Hero',
                'title' => 'Hero split',
                'description' => 'Testo a sinistra e info attivita\' a destra',
                'thumb' => 'hero-split',
                'icon' => 'layout-grid',
                'tags' => ['locale', 'home'],
                'build' => fn () => $this->section([
                    $this->row([
                        [7, [
                            $this->n('heading', ['text' => 'Benvenuti', 'level' => 'h1'], [], ['bindings' => ['text' => ['source' => 'business.name']]]),
                            $this->n('business-description', ['variant' => 'short', 'maxLength' => 220]),
                            $this->n('button', ['label' => 'Chiama ora', 'link' => ['kind' => 'business', 'businessAction' => 'call'], 'variant' => 'primary', 'size' => 'lg']),
                        ]],
                        [5, [
                            $this->n('business-info', ['fields' => ['phone', 'address', 'hours'], 'layout' => 'stacked'], [], [
                                'styles' => ['desktop' => [
                                    'padding' => ['top' => 24, 'right' => 24, 'bottom' => 24, 'left' => 24],
                                    'backgroundColor' => 'token:surface',
                                    'border' => ['radius' => 16],
                                    'shadow' => 'md',
                                ]],
                            ]),
                        ]],
                    ], 28),
                ], [], 'Hero split'),
            ],
            [
                'id' => 'hero-minimal',
                'group' => 'Hero',
                'title' => 'Hero minimal',
                'description' => 'Titolo chiaro e una sola CTA',
                'thumb' => 'hero-minimal',
                'icon' => 'sparkles',
                'tags' => ['locale', 'home'],
                'build' => fn () => $this->n('hero', [
                    'title' => 'Benvenuti',
                    'subtitle' => 'Qualita\' e cortesia, ogni giorno',
                    'height' => 'md',
                    'align' => 'left',
                    'showLogo' => true,
                    'background' => ['color' => 'token:background', 'overlayOpacity' => 0],
                    'primaryButton' => ['label' => 'Scopri i servizi', 'link' => ['kind' => 'anchor', 'anchor' => 'servizi'], 'variant' => 'primary'],
                ], [], ['bindings' => ['title' => ['source' => 'business.name']], 'label' => 'Hero minimal']),
            ],

            // —— Servizi ——
            [
                'id' => 'services-cards',
                'group' => 'Servizi',
                'title' => 'Servizi a card',
                'description' => 'Griglia a 3 colonne con prezzi',
                'thumb' => 'services-cards',
                'icon' => 'layout-grid',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('I nostri servizi'),
                    $this->n('business-services', ['layout' => 'cards', 'columns' => 3, 'limit' => 6, 'showPrices' => true, 'showImages' => true]),
                ], ['anchor' => 'servizi', 'background' => ['color' => 'token:surface']], 'Servizi a card'),
            ],
            [
                'id' => 'services-list',
                'group' => 'Servizi',
                'title' => 'Listino',
                'description' => 'Elenco servizi con prezzi in evidenza',
                'thumb' => 'services-list',
                'icon' => 'layers',
                'tags' => ['locale', 'menu'],
                'build' => fn () => $this->section([
                    $this->heading('Listino'),
                    $this->n('business-services', ['layout' => 'list', 'limit' => 12, 'showPrices' => true]),
                ], ['anchor' => 'servizi'], 'Listino'),
            ],
            [
                'id' => 'services-two-col',
                'group' => 'Servizi',
                'title' => 'Servizi 2 colonne',
                'description' => 'Card piu\' ampie, due per riga',
                'thumb' => 'services-two',
                'icon' => 'layout-grid',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Cosa offriamo'),
                    $this->n('business-services', ['layout' => 'cards', 'columns' => 2, 'limit' => 6, 'showPrices' => true, 'showImages' => true]),
                ], ['anchor' => 'servizi', 'background' => ['color' => 'token:surface']], 'Servizi 2 col'),
            ],

            // —— Galleria ——
            [
                'id' => 'gallery-grid',
                'group' => 'Galleria',
                'title' => 'Galleria griglia',
                'description' => 'Foto in griglia 3 colonne con lightbox',
                'thumb' => 'gallery-grid',
                'icon' => 'images',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Galleria'),
                    $this->n('business-gallery', ['limit' => 9, 'layout' => 'grid', 'columns' => 3, 'lightbox' => true]),
                ], ['anchor' => 'galleria'], 'Galleria griglia'),
            ],
            [
                'id' => 'gallery-masonry',
                'group' => 'Galleria',
                'title' => 'Galleria masonry',
                'description' => 'Layout irregolare, impatto visivo',
                'thumb' => 'gallery-masonry',
                'icon' => 'layout-dashboard',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('I nostri scatti'),
                    $this->n('business-gallery', ['limit' => 12, 'layout' => 'masonry', 'columns' => 3, 'lightbox' => true]),
                ], ['anchor' => 'galleria', 'background' => ['color' => 'token:surface']], 'Galleria masonry'),
            ],

            // —— Recensioni ——
            [
                'id' => 'reviews-grid',
                'group' => 'Recensioni',
                'title' => 'Recensioni griglia',
                'description' => 'Tre recensioni con media voto',
                'thumb' => 'reviews-grid',
                'icon' => 'star',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Dicono di noi'),
                    $this->n('business-reviews', ['limit' => 3, 'layout' => 'grid', 'showAverage' => true, 'showReplies' => true, 'sort' => 'best']),
                ], ['anchor' => 'recensioni'], 'Recensioni griglia'),
            ],
            [
                'id' => 'reviews-list',
                'group' => 'Recensioni',
                'title' => 'Recensioni elenco',
                'description' => 'Lista verticale con risposte',
                'thumb' => 'reviews-list',
                'icon' => 'message-circle',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Cosa dicono i clienti'),
                    $this->n('business-reviews', ['limit' => 5, 'layout' => 'list', 'showAverage' => true, 'showReplies' => true, 'sort' => 'recent']),
                ], ['anchor' => 'recensioni', 'background' => ['color' => 'token:surface']], 'Recensioni elenco'),
            ],

            // —— FAQ ——
            [
                'id' => 'faq-classic',
                'group' => 'FAQ',
                'title' => 'FAQ classica',
                'description' => 'Accordion con domande tipiche',
                'thumb' => 'faq-classic',
                'icon' => 'message-circle',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Domande frequenti'),
                    $this->n('faq', [
                        'emitSchemaOrg' => true,
                        'items' => [
                            ['id' => $this->id(), 'question' => 'Come posso prenotare o chiedere informazioni?', 'answer' => $this->p('Puoi chiamarci, scriverci su WhatsApp o usare il modulo Contatti.')],
                            ['id' => $this->id(), 'question' => 'Quali orari rispettate?', 'answer' => $this->p('Consulta la sezione Orari in questa pagina oppure chiamaci per conferma.')],
                            ['id' => $this->id(), 'question' => 'Quali metodi di pagamento accettate?', 'answer' => $this->p('Modifica questa risposta con i metodi di pagamento della tua attivita\'.')],
                        ],
                    ]),
                ], ['anchor' => 'faq'], 'FAQ'),
            ],
            [
                'id' => 'faq-surface',
                'group' => 'FAQ',
                'title' => 'FAQ su banda',
                'description' => 'Stessa FAQ su sfondo soft',
                'thumb' => 'faq-surface',
                'icon' => 'message-circle',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Hai dubbi?'),
                    $this->n('faq', [
                        'emitSchemaOrg' => true,
                        'items' => [
                            ['id' => $this->id(), 'question' => 'Dove vi trovate?', 'answer' => $this->p('Trovi indirizzo e mappa nella sezione Contatti.')],
                            ['id' => $this->id(), 'question' => 'Fate preventivi?', 'answer' => $this->p('Si\', contattaci e ti rispondiamo al piu\' presto.')],
                        ],
                    ]),
                ], ['anchor' => 'faq', 'background' => ['color' => 'token:surface']], 'FAQ banda'),
            ],

            // —— Contatti ——
            [
                'id' => 'contacts-split',
                'group' => 'Contatti',
                'title' => 'Contatti + form',
                'description' => 'Info a sinistra, modulo a destra',
                'thumb' => 'contacts-split',
                'icon' => 'mail',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Contatti'),
                    $this->row([
                        [5, [
                            $this->n('business-contacts', ['fields' => ['phone', 'mobile', 'whatsapp', 'email'], 'layout' => 'list', 'showIcons' => true]),
                            $this->n('business-address', ['format' => 'multi-line', 'showDirectionsLink' => true]),
                        ]],
                        [7, [
                            $this->n('contact-form', [
                                'fields' => [
                                    ['id' => 'nome', 'type' => 'text', 'label' => 'Nome', 'required' => true],
                                    ['id' => 'email', 'type' => 'email', 'label' => 'Email', 'required' => true],
                                    ['id' => 'messaggio', 'type' => 'textarea', 'label' => 'Messaggio', 'required' => true],
                                ],
                                'submitLabel' => 'Invia messaggio',
                                'successMessage' => 'Messaggio inviato: ti rispondiamo al piu\' presto.',
                                'privacyConsent' => true,
                            ]),
                        ]],
                    ], 32),
                ], ['anchor' => 'contatti'], 'Contatti + form'),
            ],
            [
                'id' => 'contacts-map',
                'group' => 'Contatti',
                'title' => 'Mappa + CTA',
                'description' => 'Mappa e pulsanti chiama / indicazioni',
                'thumb' => 'contacts-map',
                'icon' => 'map',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Dove siamo'),
                    $this->n('business-map', ['zoom' => 15, 'showDirectionsButton' => true], [], [
                        'styles' => ['desktop' => ['margin' => ['bottom' => 24]]],
                    ]),
                    $this->row([
                        [6, [$this->n('business-cta', ['action' => 'call', 'label' => 'Chiama ora', 'variant' => 'primary', 'size' => 'lg'])]],
                        [6, [$this->n('business-cta', ['action' => 'directions', 'label' => 'Indicazioni', 'variant' => 'outline', 'size' => 'lg'])]],
                    ], 16),
                ], ['anchor' => 'contatti', 'background' => ['color' => 'token:surface']], 'Mappa + CTA'),
            ],
            [
                'id' => 'contacts-info',
                'group' => 'Contatti',
                'title' => 'Scheda contatti',
                'description' => 'Telefono, indirizzo e orari',
                'thumb' => 'contacts-info',
                'icon' => 'phone',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Restiamo in contatto'),
                    $this->row([
                        [4, [$this->n('business-contacts', ['fields' => ['phone', 'whatsapp', 'email'], 'layout' => 'list', 'showIcons' => true])]],
                        [4, [$this->n('business-address', ['format' => 'multi-line', 'showDirectionsLink' => true])]],
                        [4, [$this->n('business-opening-hours', ['layout' => 'table', 'highlightToday' => true, 'showOpenNowBadge' => true])]],
                    ], 24),
                ], ['anchor' => 'contatti'], 'Scheda contatti'),
            ],

            // —— CTA ——
            [
                'id' => 'cta-accent',
                'group' => 'CTA',
                'title' => 'CTA accent',
                'description' => 'Banda centrata con pulsante azione',
                'thumb' => 'cta-accent',
                'icon' => 'zap',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->n('call-to-action', [
                        'title' => 'Hai domande?',
                        'text' => 'Contattaci: ti rispondiamo al piu\' presto.',
                        'button' => ['label' => 'Chiama ora', 'link' => ['kind' => 'business', 'businessAction' => 'call'], 'variant' => 'primary'],
                        'align' => 'center',
                    ]),
                ], ['background' => ['color' => 'token:accent']], 'CTA accent'),
            ],
            [
                'id' => 'cta-card',
                'group' => 'CTA',
                'title' => 'CTA card',
                'description' => 'Card su superficie chiara',
                'thumb' => 'cta-card',
                'icon' => 'send',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->n('call-to-action', [
                        'title' => 'Prenota o chiedi info',
                        'text' => 'Siamo a disposizione dal lunedi\' al sabato.',
                        'button' => ['label' => 'WhatsApp', 'link' => ['kind' => 'business', 'businessAction' => 'whatsapp'], 'variant' => 'primary'],
                        'align' => 'center',
                    ], [], [
                        'styles' => ['desktop' => [
                            'padding' => ['top' => 40, 'right' => 32, 'bottom' => 40, 'left' => 32],
                            'backgroundColor' => 'token:surface',
                            'border' => ['radius' => 20],
                            'shadow' => 'lg',
                        ]],
                    ]),
                ], [], 'CTA card'),
            ],
            [
                'id' => 'cta-dark',
                'group' => 'CTA',
                'title' => 'CTA scura',
                'description' => 'Full-bleed su colore secondario',
                'thumb' => 'cta-dark',
                'icon' => 'zap',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->n('call-to-action', [
                        'title' => 'Vieni a trovarci',
                        'text' => 'Apri la mappa e raggiungi la nostra sede in pochi tap.',
                        'button' => ['label' => 'Indicazioni', 'link' => ['kind' => 'business', 'businessAction' => 'directions'], 'variant' => 'secondary'],
                        'align' => 'center',
                    ]),
                ], ['fullWidth' => true, 'background' => ['color' => 'token:secondary']], 'CTA scura'),
            ],

            // —— Orari ——
            [
                'id' => 'hours-table',
                'group' => 'Orari',
                'title' => 'Orari tabella',
                'description' => 'Tabella con oggi in evidenza',
                'thumb' => 'hours-table',
                'icon' => 'clock',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Orari di apertura'),
                    $this->n('business-opening-hours', [
                        'layout' => 'table',
                        'highlightToday' => true,
                        'showOpenNowBadge' => true,
                        'includeSpecialHours' => true,
                    ]),
                ], ['anchor' => 'orari'], 'Orari tabella'),
            ],
            [
                'id' => 'hours-cards',
                'group' => 'Orari',
                'title' => 'Orari + contatti',
                'description' => 'Orari affiancati ai contatti rapidi',
                'thumb' => 'hours-cards',
                'icon' => 'clock',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Quando siamo aperti'),
                    $this->row([
                        [7, [$this->n('business-opening-hours', ['layout' => 'table', 'highlightToday' => true, 'showOpenNowBadge' => true])]],
                        [5, [
                            $this->n('business-contacts', ['fields' => ['phone', 'whatsapp'], 'layout' => 'list', 'showIcons' => true], [], [
                                'styles' => ['desktop' => [
                                    'padding' => ['top' => 20, 'right' => 20, 'bottom' => 20, 'left' => 20],
                                    'backgroundColor' => 'token:surface',
                                    'border' => ['radius' => 14],
                                    'shadow' => 'sm',
                                ]],
                            ]),
                        ]],
                    ], 28),
                ], ['anchor' => 'orari', 'background' => ['color' => 'token:surface']], 'Orari + contatti'),
            ],

            // —— Team (card statiche modificabili) ——
            [
                'id' => 'team-cards',
                'group' => 'Team',
                'title' => 'Team a card',
                'description' => 'Tre card editabili per presentare lo staff',
                'thumb' => 'team-cards',
                'icon' => 'users',
                'tags' => ['locale'],
                'build' => fn () => $this->section([
                    $this->heading('Il nostro team'),
                    $this->row([
                        [4, [$this->n('card', ['title' => 'Nome Cognome', 'body' => $this->p('Ruolo · breve presentazione. Modifica questo testo.'), 'layout' => 'vertical'])]],
                        [4, [$this->n('card', ['title' => 'Nome Cognome', 'body' => $this->p('Ruolo · breve presentazione. Modifica questo testo.'), 'layout' => 'vertical'])]],
                        [4, [$this->n('card', ['title' => 'Nome Cognome', 'body' => $this->p('Ruolo · breve presentazione. Modifica questo testo.'), 'layout' => 'vertical'])]],
                    ], 24),
                ], ['anchor' => 'team'], 'Team'),
            ],
        ];
    }

    private function id(): string
    {
        return 'n_p'.str_pad(base_convert((string) (++$this->seq), 10, 36), 7, '0', STR_PAD_LEFT);
    }

    private function n(string $type, array $props = [], array $children = [], array $extra = []): array
    {
        $node = ['id' => $this->id(), 'type' => $type, 'props' => $props ?: new \stdClass()];
        if ($children) {
            $node['children'] = $children;
        }

        return array_merge($node, $extra);
    }

    private function p(string $text): array
    {
        return ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]]]];
    }

    private function section(array $children, array $props = [], ?string $label = null): array
    {
        $extra = $label ? ['label' => $label] : [];

        return $this->n('section', $props, [$this->n('container', ['maxWidth' => 'lg'], $children)], $extra);
    }

    private function heading(string $text, string $level = 'h2'): array
    {
        return $this->n('heading', ['text' => $text, 'level' => $level], [], [
            'styles' => ['desktop' => ['textAlign' => 'center', 'margin' => ['bottom' => 28]]],
        ]);
    }

    /** @param list<array{0:int,1:list<array>}> $cols */
    private function row(array $cols, int $gap = 32): array
    {
        return $this->n('row', ['gap' => $gap, 'align' => 'start'], array_map(
            fn ($c) => $this->n('column', [
                'span' => [
                    'desktop' => $c[0],
                    'tablet' => $c[0] > 6 ? 12 : 6,
                    'mobile' => 12,
                ],
            ], $c[1]),
            $cols
        ));
    }
}

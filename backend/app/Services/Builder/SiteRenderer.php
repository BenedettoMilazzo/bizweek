<?php

namespace App\Services\Builder;

/**
 * Renderer UNICO dei siti del Website Builder: la stessa classe produce l'anteprima (bozza firmata)
 * e il sito pubblicato (snapshot di website_versions). Input: documento JSON validato + read model
 * dell'attivita'. Output: HTML statico con CSS generato dal tema. Nessun HTML arbitrario dell'utente:
 * ogni testo e' escapato, i link sono limitati a http(s)/tel/mailto/wa.me/pagine/ancore.
 */
class SiteRenderer
{
    use RendererComponents;

    private array $doc;
    private array $biz;
    private string $basePath;
    private array $css = [];
    private array $pagesById = [];
    private string $formAction = '';
    private string $faqLd = '';

    public const DAYS = [1 => 'Lunedi\'', 2 => 'Martedi\'', 3 => 'Mercoledi\'', 4 => 'Giovedi\'', 5 => 'Venerdi\'', 6 => 'Sabato', 7 => 'Domenica'];

    private array $events = ['call' => 'phone_click', 'whatsapp' => 'whatsapp_click', 'email' => 'email_click', 'directions' => 'directions_click', 'website' => 'website_click', 'share' => 'share_click'];

    /**
     * @param array $doc documento sito (schema builder v1)
     * @param array $business read model (BusinessReadModel::for)
     * @param string $path percorso pagina richiesto ("/", "/servizi")
     * @param array $opts basePath (prefisso link), mode (live|preview), formAction, eventUrl, canonicalBase
     * @return array{status:int, html:string, page:?array}
     */
    public function render(array $doc, array $business, string $path = '/', array $opts = []): array
    {
        $this->doc = $doc;
        $this->biz = $business;
        $this->basePath = rtrim($opts['basePath'] ?? '', '/');
        $this->css = [];
        $this->faqLd = '';
        $this->pagesById = [];
        $this->formAction = $opts['formAction'] ?? '';
        foreach ($doc['pages'] as $p) {
            $this->pagesById[$p['id']] = $p;
        }
        $path = '/'.trim($path, '/');
        $page = collect($doc['pages'])->first(fn ($p) => $p['slug'] === $path && ($p['status'] ?? 'published') !== 'hidden');
        $status = 200;
        if (! $page) {
            $status = 404;
            $page = ['id' => 'n_notfound0', 'slug' => $path, 'title' => 'Pagina non trovata', 'type' => 'custom', 'sections' => [
                ['id' => 'n_nf000001', 'type' => 'section', 'props' => ['minHeight' => '50vh', 'verticalAlign' => 'center'], 'children' => [
                    ['id' => 'n_nf000002', 'type' => 'heading', 'props' => ['text' => 'Pagina non trovata', 'level' => 'h1']],
                    ['id' => 'n_nf000003', 'type' => 'button', 'props' => ['label' => 'Torna alla home', 'link' => ['kind' => 'page', 'pageId' => $doc['pages'][0]['id'] ?? 'n_x'], 'variant' => 'primary']],
                ]],
            ]];
        }

        $sections = $page['sections'];
        $settings = $doc['settings'] ?? [];
        // header/footer globali: se definiti in un'altra pagina vengono riusati su tutte le pagine
        $global = fn ($id) => $id ? collect($doc['pages'])->flatMap(fn ($p) => $p['sections'])->first(fn ($n) => $n['id'] === $id) : null;
        $header = $global($settings['headerNodeId'] ?? null);
        $footer = $global($settings['footerNodeId'] ?? null);
        $ids = array_column($sections, 'id');
        if ($header && ! in_array($header['id'], $ids, true)) { array_unshift($sections, $header); }
        if ($footer && ! in_array($footer['id'], $ids, true)) { $sections[] = $footer; }

        $body = '';
        foreach ($sections as $node) {
            $body .= $this->node($node);
        }
        // badge piattaforma: rimovibile solo con la funzionalita' branding.remove (piano PRO)
        $canRemove = (bool) ($business['plan_features']['branding_remove'] ?? false);
        if (($settings['showPlatformBadge'] ?? true) || ! $canRemove) {
            $cfg = app(\App\Services\Settings\SettingsService::class); // testo e link da Impostazioni > Siti e domini
            $body .= '<a class="ins-badge" href="'.e($cfg->get('sites.badge_url')).'" rel="nofollow noopener" target="_blank">'.e($cfg->get('sites.badge_text')).'</a>';
        }
        if (($opts['mode'] ?? '') === 'preview') {
            $body = '<div class="ins-preview-bar">Anteprima bozza - non visibile al pubblico</div>'.$body;
            // ponte con l'editor: click su un nodo -> selezione nel builder; evidenziazione del nodo selezionato
            $body .= '<style>.ins-sel{outline:2px solid #2D46E6!important;outline-offset:-2px}[id^="n_"]:hover{outline:1px dashed rgba(45,70,230,.6);outline-offset:-1px}</style>'
                .'<script>(function(){if(window.parent===window)return;'
                .'document.addEventListener("click",function(e){var el=e.target.closest("[id^=n_]");if(!el)return;if(!e.altKey){e.preventDefault();e.stopPropagation();}window.parent.postMessage({type:"ins-select",id:el.id},"*");},true);'
                .'window.addEventListener("message",function(e){var d=e.data||{};if(d.type!=="ins-highlight")return;document.querySelectorAll(".ins-sel").forEach(function(x){x.classList.remove("ins-sel")});var el=d.id&&document.getElementById(d.id);if(el){el.classList.add("ins-sel");el.scrollIntoView({block:"nearest",behavior:"smooth"});}});'
                .'})();</script>';
        }
        if (! empty($opts['eventUrl'])) {
            $body .= '<script>window.INS_EV='.json_encode($opts['eventUrl'], JSON_UNESCAPED_SLASHES | JSON_HEX_TAG).';</script>';
        }
        return ['status' => $status, 'page' => $page, 'html' => $this->document($page, $body, $opts)];
    }

    private function document(array $page, string $body, array $opts): string
    {
        $t = $this->doc['theme'];
        $seo = $page['seo'] ?? [];
        $title = $seo['title'] ?? ($page['title'].' | '.$this->biz['name']);
        $desc = $seo['description'] ?? ($this->biz['short_description'] ?? '');
        $lang = $this->doc['settings']['language'] ?? 'it';
        $fonts = array_unique([$t['typography']['headingFont'], $t['typography']['bodyFont']]);
        $fontUrl = 'https://fonts.googleapis.com/css2?'.implode('&', array_map(fn ($f) => 'family='.str_replace(' ', '+', $f).':wght@400;500;600;700;800', $fonts)).'&display=swap';
        $noindex = ($seo['noindex'] ?? false) || ($opts['mode'] ?? '') === 'preview';
        $canonical = isset($opts['canonicalBase']) ? rtrim($opts['canonicalBase'], '/').($seo['canonicalPath'] ?? $page['slug']) : null;
        $ld = $this->biz['json_ld'] ?? null;
        $ga = $this->doc['settings']['analytics']['ga4MeasurementId'] ?? null;
        $cookie = (bool) ($this->doc['settings']['cookieBanner'] ?? true);
        $og = $this->mediaUrl($seo['ogImage'] ?? null) ?? $this->biz['cover'];
        $fav = $this->mediaUrl($this->doc['settings']['favicon'] ?? null) ?? $this->biz['logo'];
        $bodyHtml = $body; // i componenti FAQ popolano $this->faqLd durante il render del body
        $head = '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            .'<title>'.$this->e($title).'</title><meta name="description" content="'.$this->e($desc).'">'
            .($noindex ? '<meta name="robots" content="noindex,nofollow">' : '')
            .($canonical ? '<link rel="canonical" href="'.$this->e($canonical).'">' : '')
            .'<meta property="og:type" content="website"><meta property="og:title" content="'.$this->e($title).'"><meta property="og:description" content="'.$this->e($desc).'">'
            .($og ? '<meta property="og:image" content="'.$this->e($og).'">' : '')
            .'<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="'.$this->e($fontUrl).'">'
            .($fav ? '<link rel="icon" href="'.$this->e($fav).'">' : '')
            .'<style>'.$this->baseCss().implode('', $this->css).'</style>'
            .($ld ? '<script type="application/ld+json">'.json_encode($ld, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG).'</script>' : '')
            .$this->faqLd;
        $cookieHtml = $cookie ? '<div class="ins-cookie" hidden><span>Questo sito usa cookie tecnici'.($ga ? ' e, previo consenso, statistici' : '').'.</span><button type="button" data-cookie="ok">Ok</button>'.($ga ? '<button type="button" data-cookie="no">Rifiuta</button>' : '').'</div>' : '';
        return '<!doctype html><html lang="'.$this->e($lang).'"><head>'.$head.'</head><body>'.$bodyHtml.$cookieHtml.'<script>'.$this->runtimeJs($ga).'</script></body></html>';
    }

    private function baseCss(): string
    {
        $t = $this->doc['theme'];
        $c = $t['colors'];
        $radius = ['none' => '0', 'sm' => '4px', 'md' => '8px', 'lg' => '14px', 'xl' => '22px', 'full' => '999px'][$t['radius'] ?? 'md'];
        $space = ['compact' => '48px', 'normal' => '80px', 'relaxed' => '112px'][$t['spacing'] ?? 'normal'];
        $dark = ($t['mode'] ?? 'light') === 'dark';
        $vars = sprintf(':root{--c-primary:%s;--c-secondary:%s;--c-accent:%s;--c-bg:%s;--c-surface:%s;--c-text:%s;--c-muted:%s;--radius:%s;--space:%s;--f-head:"%s",system-ui,sans-serif;--f-body:"%s",system-ui,sans-serif;--fs:%dpx;--scale:%s}',
            $c['primary'], $c['secondary'] ?? $c['primary'], $c['accent'] ?? $c['primary'], $c['background'], $c['surface'] ?? ($dark ? '#1c1c1c' : '#ffffff'), $c['text'], $c['muted'] ?? '#6b7280',
            $radius, $space, $t['typography']['headingFont'], $t['typography']['bodyFont'], (int) ($t['typography']['baseSize'] ?? 16), (float) ($t['typography']['scale'] ?? 1.25));
        $btn = match ($t['buttonStyle'] ?? 'solid') {
            'outline' => '.ins-btn-primary{background:transparent;color:var(--c-primary);border:2px solid var(--c-primary)}',
            'soft' => '.ins-btn-primary{background:rgba(0,0,0,.06);color:var(--c-primary);border:2px solid transparent}',
            default => '.ins-btn-primary{background:var(--c-primary);color:#fff;border:2px solid var(--c-primary)}',
        };
        static $css = null;
        $css ??= file_get_contents(resource_path('builder/site.css'));
        return $vars.$css.$btn;
    }

    private function runtimeJs(?string $ga): string
    {
        static $js = null;
        $js ??= file_get_contents(resource_path('builder/site.js'));
        $gaJs = $ga && preg_match('/^G-[A-Z0-9]{4,20}$/', $ga)
            ? 'window.insGa=function(){var s=document.createElement("script");s.async=1;s.src="https://www.googletagmanager.com/gtag/js?id='.$ga.'";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];function g(){dataLayer.push(arguments)}g("js",new Date());g("config","'.$ga.'",{anonymize_ip:true});};'
            : '';
        return $gaJs.$js;
    }

    // ------------------------------------------------------------------ infrastruttura nodi
    private function node(array $n): string
    {
        if (! empty($n['hidden'])) {
            return '';
        }
        $method = 'c'.str_replace(' ', '', ucwords(str_replace('-', ' ', $n['type'])));
        if (! method_exists($this, $method)) {
            return '';
        }
        $this->styles($n);
        return $this->$method($n, $n['props'] ?? []);
    }

    private function attrs(array $n, string $class, string $extra = ''): string
    {
        $vis = $n['visibility'] ?? [];
        foreach (['desktop' => 'hide-d', 'tablet' => 'hide-t', 'mobile' => 'hide-m'] as $bp => $cls) {
            if (($vis[$bp] ?? true) === false) { $class .= ' '.$cls; }
        }
        return ' id="'.$this->e($n['id']).'" class="'.trim($class).'"'.$extra;
    }

    private function children(array $n): string
    {
        return implode('', array_map(fn ($c) => $this->node($c), $n['children'] ?? []));
    }

    private function styles(array $n): void
    {
        $bps = ['desktop' => null, 'tablet' => '(max-width:1023px)', 'mobile' => '(max-width:767px)'];
        foreach ($bps as $bp => $mq) {
            $s = $n['styles'][$bp] ?? null;
            if (! $s) { continue; }
            $rules = [];
            foreach (['margin', 'padding'] as $box) {
                foreach (($s[$box] ?? []) as $side => $v) { $rules[] = "$box-$side:".(int) $v.'px'; }
            }
            if (isset($s['textAlign'])) { $rules[] = 'text-align:'.$s['textAlign']; }
            if (isset($s['color'])) { $rules[] = 'color:'.$this->color($s['color']); }
            if (isset($s['backgroundColor'])) { $rules[] = 'background-color:'.$this->color($s['backgroundColor']); }
            if ($ty = $s['typography'] ?? null) {
                if (isset($ty['font'])) { $rules[] = 'font-family:var(--f-'.($ty['font'] === 'heading' ? 'head' : 'body').')'; }
                if (isset($ty['size'])) { $rules[] = 'font-size:'.(int) $ty['size'].'px'; }
                if (isset($ty['weight'])) { $rules[] = 'font-weight:'.(int) $ty['weight']; }
                if (isset($ty['lineHeight'])) { $rules[] = 'line-height:'.(float) $ty['lineHeight']; }
                if (isset($ty['letterSpacing'])) { $rules[] = 'letter-spacing:'.(float) $ty['letterSpacing'].'px'; }
                if (isset($ty['transform'])) { $rules[] = 'text-transform:'.$ty['transform']; }
            }
            if ($b = $s['border'] ?? null) {
                if (isset($b['width'])) { $rules[] = 'border-width:'.(int) $b['width'].'px'; }
                if (isset($b['style'])) { $rules[] = 'border-style:'.$b['style']; }
                if (isset($b['color'])) { $rules[] = 'border-color:'.$this->color($b['color']); }
                if (isset($b['radius'])) { $rules[] = 'border-radius:'.(int) $b['radius'].'px'; }
            }
            if (isset($s['shadow']) && $s['shadow'] !== 'none') {
                $rules[] = 'box-shadow:'.(['sm' => '0 1px 3px rgba(0,0,0,.1)', 'md' => '0 4px 12px rgba(0,0,0,.1)', 'lg' => '0 10px 30px rgba(0,0,0,.14)', 'xl' => '0 20px 50px rgba(0,0,0,.18)'][$s['shadow']] ?? 'none');
            }
            if (isset($s['maxWidth'])) { $rules[] = 'max-width:'.(int) $s['maxWidth'].'px;margin-left:auto;margin-right:auto'; }
            if (isset($s['minHeight'])) { $rules[] = 'min-height:'.(int) $s['minHeight'].'px'; }
            if ($rules) {
                $r = '#'.$n['id'].'{'.implode(';', $rules).'}';
                $this->css[] = $mq ? "@media $mq{".$r.'}' : $r;
            }
        }
    }

    private function color(?string $c): string
    {
        if (! $c) { return 'inherit'; }
        if (str_starts_with($c, 'token:')) {
            $t = substr($c, 6);
            return 'var(--c-'.($t === 'background' ? 'bg' : $t).')';
        }
        return preg_match('/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/', $c) ? $c : 'inherit';
    }

    private function e(mixed $s): string
    {
        return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private function mediaUrl(?array $ref): ?string
    {
        if (! $ref || empty($ref['mediaId'])) { return null; }
        $idx = $this->biz['media_index'] ?? [];
        return $idx[$ref['mediaId']]['url'] ?? $idx[(string) $ref['mediaId']]['url'] ?? null;
    }

    private function img(?array $ref, string $class = ''): string
    {
        $url = $this->mediaUrl($ref);
        if (! $url) { return ''; }
        $alt = $ref['alt'] ?? ($this->biz['media_index'][$ref['mediaId']]['alt'] ?? '');
        return '<img src="'.$this->e($url).'" alt="'.$this->e($alt).'" loading="lazy"'.($class ? ' class="'.$class.'"' : '').'>';
    }

    private function bind(array $n, string $prop, mixed $default): mixed
    {
        $b = $n['bindings'][$prop] ?? null;
        if (! $b) { return $default; }
        $v = $this->source($b['source']);
        if ($v === null || $v === '') { return $b['fallback'] ?? $default; }
        return match ($b['format'] ?? 'raw') {
            'uppercase' => mb_strtoupper((string) $v),
            'phone-international' => str_starts_with((string) $v, '+') ? $v : '+39 '.$v,
            'phone-local' => preg_replace('/^\+39\s?/', '', (string) $v),
            default => $v,
        };
    }

    /** Sorgenti di binding: i dati arrivano SEMPRE dal gestionale (read model), mai duplicati nel JSON. */
    /** Imposta il read model senza renderizzare (usato per l'anteprima dei binding nel builder). */
    public function withBusiness(array $business): static
    {
        $this->biz = $business;
        return $this;
    }

    public function source(string $src): mixed
    {
        $b = $this->biz;
        $l = $b['primary_location'] ?? null;
        return match ($src) {
            'business.name' => $b['name'],
            'business.shortDescription' => $b['short_description'],
            'business.description' => $b['description'] ?? $b['short_description'],
            'business.legalName' => $b['legal_name'],
            'business.vatNumber' => $b['vat_number'],
            'business.logo' => $b['logo'],
            'business.cover' => $b['cover'],
            'business.rating' => $b['rating_avg'] ? number_format($b['rating_avg'], 1, ',', '') : null,
            'business.reviewsCount' => (string) $b['reviews_count'],
            'business.primaryCategory' => $b['primary_category']['name'] ?? null,
            'contacts.phone' => $b['contacts']['phone'], 'contacts.mobile' => $b['contacts']['mobile'],
            'contacts.whatsapp' => $b['contacts']['whatsapp'], 'contacts.email' => $b['contacts']['email'], 'contacts.website' => $b['contacts']['website'],
            'location.primary.address' => $l ? trim($l['address'].', '.$l['postal_code'].' '.$l['city'].' ('.$l['province'].')') : null,
            'location.primary.city' => $l['city'] ?? null,
            'location.primary.geo' => $l ? $l['lat'].','.$l['lng'] : null,
            default => null,
        };
    }

    private function href(?array $link): ?array
    {
        if (! $link || empty($link['kind'])) { return null; }
        $newTab = ! empty($link['newTab']);
        $h = match ($link['kind']) {
            'page' => isset($this->pagesById[$link['pageId'] ?? '']) ? ($this->basePath.$this->pagesById[$link['pageId']]['slug']) : null,
            'url' => preg_match('~^https?://~i', $link['url'] ?? '') ? $link['url'] : null,
            'anchor' => '#'.preg_replace('/[^a-z0-9-]/', '', $link['anchor'] ?? ''),
            'phone' => ($link['value'] ?? '') !== '' ? 'tel:'.preg_replace('/[^0-9+]/', '', $link['value']) : null,
            'email' => filter_var($link['value'] ?? '', FILTER_VALIDATE_EMAIL) ? 'mailto:'.$link['value'] : null,
            'whatsapp' => ($link['value'] ?? '') !== '' ? 'https://wa.me/'.preg_replace('/\D/', '', $link['value']) : null,
            'business' => $this->businessAction($link['businessAction'] ?? 'call'),
            default => null,
        };
        if ($h === null) { return null; }
        $ev = $link['kind'] === 'business' ? ($this->events[$link['businessAction'] ?? ''] ?? null) : null;
        return ['href' => $h, 'newTab' => $newTab || $link['kind'] === 'url', 'ev' => $ev];
    }

    private function businessAction(string $a, ?string $msg = null): ?string
    {
        $c = $this->biz['contacts'];
        $l = $this->biz['primary_location'] ?? null;
        $phone = $c['phone'] ?? $c['mobile'] ?? null;
        $wa = $c['whatsapp'] ?? $c['mobile'] ?? null;
        return match ($a) {
            'call' => $phone ? 'tel:'.preg_replace('/[^0-9+]/', '', $phone) : null,
            'whatsapp' => $wa ? 'https://wa.me/'.preg_replace('/\D/', '', str_starts_with($wa, '+') ? $wa : '39'.$wa).($msg ? '?text='.rawurlencode($msg) : '') : null,
            'email' => $c['email'] ? 'mailto:'.$c['email'] : null,
            'directions' => $l ? 'https://www.google.com/maps/dir/?api=1&destination='.$l['lat'].','.$l['lng'] : null,
            'website' => $c['website'] ?? null,
            'share' => 'https://wa.me/?text='.rawurlencode($this->biz['name']),
            default => null,
        };
    }

    private function a(?array $h, string $inner, string $class = '', string $label = ''): string
    {
        if (! $h) { return $class ? '<span class="'.$class.'">'.$inner.'</span>' : $inner; }
        return '<a href="'.$this->e($h['href']).'"'.($class ? ' class="'.$class.'"' : '').($h['newTab'] && str_starts_with($h['href'], 'http') ? ' target="_blank" rel="noopener"' : '')
            .(! empty($h['ev']) ? ' data-ev="'.$h['ev'].'"' : '').($label ? ' aria-label="'.$this->e($label).'"' : '').'>'.$inner.'</a>';
    }

    private function button(?array $btn, string $defaultVariant = 'primary', string $size = 'md', bool $full = false): string
    {
        if (! $btn || empty($btn['label'])) { return ''; }
        $cls = 'ins-btn ins-btn-'.($btn['variant'] ?? $defaultVariant).($size !== 'md' ? ' ins-btn-'.$size : '').($full ? ' ins-btn-full' : '');
        return $this->a($this->href($btn['link'] ?? null), $this->e($btn['label']), $cls);
    }

    private function rich(?array $doc): string
    {
        if (! $doc) { return ''; }
        $out = '';
        $inl = fn ($items) => implode('', array_map(fn ($i) => $this->inline($i), $items ?? []));
        foreach ($doc['content'] ?? [] as $block) {
            $out .= match ($block['type'] ?? '') {
                'paragraph' => '<p>'.$inl($block['content'] ?? []).'</p>',
                'bulletList' => '<ul>'.implode('', array_map(fn ($li) => '<li>'.$inl($li['content'] ?? []).'</li>', $block['items'] ?? [])).'</ul>',
                'orderedList' => '<ol>'.implode('', array_map(fn ($li) => '<li>'.$inl($li['content'] ?? []).'</li>', $block['items'] ?? [])).'</ol>',
                'blockquote' => '<blockquote>'.$inl($block['content'] ?? []).'</blockquote>',
                'heading' => '<h'.max(2, min(6, (int) ($block['level'] ?? 3))).'>'.$inl($block['content'] ?? []).'</h'.max(2, min(6, (int) ($block['level'] ?? 3))).'>',
                default => '',
            };
        }
        return $out;
    }

    private function inline(array $i): string
    {
        if (($i['type'] ?? '') === 'hardBreak') { return '<br>'; }
        $t = nl2br($this->e($i['text'] ?? ''), false);
        foreach ($i['marks'] ?? [] as $m) {
            if (is_string($m)) {
                $t = match ($m) { 'bold' => "<strong>$t</strong>", 'italic' => "<em>$t</em>", 'underline' => "<u>$t</u>", 'strike' => "<s>$t</s>", default => $t };
            } elseif (($m['type'] ?? '') === 'link') {
                $t = $this->a($this->href($m['link'] ?? null), $t);
            }
        }
        return $t;
    }

    private function textDoc(?string $text): array
    {
        return ['type' => 'doc', 'content' => array_map(fn ($p) => ['type' => 'paragraph', 'content' => $p === '' ? [] : [['type' => 'text', 'text' => $p]]], preg_split("/\n{2,}/", (string) $text))];
    }
}

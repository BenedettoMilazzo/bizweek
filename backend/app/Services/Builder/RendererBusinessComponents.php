<?php

namespace App\Services\Builder;

/** Componenti "Aziendali dinamici": leggono i dati dal read model dell'attivita' (fonte unica). */
trait RendererBusinessComponents
{
    private function locationsFor(mixed $ref): array
    {
        $locs = $this->biz['locations'] ?? [];
        if ($ref === 'all') { return $locs; }
        if (is_int($ref)) {
            foreach ($locs as $l) { if ($l['id'] === $ref) { return [$l]; } }
        }
        return array_values(array_filter([$this->biz['primary_location'] ?? null]));
    }

    private function cBusinessLogo(array $n, array $p): string
    {
        if (! $this->biz['logo']) { return ''; }
        $img = '<img src="'.$this->e($this->biz['logo']).'" alt="'.$this->e($this->biz['name']).'" style="max-height:'.(int) ($p['maxHeight'] ?? 64).'px;width:auto">';
        return '<div'.$this->attrs($n, 'ins-blogo').'>'.$this->a($this->href($p['link'] ?? null), $img).'</div>';
    }

    private function cBusinessName(array $n, array $p): string
    {
        $lvl = $p['level'] ?? 'h1';
        $badge = ($p['showVerifiedBadge'] ?? true) && $this->biz['is_verified'] ? '<span class="ins-verified" title="Attivita\' verificata">'.$this->icon('shield-check').'</span>' : '';
        return '<'.$lvl.$this->attrs($n, 'ins-bname').'>'.$this->e($this->biz['name']).$badge.'</'.$lvl.'>';
    }

    private function cBusinessDescription(array $n, array $p): string
    {
        $text = ($p['variant'] ?? 'full') === 'short' ? $this->biz['short_description'] : ($this->biz['description'] ?? $this->biz['short_description']);
        if (! empty($p['maxLength']) && mb_strlen((string) $text) > $p['maxLength']) {
            $text = rtrim(mb_substr($text, 0, $p['maxLength'])).'...';
        }
        return '<div'.$this->attrs($n, 'ins-bdesc').'>'.$this->rich($this->textDoc($text)).'</div>';
    }

    private function cBusinessPhone(array $n, array $p): string
    {
        $type = $p['contactType'] ?? 'phone';
        $v = $this->biz['contacts'][$type] ?? null;
        if (! $v) { return ''; }
        $href = $type === 'whatsapp' ? $this->businessAction('whatsapp') : 'tel:'.preg_replace('/[^0-9+]/', '', $v);
        $icon = ($p['showIcon'] ?? true) ? $this->icon($type === 'whatsapp' ? 'message-circle' : 'phone').' ' : '';
        $cls = ! empty($p['asButton']) ? 'ins-btn ins-btn-primary' : '';
        return '<div'.$this->attrs($n, 'ins-bphone').'>'.$this->a(['href' => $href, 'newTab' => $type === 'whatsapp', 'ev' => $type === 'whatsapp' ? 'whatsapp_click' : 'phone_click'], $icon.$this->e($p['label'] ?? $v), $cls).'</div>';
    }

    private function cBusinessContacts(array $n, array $p): string
    {
        $c = $this->biz['contacts'];
        $loc = is_int($p['locationId'] ?? null) ? ($this->locationsFor($p['locationId'])[0] ?? null) : null;
        $map = ['phone' => ['phone', 'Telefono', 'tel', 'phone_click'], 'mobile' => ['phone', 'Cellulare', 'tel', 'phone_click'], 'whatsapp' => ['message-circle', 'WhatsApp', 'wa', 'whatsapp_click'],
            'email' => ['mail', 'Email', 'mailto', 'email_click'], 'website' => ['globe', 'Sito web', 'url', 'website_click'], 'pec' => ['mail', 'PEC', 'mailto', null]];
        $items = '';
        foreach ($p['fields'] ?? [] as $f) {
            $v = $loc && in_array($f, ['phone', 'email'], true) && ! empty($loc[$f]) ? $loc[$f] : ($c[$f] ?? null);
            if (! $v || ! isset($map[$f])) { continue; }
            [$ic, $label, $scheme, $ev] = $map[$f];
            $href = match ($scheme) { 'wa' => $this->businessAction('whatsapp'), 'tel' => 'tel:'.preg_replace('/[^0-9+]/', '', $v), 'mailto' => 'mailto:'.$v, default => preg_match('~^https?://~', $v) ? $v : null };
            $items .= '<li>'.(($p['showIcons'] ?? true) ? $this->icon($ic) : '').'<span><small class="ins-muted">'.$label.'</small><br>'.$this->a($href ? ['href' => $href, 'newTab' => in_array($f, ['website', 'whatsapp'], true), 'ev' => $ev] : null, $this->e($v)).'</span></li>';
        }
        $layout = $p['layout'] ?? 'list';
        if ($layout === 'inline') { $this->css[] = '#'.$n['id'].' ul{display:flex;flex-wrap:wrap;gap:24px}'; }
        if ($layout === 'cards') { $this->css[] = '#'.$n['id'].' ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}#'.$n['id'].' li{background:var(--c-surface);padding:18px;border-radius:var(--radius);box-shadow:0 1px 3px rgba(0,0,0,.06)}'; }
        return $items ? '<div'.$this->attrs($n, 'ins-bcontacts').'><ul class="ins-list">'.$items.'</ul></div>' : '';
    }

    private function cBusinessAddress(array $n, array $p): string
    {
        $locs = $this->locationsFor($p['locationId'] ?? 'primary');
        if (! $locs) { return ''; }
        $sep = ($p['format'] ?? 'multi-line') === 'single-line' ? ', ' : '<br>';
        $html = '';
        foreach ($locs as $l) {
            $addr = $this->e($l['address']).($l['address_extra'] ? ' '.$this->e($l['address_extra']) : '').$sep.$this->e($l['postal_code'].' '.$l['city'].' ('.$l['province'].')');
            $dir = ($p['showDirectionsLink'] ?? true) ? '<br>'.$this->a(['href' => 'https://www.google.com/maps/dir/?api=1&destination='.$l['lat'].','.$l['lng'], 'newTab' => true, 'ev' => 'directions_click'], $this->icon('navigation').' Indicazioni stradali') : '';
            $html .= '<p>'.(count($locs) > 1 ? '<strong>'.$this->e($l['name']).'</strong><br>' : '').$this->icon('map-pin').' '.$addr.$dir.'</p>';
        }
        return '<address'.$this->attrs($n, 'ins-baddress', ' style="font-style:normal"').'>'.$html.'</address>';
    }

    private function cBusinessOpeningHours(array $n, array $p): string
    {
        $locId = is_int($p['locationId'] ?? null) ? $p['locationId'] : null;
        $hours = collect($this->biz['opening_hours'])->filter(fn ($h) => $h['location_id'] === $locId || $h['location_id'] === null);
        if ($hours->isEmpty()) { return ''; }
        $now = now();
        $today = $now->dayOfWeekIso;
        $hm = $now->format('H:i');
        $openNow = $hours->contains(fn ($h) => $h['weekday'] === $today && ! $h['is_closed'] && $h['opens_at'] <= $hm && $h['closes_at'] > $hm);
        $special = ($p['includeSpecialHours'] ?? true) ? collect($this->biz['special_hours'])->firstWhere('date', $now->toDateString()) : null;
        if ($special) { $openNow = ! $special['is_closed'] && $special['opens_at'] <= $hm && $special['closes_at'] > $hm; }
        $badge = ($p['showOpenNowBadge'] ?? true) ? '<span class="ins-open '.($openNow ? 'yes' : 'no').'">'.($openNow ? 'Aperto ora' : 'Chiuso ora').'</span>' : '';
        $compact = ($p['layout'] ?? 'table') === 'compact';
        $rows = '';
        foreach (self::DAYS as $d => $label) {
            $slots = $hours->where('weekday', $d);
            $txt = $slots->isEmpty() || $slots->first()['is_closed'] ? 'Chiuso' : $slots->sortBy('slot')->map(fn ($s) => $s['opens_at'].' - '.$s['closes_at'])->implode(', ');
            $cls = ($p['highlightToday'] ?? true) && $d === $today ? ' class="today"' : '';
            $rows .= $compact ? '<li'.$cls.'><strong>'.mb_substr($label, 0, 3).'</strong> '.$this->e($txt).'</li>' : '<tr'.$cls.'><td>'.$label.'</td><td style="text-align:right">'.$this->e($txt).'</td></tr>';
        }
        $sp = '';
        if (($p['includeSpecialHours'] ?? true) && $this->biz['special_hours']) {
            $list = $this->biz['special_hours'] instanceof \Illuminate\Support\Collection ? $this->biz['special_hours']->all() : (array) $this->biz['special_hours'];
            $sp = '<p class="ins-muted" style="margin-top:10px;font-size:.9em">'.implode('<br>', array_map(fn ($s) => $this->e(date('d/m', strtotime($s['date'])).': '.($s['is_closed'] ? 'chiuso' : $s['opens_at'].'-'.$s['closes_at']).($s['note'] ? ' ('.$s['note'].')' : '')), array_slice($list, 0, 5))).'</p>';
        }
        $body = $compact ? '<ul class="ins-list">'.$rows.'</ul>' : '<table class="ins-hours">'.$rows.'</table>';
        return '<div'.$this->attrs($n, 'ins-bhours').'>'.$badge.$body.$sp.'</div>';
    }

    private function osmEmbed(float $lat, float $lng, int $zoom): string
    {
        $d = 0.6 / pow(2, max(1, $zoom) - 10);
        return 'https://www.openstreetmap.org/export/embed.html?bbox='.($lng - $d).'%2C'.($lat - $d / 2).'%2C'.($lng + $d).'%2C'.($lat + $d / 2).'&layer=mapnik&marker='.$lat.'%2C'.$lng;
    }

    private function cBusinessMap(array $n, array $p): string
    {
        $l = $this->locationsFor($p['locationId'] ?? 'primary')[0] ?? null;
        if (! $l) { return ''; }
        $btn = ($p['showDirectionsButton'] ?? true) ? '<p style="margin-top:12px">'.$this->a(['href' => 'https://www.google.com/maps/dir/?api=1&destination='.$l['lat'].','.$l['lng'], 'newTab' => true, 'ev' => 'directions_click'], $this->icon('navigation').' Indicazioni', 'ins-btn ins-btn-outline ins-btn-sm').'</p>' : '';
        return '<div'.$this->attrs($n, 'ins-bmap').'><iframe class="ins-map" style="height:'.(int) ($p['height'] ?? 360).'px" loading="lazy" title="Mappa" src="'.$this->e($this->osmEmbed($l['lat'], $l['lng'], (int) ($p['zoom'] ?? 15))).'"></iframe>'.$btn.'</div>';
    }

    private function money(?float $v): string
    {
        return $v === null ? '' : ($v == 0 ? 'Gratis' : '€ '.number_format($v, $v == floor($v) ? 0 : 2, ',', '.'));
    }

    private function itemsGrid(array $n, array $p, array $items, callable $price, callable $extra): string
    {
        if (! empty($p['selection'])) {
            $items = array_values(array_filter($items, fn ($i) => in_array($i['id'], $p['selection'], true)));
        }
        if (! empty($p['limit'])) { $items = array_slice($items, 0, (int) $p['limit']); }
        if (! $items) { return ''; }
        $layout = $p['layout'] ?? 'grid';
        $cols = (int) ($p['columns'] ?? 3);
        if ($layout !== 'list') {
            $this->css[] = '#'.$n['id'].'{grid-template-columns:repeat('.$cols.',minmax(0,1fr))}@media (max-width:1023px){#'.$n['id'].'{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:767px){#'.$n['id'].'{grid-template-columns:1fr}}';
        }
        $html = '';
        foreach ($items as $i) {
            $img = ($p['showImages'] ?? true) && ! empty($i['image']) && $layout !== 'list' ? '<img src="'.$this->e($i['image']).'" alt="'.$this->e($i['name']).'" loading="lazy">' : '';
            $pr = ($p['showPrices'] ?? true) ? $price($i) : '';
            $html .= $layout === 'list'
                ? '<div class="ins-item"><div><strong>'.$this->e($i['name']).'</strong>'.($i['description'] ? '<br><span class="ins-muted">'.$this->e($i['description']).'</span>' : '').$extra($i).'</div><span class="ins-price">'.$pr.'</span></div>'
                : '<div class="ins-item">'.$img.'<h4 style="margin-bottom:6px">'.$this->e($i['name']).'</h4>'.($i['description'] ? '<p class="ins-muted" style="font-size:.95em">'.$this->e($i['description']).'</p>' : '').$extra($i).($pr ? '<div class="ins-price">'.$pr.'</div>' : '').'</div>';
        }
        return '<div'.$this->attrs($n, 'ins-items '.$layout).'>'.$html.'</div>';
    }

    private function arr(mixed $v): array
    {
        return $v instanceof \Illuminate\Support\Collection ? $v->all() : (array) $v;
    }

    private function cBusinessServices(array $n, array $p): string
    {
        return $this->itemsGrid($n, $p, $this->arr($this->biz['services']), function ($s) {
            if ($s['price_from'] === null) { return ''; }
            $range = $s['price_to'] && $s['price_to'] != $s['price_from'];
            return ($range ? 'da ' : '').$this->money($s['price_from']).($range ? ' a '.$this->money($s['price_to']) : '').($s['price_unit'] ? ' <small class="ins-muted">'.$this->e($s['price_unit']).'</small>' : '');
        }, fn ($s) => $s['duration_min'] ? '<small class="ins-muted">'.$this->icon('clock').' '.(int) $s['duration_min'].' min</small>' : '');
    }

    private function cBusinessProducts(array $n, array $p): string
    {
        $av = ['in_stock' => 'Disponibile', 'out_of_stock' => 'Esaurito', 'on_request' => 'Su richiesta', 'preorder' => 'Preordine'];
        return $this->itemsGrid($n, $p, $this->arr($this->biz['products']), fn ($i) => $i['sale_price'] !== null ? '<s class="ins-muted">'.$this->money($i['price']).'</s> '.$this->money($i['sale_price']) : $this->money($i['price']),
            fn ($i) => ($p['showAvailability'] ?? true) ? '<small class="ins-muted">'.($av[$i['availability']] ?? '').'</small>' : '');
    }

    private function stars(float $r): string
    {
        $full = max(0, min(5, (int) round($r)));
        return '<span class="ins-stars" aria-label="'.number_format($r, 1).' su 5">'.str_repeat('★', $full).str_repeat('☆', 5 - $full).'</span>';
    }

    private function cBusinessReviews(array $n, array $p): string
    {
        $reviews = collect($this->arr($this->biz['reviews']))->map(fn ($r) => is_array($r) ? $r : $r->toArray())->filter(fn ($r) => $r['rating'] >= ($p['minRating'] ?? 1));
        $reviews = ($p['sort'] ?? 'recent') === 'best' ? $reviews->sortByDesc('rating') : $reviews;
        $reviews = $reviews->take((int) ($p['limit'] ?? 6))->values();
        $avg = ($p['showAverage'] ?? true) && $this->biz['reviews_count'] ? '<p style="font-size:1.2em"><strong>'.number_format($this->biz['rating_avg'], 1, ',', '').'</strong> '.$this->stars($this->biz['rating_avg']).' <span class="ins-muted">('.$this->biz['reviews_count'].' recensioni)</span></p>' : '';
        if ($reviews->isEmpty()) {
            return '<div'.$this->attrs($n, 'ins-breviews').'>'.$avg.'<p class="ins-muted">Ancora nessuna recensione.</p></div>';
        }
        $layout = $p['layout'] ?? 'grid';
        if ($layout === 'grid') { $this->css[] = '#'.$n['id'].' .ins-reviews{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}'; }
        $items = $reviews->map(fn ($r) => '<div class="ins-review">'.$this->stars((float) $r['rating']).($r['title'] ? '<h4 style="margin:8px 0 4px">'.$this->e($r['title']).'</h4>' : '').'<p>'.$this->e($r['body']).'</p><small class="ins-muted">'.$this->e($r['author_name']).'</small>'
            .(($p['showReplies'] ?? true) && ! empty($r['reply_body']) ? '<div class="ins-reply"><strong>Risposta del titolare</strong><br>'.$this->e($r['reply_body']).'</div>' : '').'</div>')->implode('');
        return '<div'.$this->attrs($n, 'ins-breviews').'>'.$avg.'<div class="ins-reviews '.$layout.'">'.$items.'</div></div>';
    }

    private function cBusinessSocialLinks(array $n, array $p): string
    {
        $links = collect($this->arr($this->biz['social_links']));
        if (! empty($p['networks'])) { $links = $links->whereIn('network', $p['networks']); }
        if ($links->isEmpty()) { return ''; }
        $style = $p['style'] ?? 'icons';
        $labels = ['facebook' => 'Facebook', 'instagram' => 'Instagram', 'tiktok' => 'TikTok', 'linkedin' => 'LinkedIn', 'youtube' => 'YouTube', 'x' => 'X', 'pinterest' => 'Pinterest', 'tripadvisor' => 'Tripadvisor', 'google_business' => 'Google', 'threads' => 'Threads', 'telegram' => 'Telegram'];
        $html = $links->map(fn ($l) => $this->a(['href' => $l['url'], 'newTab' => true, 'ev' => null], $this->icon(in_array($l['network'], ['facebook', 'instagram', 'linkedin', 'youtube'], true) ? $l['network'] : 'globe').($style === 'buttons' ? ' '.$labels[$l['network']] : ''), '', $labels[$l['network']] ?? ''))->implode('');
        return '<div'.$this->attrs($n, 'ins-social '.$style.' '.($p['shape'] ?? 'circle').' '.($p['size'] ?? 'md')).'>'.$html.'</div>';
    }

    private function cBusinessGallery(array $n, array $p): string
    {
        $imgs = array_slice($this->arr($this->biz['gallery']), 0, (int) ($p['limit'] ?? 12));
        return $this->galleryHtml($n, array_map(fn ($g) => ['url' => $g['url'], 'alt' => $g['alt'] ?? ''], $imgs), $p['layout'] ?? 'grid', (int) ($p['columns'] ?? 3), $p['lightbox'] ?? true);
    }

    private function cBusinessCta(array $n, array $p): string
    {
        $a = $p['action'] ?? 'call';
        $href = $this->businessAction($a, $p['prefilledMessage'] ?? null);
        if (! $href) { return ''; }
        $icons = ['call' => 'phone', 'whatsapp' => 'message-circle', 'email' => 'mail', 'directions' => 'navigation', 'website' => 'globe', 'share' => 'share'];
        $defaults = ['call' => 'Chiama', 'whatsapp' => 'Scrivici su WhatsApp', 'email' => 'Scrivici', 'directions' => 'Come arrivare', 'website' => 'Visita il sito', 'share' => 'Condividi'];
        $cls = 'ins-btn ins-btn-'.($p['variant'] ?? 'primary').(($p['size'] ?? 'md') !== 'md' ? ' ins-btn-'.$p['size'] : '');
        return '<div'.$this->attrs($n, 'ins-bcta').'>'.$this->a(['href' => $href, 'newTab' => in_array($a, ['directions', 'website', 'whatsapp', 'share'], true), 'ev' => $this->events[$a]], $this->icon($icons[$a]).' '.$this->e($p['label'] ?? $defaults[$a]), $cls).'</div>';
    }

    private function cBusinessInfo(array $n, array $p): string
    {
        $b = $this->biz;
        $l = $b['primary_location'];
        $rows = '';
        foreach ($p['fields'] ?? [] as $f) {
            [$label, $val] = match ($f) {
                'name' => ['Nome', $this->e($b['name'])],
                'description' => ['Descrizione', $b['short_description'] ? $this->e($b['short_description']) : null],
                'phone' => ['Telefono', $b['contacts']['phone'] ? '<a href="tel:'.$this->e(preg_replace('/[^0-9+]/', '', $b['contacts']['phone'])).'" data-ev="phone_click">'.$this->e($b['contacts']['phone']).'</a>' : null],
                'email' => ['Email', $b['contacts']['email'] ? '<a href="mailto:'.$this->e($b['contacts']['email']).'" data-ev="email_click">'.$this->e($b['contacts']['email']).'</a>' : null],
                'address' => ['Indirizzo', $l ? $this->e($l['address'].', '.$l['postal_code'].' '.$l['city'].' ('.$l['province'].')') : null],
                'hours' => ['Orari', $this->todayHours()],
                'website' => ['Sito', $b['contacts']['website'] ? $this->e($b['contacts']['website']) : null],
                'vat' => ['P. IVA', $b['vat_number'] ? $this->e($b['vat_number']) : null],
                default => [null, null],
            };
            if ($val) { $rows .= '<dt>'.$label.'</dt><dd>'.$val.'</dd>'; }
        }
        return '<div'.$this->attrs($n, 'ins-info '.(($p['layout'] ?? 'stacked') === 'stacked' ? 'stacked' : 'two')).'><dl>'.$rows.'</dl></div>';
    }

    private function todayHours(): ?string
    {
        $slots = collect($this->arr($this->biz['opening_hours']))->where('weekday', now()->dayOfWeekIso);
        if ($slots->isEmpty()) { return null; }
        return 'Oggi: '.($slots->first()['is_closed'] ? 'chiuso' : $slots->map(fn ($s) => $s['opens_at'].'-'.$s['closes_at'])->implode(', '));
    }

    private function cFooter(array $n, array $p): string
    {
        $b = $this->biz;
        $cols = [];
        if ($p['showBusinessInfo'] ?? true) {
            $l = $b['primary_location'];
            $phone = $b['contacts']['phone'] ?? null;
            $cols[] = '<div><h4>'.$this->e($b['name']).'</h4>'.($l ? '<p>'.$this->e($l['address']).'<br>'.$this->e($l['postal_code'].' '.$l['city'].' ('.$l['province'].')').'</p>' : '')
                .'<p>'.($phone ? '<a href="tel:'.$this->e(preg_replace('/[^0-9+]/', '', $phone)).'" data-ev="phone_click">'.$this->e($phone).'</a><br>' : '').($b['contacts']['email'] ? '<a href="mailto:'.$this->e($b['contacts']['email']).'">'.$this->e($b['contacts']['email']).'</a>' : '').'</p></div>';
        }
        $kids = $this->children($n);
        if ($kids) { $cols[] = '<div>'.$kids.'</div>'; }
        if (($p['showSocial'] ?? true) && count($this->arr($b['social_links']))) {
            $cols[] = '<div><h4>Seguici</h4>'.$this->cBusinessSocialLinks(['id' => $n['id'].'s', 'type' => 'business-social-links'], ['style' => 'icons']).'</div>';
        }
        $count = max(1, min((int) ($p['columns'] ?? 3), count($cols) ?: 1));
        $this->css[] = '#'.$n['id'].' .ins-footer-cols{grid-template-columns:repeat('.$count.',minmax(0,1fr))}@media (max-width:767px){#'.$n['id'].' .ins-footer-cols{grid-template-columns:1fr}}';
        $copy = $this->e(str_replace('{year}', date('Y'), $p['copyrightText'] ?? ('© {year} '.$b['name'])));
        $legal = ($p['showLegal'] ?? true) ? '<span>'.($b['legal_name'] ? $this->e($b['legal_name']) : '').($b['vat_number'] ? ' - P. IVA '.$this->e($b['vat_number']) : '').'</span>' : '';
        return '<footer'.$this->attrs($n, 'ins-footer').'><div class="ins-inner"><div class="ins-footer-cols">'.implode('', $cols).'</div><div class="ins-legal"><span>'.$copy.'</span>'.$legal.'</div></div></footer>';
    }
}

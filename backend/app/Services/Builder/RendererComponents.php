<?php

namespace App\Services\Builder;

/** Componenti di layout e contenuto del renderer (vedi builder-schema.json, $defs cmp-*). */
trait RendererComponents
{
    use RendererBusinessComponents;

    private function bg(array $bg, string $class, array $n, string $inner, string $tag = 'section'): string
    {
        $style = '';
        if (! empty($bg['color'])) { $style .= 'background-color:'.$this->color($bg['color']).';'; }
        if ($u = $this->mediaUrl($bg['media'] ?? null)) { $style .= 'background-image:url(\''.$this->e($u).'\');'; }
        $ov = (float) ($bg['overlayOpacity'] ?? 0);
        $overlay = $ov > 0 ? '<div class="ins-overlay" style="opacity:'.$ov.'"></div>' : '';
        return '<'.$tag.$this->attrs($n, $class, $style ? ' style="'.$style.'"' : '').'>'.$overlay.$inner.'</'.$tag.'>';
    }

    private function icon(string $name): string
    {
        $paths = [
            'phone' => '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
            'mail' => '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
            'map-pin' => '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
            'clock' => '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
            'globe' => '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
            'message-circle' => '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
            'star' => '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
            'check' => '<path d="M20 6 9 17l-5-5"/>',
            'arrow-right' => '<path d="M5 12h14M12 5l7 7-7 7"/>',
            'navigation' => '<path d="m3 11 19-9-9 19-2-8-8-2z"/>',
            'share' => '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
            'heart' => '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
            'calendar' => '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
            'shield-check' => '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>',
            'utensils' => '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
            'scissors' => '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
            'home' => '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
            'wrench' => '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
            'sparkles' => '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
            'briefcase' => '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
            'facebook' => '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
            'instagram' => '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
            'linkedin' => '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z"/><circle cx="4" cy="4" r="2"/>',
            'youtube' => '<path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
        ];
        $p = $paths[$name] ?? $paths['star'];
        return '<svg class="ins-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'.$p.'</svg>';
    }

    private function cSection(array $n, array $p): string
    {
        $mh = $p['minHeight'] ?? 'auto';
        $va = ['top' => 'flex-start', 'center' => 'center', 'bottom' => 'flex-end'][$p['verticalAlign'] ?? 'top'];
        if ($mh !== 'auto' || $va !== 'flex-start') {
            $this->css[] = '#'.$n['id'].'{'.($mh !== 'auto' ? 'min-height:'.$mh.';' : '').'justify-content:'.$va.'}';
        }
        $anchor = ! empty($p['anchor']) ? '<span id="'.$this->e($p['anchor']).'" class="ins-anchor"></span>' : '';
        return $this->bg($p['background'] ?? [], 'ins-section'.(! empty($p['fullWidth']) ? ' full' : ''), $n, $anchor.'<div class="ins-inner">'.$this->children($n).'</div>');
    }

    private function cContainer(array $n, array $p): string
    {
        $w = ['sm' => '640px', 'md' => '860px', 'lg' => '1040px', 'xl' => '1240px', 'fluid' => 'none'][$p['maxWidth'] ?? 'lg'];
        $this->css[] = '#'.$n['id'].'{max-width:'.$w.'}';
        return '<div'.$this->attrs($n, 'ins-container').'>'.$this->children($n).'</div>';
    }

    private function cRow(array $n, array $p): string
    {
        $gap = (int) ($p['gap'] ?? 24);
        $al = ['start' => 'flex-start', 'center' => 'center', 'end' => 'flex-end', 'stretch' => 'stretch'][$p['align'] ?? 'stretch'];
        $js = ['start' => 'flex-start', 'center' => 'center', 'end' => 'flex-end', 'between' => 'space-between', 'around' => 'space-around'][$p['justify'] ?? 'start'];
        $this->css[] = '#'.$n['id'].'{gap:'.$gap.'px;align-items:'.$al.';justify-content:'.$js.'}';
        foreach ($n['children'] ?? [] as $col) {
            $sp = $col['props']['span'] ?? ['desktop' => 12];
            $calc = fn ($s) => 'calc('.round(((int) $s) / 12 * 100, 4).'% - '.round($gap * (1 - ((int) $s) / 12), 2).'px)';
            $d = $sp['desktop'] ?? 12;
            $t = $sp['tablet'] ?? $d;
            $m = $sp['mobile'] ?? 12;
            $this->css[] = '#'.$col['id'].'{flex:0 0 '.$calc($d).'}@media (max-width:1023px){#'.$col['id'].'{flex-basis:'.$calc($t).'}}@media (max-width:767px){#'.$col['id'].'{flex-basis:'.$calc($m).'}}';
        }
        return '<div'.$this->attrs($n, 'ins-row'.(($p['wrap'] ?? true) ? '' : ' nowrap')).'>'.$this->children($n).'</div>';
    }

    private function cColumn(array $n, array $p): string
    {
        return '<div'.$this->attrs($n, 'ins-col').'>'.$this->children($n).'</div>';
    }

    private function cGrid(array $n, array $p): string
    {
        $c = $p['columns'] ?? ['desktop' => 3];
        $this->css[] = '#'.$n['id'].'{gap:'.(int) ($p['gap'] ?? 24).'px;grid-template-columns:repeat('.(int) ($c['desktop'] ?? 3).',minmax(0,1fr))}@media (max-width:1023px){#'.$n['id'].'{grid-template-columns:repeat('.(int) ($c['tablet'] ?? 2).',minmax(0,1fr))}}@media (max-width:767px){#'.$n['id'].'{grid-template-columns:repeat('.(int) ($c['mobile'] ?? 1).',minmax(0,1fr))}}';
        return '<div'.$this->attrs($n, 'ins-grid').'>'.$this->children($n).'</div>';
    }

    private function cSpacer(array $n, array $p): string
    {
        $h = $p['height'] ?? ['desktop' => 40];
        $d = (int) ($h['desktop'] ?? 40);
        $this->css[] = '#'.$n['id'].'{height:'.$d.'px}@media (max-width:1023px){#'.$n['id'].'{height:'.(int) ($h['tablet'] ?? $d).'px}}@media (max-width:767px){#'.$n['id'].'{height:'.(int) ($h['mobile'] ?? $d).'px}}';
        return '<div'.$this->attrs($n, 'ins-spacer', ' aria-hidden="true"').'></div>';
    }

    private function cDivider(array $n, array $p): string
    {
        $this->css[] = '#'.$n['id'].'{border-top:'.(int) ($p['thickness'] ?? 1).'px '.($p['style'] ?? 'solid').' '.$this->color($p['color'] ?? 'token:muted').';width:'.(int) ($p['widthPercent'] ?? 100).'%}';
        return '<hr'.$this->attrs($n, 'ins-divider').'>';
    }

    private function cHeading(array $n, array $p): string
    {
        $lvl = $p['level'] ?? 'h2';
        return '<'.$lvl.$this->attrs($n, 'ins-heading').'>'.$this->e($this->bind($n, 'text', $p['text'] ?? '')).'</'.$lvl.'>';
    }

    private function cText(array $n, array $p): string
    {
        $content = isset($n['bindings']['content']) ? $this->textDoc((string) $this->bind($n, 'content', '')) : ($p['content'] ?? null);
        return '<div'.$this->attrs($n, 'ins-text').'>'.$this->rich($content).'</div>';
    }

    private function cImage(array $n, array $p): string
    {
        $url = isset($n['bindings']['media']) ? $this->bind($n, 'media', $this->mediaUrl($p['media'] ?? null)) : $this->mediaUrl($p['media'] ?? null);
        if (! $url) { return ''; }
        $alt = $p['media']['alt'] ?? ($this->biz['media_index'][$p['media']['mediaId'] ?? 0]['alt'] ?? $this->biz['name']);
        $ar = $p['aspectRatio'] ?? 'auto';
        $style = $ar !== 'auto' ? ' style="aspect-ratio:'.str_replace(':', '/', $ar).';object-fit:'.($p['objectFit'] ?? 'cover').';width:100%"' : '';
        $img = $this->a($this->href($p['link'] ?? null), '<img src="'.$this->e($url).'" alt="'.$this->e($alt).'" loading="lazy"'.$style.'>');
        return '<figure'.$this->attrs($n, 'ins-image', ' style="margin:0"').'>'.$img.(! empty($p['caption']) ? '<figcaption class="ins-muted">'.$this->e($p['caption']).'</figcaption>' : '').'</figure>';
    }

    private function galleryHtml(array $n, array $images, string $layout, int $cols, bool $lightbox): string
    {
        if (! $images) { return ''; }
        $style = '--cols:'.$cols.';'.($layout === 'grid' ? 'grid-template-columns:repeat('.$cols.',minmax(0,1fr))' : '');
        $this->css[] = '@media (max-width:767px){#'.$n['id'].'{--cols:2;'.($layout === 'grid' ? 'grid-template-columns:repeat(2,minmax(0,1fr))!important' : '').'}}';
        $items = implode('', array_map(fn ($i) => '<div><img src="'.$this->e($i['url']).'" alt="'.$this->e($i['alt'] ?? '').'" loading="lazy"></div>', $images));
        return '<div'.$this->attrs($n, 'ins-gallery '.$layout, ' style="'.$style.'"'.($lightbox ? ' data-lightbox' : '')).'>'.$items.'</div>';
    }

    private function cImageGallery(array $n, array $p): string
    {
        $imgs = [];
        foreach ($p['items'] ?? [] as $ref) {
            if ($u = $this->mediaUrl($ref)) { $imgs[] = ['url' => $u, 'alt' => $ref['alt'] ?? '']; }
        }
        return $this->galleryHtml($n, $imgs, $p['layout'] ?? 'grid', (int) ($p['columns'] ?? 3), $p['lightbox'] ?? true);
    }

    private function cVideo(array $n, array $p): string
    {
        $src = $p['source'] ?? [];
        $ar = str_replace(':', '/', $p['aspectRatio'] ?? '16:9');
        $q = http_build_query(array_filter(['autoplay' => ! empty($p['autoplay']) ? 1 : null, 'mute' => ! empty($p['muted']) || ! empty($p['autoplay']) ? 1 : null, 'controls' => ($p['controls'] ?? true) ? null : '0']));
        $provider = $src['provider'] ?? $src['kind'] ?? null;
        $vid = $src['videoId'] ?? $src['embedId'] ?? null;
        $inner = '';
        if ($provider === 'youtube' && preg_match('/^[A-Za-z0-9_-]{11}$/', (string) $vid)) {
            $inner = '<iframe src="https://www.youtube-nocookie.com/embed/'.$vid.($q ? '?'.$q : '').'" title="Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>';
        } elseif ($provider === 'vimeo' && preg_match('/^\d{6,12}$/', (string) $vid)) {
            $inner = '<iframe src="https://player.vimeo.com/video/'.$vid.($q ? '?'.$q : '').'" title="Video" allow="autoplay; fullscreen" allowfullscreen loading="lazy"></iframe>';
        } elseif (! empty($src['mediaId']) && ($u = $this->biz['media_index'][$src['mediaId']]['url'] ?? null)) {
            $inner = str_contains($u, 'youtube') || str_contains($u, 'vimeo')
                ? '<iframe src="'.$this->e($u).'" title="Video" allowfullscreen loading="lazy"></iframe>'
                : '<video src="'.$this->e($u).'"'.(($p['controls'] ?? true) ? ' controls' : '').(! empty($p['autoplay']) ? ' autoplay muted playsinline' : '').'></video>';
        }
        return $inner ? '<div'.$this->attrs($n, 'ins-video', ' style="aspect-ratio:'.$ar.'"').'>'.$inner.'</div>' : '';
    }

    private function cIcon(array $n, array $p): string
    {
        $this->css[] = '#'.$n['id'].'{font-size:'.(int) ($p['size'] ?? 32).'px;color:'.$this->color($p['color'] ?? 'token:primary').';display:inline-flex}';
        return $this->a($this->href($p['link'] ?? null), '<span'.$this->attrs($n, 'ins-icon').'>'.$this->icon($p['name'] ?? 'star').'</span>');
    }

    private function cButton(array $n, array $p): string
    {
        $link = $p['link'] ?? null;
        if (isset($n['bindings']['link'])) {
            $src = $n['bindings']['link']['source'];
            $v = $this->source($src);
            $link = match ($src) {
                'contacts.email' => ['kind' => 'email', 'value' => $v],
                'contacts.whatsapp' => ['kind' => 'whatsapp', 'value' => $v],
                'contacts.website' => ['kind' => 'url', 'url' => $v],
                default => ['kind' => 'phone', 'value' => $v],
            };
        }
        $icon = ! empty($p['icon']) ? $this->icon($p['icon']) : '';
        $label = $this->e($p['label'] ?? '');
        $inner = ($p['iconPosition'] ?? 'start') === 'end' ? $label.$icon : $icon.$label;
        $cls = 'ins-btn ins-btn-'.($p['variant'] ?? 'primary').(($p['size'] ?? 'md') !== 'md' ? ' ins-btn-'.$p['size'] : '').(! empty($p['fullWidth']) ? ' ins-btn-full' : '');
        return '<div'.$this->attrs($n, 'ins-button-wrap').'>'.$this->a($this->href($link), $inner, $cls).'</div>';
    }

    private function cCard(array $n, array $p): string
    {
        $title = $this->bind($n, 'title', $p['title'] ?? '');
        $inner = $this->img($p['media'] ?? null).'<div class="ins-card-body">'.($title ? '<h3>'.$this->e($title).'</h3>' : '').$this->rich($p['body'] ?? null).'</div>';
        $h = $this->href($p['link'] ?? null);
        $cls = 'ins-card'.(($p['layout'] ?? 'vertical') === 'horizontal' ? ' horizontal' : '');
        return $h ? '<a'.$this->attrs($n, $cls, ' href="'.$this->e($h['href']).'" style="text-decoration:none;color:inherit"').'>'.$inner.'</a>' : '<div'.$this->attrs($n, $cls).'>'.$inner.'</div>';
    }

    private function cAccordion(array $n, array $p): string
    {
        $html = '';
        foreach ($p['items'] ?? [] as $i => $it) {
            $open = $i === 0 && ($p['firstOpen'] ?? true) ? ' open' : '';
            $html .= '<details'.$open.(! ($p['allowMultiple'] ?? false) ? ' name="'.$this->e($n['id']).'"' : '').'><summary>'.$this->e($it['title']).'</summary><div>'.$this->rich($it['content'] ?? null).'</div></details>';
        }
        return '<div'.$this->attrs($n, 'ins-acc').'>'.$html.'</div>';
    }

    private function cTabs(array $n, array $p): string
    {
        $btns = $panels = '';
        foreach ($p['items'] ?? [] as $i => $it) {
            $btns .= '<button type="button" role="tab" data-tab="'.$this->e($it['id']).'" aria-selected="'.($i === 0 ? 'true' : 'false').'">'.$this->e($it['label']).'</button>';
            $panels .= '<div role="tabpanel" data-panel="'.$this->e($it['id']).'"'.($i ? ' hidden' : '').'>'.$this->rich($it['content'] ?? null).'</div>';
        }
        return '<div'.$this->attrs($n, 'ins-tabs '.($p['orientation'] ?? 'horizontal')).'><div class="ins-tablist" role="tablist">'.$btns.'</div><div>'.$panels.'</div></div>';
    }

    private function cHero(array $n, array $p): string
    {
        $bg = $p['background'] ?? [];
        $title = $this->bind($n, 'title', $p['title'] ?? '');
        $sub = $this->bind($n, 'subtitle', $p['subtitle'] ?? '');
        $logo = ! empty($p['showLogo']) && $this->biz['logo'] ? '<img class="ins-logo" src="'.$this->e($this->biz['logo']).'" alt="'.$this->e($this->biz['name']).'">' : '';
        $actions = $this->button($p['primaryButton'] ?? null, 'primary', 'lg').$this->button($p['secondaryButton'] ?? null, 'outline', 'lg');
        $this->css[] = '#'.$n['id'].' .ins-btn-outline{color:#fff}';
        $inner = '<div class="ins-inner">'.$logo.'<h1>'.$this->e($title).'</h1>'.($sub ? '<p>'.$this->e($sub).'</p>' : '').($actions ? '<div class="ins-actions">'.$actions.'</div>' : '').'</div>';
        $cls = 'ins-hero h-'.($p['height'] ?? 'lg').' a-'.($p['align'] ?? 'center');
        if (empty($bg['media']) && empty($bg['color']) && $this->biz['cover']) {
            // senza sfondo esplicito si usa la copertina dell'attivita' (dato del gestionale)
            $ov = (float) ($bg['overlayOpacity'] ?? 0.45);
            return '<section'.$this->attrs($n, $cls, ' style="background-image:url(\''.$this->e($this->biz['cover']).'\')"').'><div class="ins-overlay" style="opacity:'.$ov.'"></div>'.$inner.'</section>';
        }
        return $this->bg($bg, $cls, $n, $inner);
    }

    private function cHeader(array $n, array $p): string
    {
        $logo = match ($p['logoSource'] ?? 'business') {
            'business' => $this->biz['logo'] ? '<img src="'.$this->e($this->biz['logo']).'" alt="">' : '',
            'custom' => $this->img($p['customLogo'] ?? null),
            default => '',
        };
        $name = ($p['showBusinessName'] ?? true) ? '<span>'.$this->e($this->biz['name']).'</span>' : '';
        $cls = 'ins-header'.(! empty($p['sticky']) ? ' sticky' : '').(! empty($p['transparentOnTop']) ? ' transparent' : '');
        $hasNav = collect($n['children'] ?? [])->contains(fn ($c) => $c['type'] === 'navigation-menu');
        return '<header'.$this->attrs($n, $cls).'><div class="ins-inner"><a class="ins-brand" href="'.$this->e($this->basePath.'/').'">'.$logo.$name.'</a>'.$this->children($n).($hasNav ? '<button class="ins-nav-toggle" type="button" aria-label="Menu">&#9776;</button>' : '').'</div></header>';
    }

    private function cNavigationMenu(array $n, array $p): string
    {
        if (($p['source'] ?? 'auto') === 'auto') {
            $items = collect($this->doc['pages'])->filter(fn ($pg) => ($pg['inMenu'] ?? true) && ($pg['status'] ?? 'published') !== 'hidden')
                ->map(fn ($pg) => '<li><a href="'.$this->e($this->basePath.$pg['slug']).'">'.$this->e($pg['title']).'</a></li>')->implode('');
        } else {
            $render = function ($items) use (&$render) {
                return implode('', array_map(fn ($it) => '<li>'.$this->a($this->href($it['link'] ?? null), $this->e($it['label'])).(! empty($it['children']) ? '<ul>'.$render($it['children']).'</ul>' : '').'</li>', $items));
            };
            $items = $render($p['items'] ?? []);
        }
        return '<nav'.$this->attrs($n, 'ins-nav '.($p['orientation'] ?? 'horizontal'), ' aria-label="Menu principale"').'><ul>'.$items.'</ul></nav>';
    }

    private function cTestimonials(array $n, array $p): string
    {
        $layout = $p['layout'] ?? 'grid';
        if ($layout === 'grid') { $this->css[] = '#'.$n['id'].'{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}'; }
        $html = implode('', array_map(fn ($t) => '<div class="ins-review">'.(! empty($t['rating']) ? $this->stars((float) $t['rating']) : '').'<p class="ins-quote">&ldquo;'.$this->e($t['quote'] ?? '').'&rdquo;</p><div class="ins-author">'.$this->img($t['media'] ?? null).'<div><strong>'.$this->e($t['author'] ?? '').'</strong>'.(! empty($t['role']) ? '<br><small class="ins-muted">'.$this->e($t['role']).'</small>' : '').'</div></div></div>', $p['items'] ?? []));
        return '<div'.$this->attrs($n, 'ins-testimonials '.$layout).'>'.$html.'</div>';
    }

    private function cFaq(array $n, array $p): string
    {
        $html = '';
        $ld = [];
        foreach ($p['items'] ?? [] as $it) {
            $answer = $this->rich($it['answer'] ?? null);
            $html .= '<details><summary>'.$this->e($it['question']).'</summary><div>'.$answer.'</div></details>';
            $ld[] = ['@type' => 'Question', 'name' => $it['question'], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => trim(strip_tags($answer))]];
        }
        if (($p['emitSchemaOrg'] ?? true) && $ld) {
            $this->faqLd .= '<script type="application/ld+json">'.json_encode(['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => $ld], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG).'</script>';
        }
        return '<div'.$this->attrs($n, 'ins-acc ins-faq').'>'.$html.'</div>';
    }

    private function cCallToAction(array $n, array $p): string
    {
        $title = $this->bind($n, 'title', $p['title'] ?? '');
        $actions = $this->button($p['button'] ?? null, 'primary', 'lg').$this->button($p['secondaryButton'] ?? null, 'outline', 'lg');
        $this->css[] = '#'.$n['id'].' .ins-btn-outline{color:#fff}';
        $inner = '<div class="ins-inner"><h2>'.$this->e($title).'</h2>'.(! empty($p['text']) ? '<p>'.$this->e($p['text']).'</p>' : '').'<div class="ins-actions">'.$actions.'</div></div>';
        return $this->bg($p['background'] ?? [], 'ins-cta a-'.($p['align'] ?? 'center'), $n, $inner, 'div');
    }

    private function cContactForm(array $n, array $p): string
    {
        $fields = '';
        foreach ($p['fields'] ?? [] as $f) {
            $name = 'f_'.preg_replace('/[^a-z0-9_]/i', '', $f['id']);
            $req = ! empty($f['required']) ? ' required' : '';
            $ml = ! empty($f['maxLength']) ? ' maxlength="'.(int) $f['maxLength'].'"' : '';
            $ph = ! empty($f['placeholder']) ? ' placeholder="'.$this->e($f['placeholder']).'"' : '';
            $label = $this->e($f['label']).($req ? ' *' : '');
            $fields .= match ($f['type']) {
                'textarea' => '<label>'.$label.'<textarea name="'.$name.'" rows="5"'.$req.$ml.$ph.'></textarea></label>',
                'select' => '<label>'.$label.'<select name="'.$name.'"'.$req.'><option value="">Seleziona...</option>'.implode('', array_map(fn ($o) => '<option>'.$this->e($o).'</option>', $f['options'] ?? [])).'</select></label>',
                'checkbox' => '<label class="chk"><input type="checkbox" name="'.$name.'"'.$req.'> <span>'.$label.'</span></label>',
                default => '<label>'.$label.'<input type="'.$this->e($f['type']).'" name="'.$name.'"'.$req.$ml.$ph.'></label>',
            };
        }
        $fields .= '<label class="chk"><input type="checkbox" name="_privacy" required> <span>Ho letto l\'informativa privacy e acconsento al trattamento dei dati per ricevere una risposta. *</span></label>';
        $fields .= '<input class="ins-hp" type="text" name="_hp" tabindex="-1" autocomplete="off" aria-hidden="true">';
        $action = $this->formAction ? $this->formAction.'/'.$n['id'] : '#';
        return '<form'.$this->attrs($n, 'ins-form', ' method="post" action="'.$this->e($action).'" data-ins-form data-success="'.$this->e($p['successMessage'] ?? 'Grazie! Ti risponderemo al piu\' presto.').'"').'>'.$fields
            .'<div data-out hidden></div><div><button class="ins-btn ins-btn-primary" type="submit">'.$this->e($p['submitLabel'] ?? 'Invia').'</button></div></form>';
    }

    private function cGoogleMaps(array $n, array $p): string
    {
        $src = 'https://maps.google.com/maps?q='.rawurlencode($p['query'] ?? '').'&z='.(int) ($p['zoom'] ?? 15).'&t='.(($p['mapType'] ?? 'roadmap') === 'satellite' ? 'k' : 'm').'&output=embed';
        return '<div'.$this->attrs($n, 'ins-gmap').'><iframe class="ins-map" style="height:'.(int) ($p['height'] ?? 360).'px" loading="lazy" title="Mappa" referrerpolicy="no-referrer-when-downgrade" src="'.$this->e($src).'"></iframe></div>';
    }
}

<?php

namespace App\Services\Builder;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\Redirect;
use App\Models\Website;
use App\Models\WebsiteDomain;
use App\Models\WebsiteFormSubmission;
use App\Models\WebsitePage;
use App\Models\WebsiteVersion;
use App\Notifications\WebsiteFormSubmitted;
use App\Services\Business\BusinessReadModel;
use App\Services\Business\StatsService;
use Illuminate\Http\Request;

/**
 * Lato pubblico dei siti: risoluzione host -> sito, payload del renderer, HTML (stesso SiteRenderer
 * dell'anteprima), redirect, invio moduli contatti.
 */
class PublicSiteService
{
    public function __construct(
        private SiteRenderer $renderer,
        private BusinessReadModel $readModel,
        private WebsiteService $websites,
        private StatsService $stats,
    ) {}

    /** @return array{website:Website, redirect:?string}|null */
    public function resolveHost(string $host): ?array
    {
        $host = \App\Services\Domains\DomainService::normalize($host);
        $base = config('insegna.sites_base_domain');
        if (str_ends_with($host, '.'.$base)) {
            $site = $this->live(substr($host, 0, -strlen('.'.$base)));
            if (! $site) { return null; }
            // se esiste un dominio personalizzato principale attivo, il sottodominio vi reindirizza (SEO: un solo canonico)
            $primary = WebsiteDomain::where('website_id', $site->id)->where('is_primary', 1)->where('status', 'active')->value('hostname');
            return ['website' => $site, 'redirect' => $primary ? 'https://'.$primary : null];
        }
        $bare = str_starts_with($host, 'www.') ? substr($host, 4) : $host;
        $d = WebsiteDomain::whereIn('active_hostname', [$host, $bare])->where('status', 'active')->orderByRaw('hostname = ? desc', [$host])->first();
        if (! $d) { return null; }
        $site = Website::withoutGlobalScopes()->whereKey($d->website_id)->where('status', 'published')->first();
        if (! $site || ! $this->businessOnline($site)) { return null; }
        $redirect = null;
        if ($d->hostname !== $host && $d->redirect_www) {
            $redirect = 'https://'.$d->hostname;
        }
        return ['website' => $site, 'redirect' => $redirect];
    }

    public function live(string $slug): ?Website
    {
        $site = Website::withoutGlobalScopes()->where('slug', $slug)->where('status', 'published')->whereNotNull('published_version_id')->first();
        return $site && $this->businessOnline($site) ? $site : null;
    }

    /** Il sito e' online solo se l'attivita' non e' sospesa e il piano include ancora il Website Builder (dati conservati). */
    private function businessOnline(Website $site): bool
    {
        $b = Business::withoutGlobalScopes()->whereKey($site->business_id)->where('status', '!=', 'suspended')->first();
        return $b && (bool) (app(\App\Services\Billing\EntitlementService::class)->features($b)['builder.enabled'] ?? false);
    }

    /** URL del sito pubblicato dell'attivita' (null se assente o non online). In locale: /sites/{slug}. */
    public function liveUrlFor(int $businessId): ?string
    {
        $site = Website::withoutGlobalScopes()->where('business_id', $businessId)->where('status', 'published')->first();
        if (! $site || ! $this->live($site->slug)) { return null; }
        return app()->environment('local', 'testing') ? url('/sites/'.$site->slug) : $this->canonicalBase($site);
    }

    /**
     * URL di anteprima stabile (senza token) se esiste un sito non ancora online.
     * Il token firmato resta solo per l'area riservata (POST /websites/{id}/preview).
     */
    public function previewUrlFor(int $businessId): ?string
    {
        if ($this->liveUrlFor($businessId)) {
            return null;
        }
        $site = Website::withoutGlobalScopes()->where('business_id', $businessId)->first();
        if (! $site) {
            return null;
        }
        // In locale punta a /sites/{slug} (404 se non pubblicato); in prod al sottodominio previsto.
        return app()->environment('local', 'testing')
            ? url('/sites/'.$site->slug)
            : $this->canonicalBase($site);
    }

    public function canonicalBase(Website $site): string
    {
        $primary = WebsiteDomain::where('website_id', $site->id)->where('is_primary', 1)->where('status', 'active')->value('hostname');
        return 'https://'.($primary ?: $site->slug.'.'.config('insegna.sites_base_domain'));
    }

    public function snapshot(Website $site): array
    {
        $v = WebsiteVersion::findOrFail($site->published_version_id);
        return ['doc' => $v->snapshot, 'version' => $v];
    }

    /** Payload JSON unico (bozza o snapshot) come da OpenAPI RenderPayload. */
    public function payload(Website $site, array $doc, ?int $version): array
    {
        $b = Business::withoutGlobalScopes()->findOrFail($site->business_id);
        $biz = $this->readModel->for($b);
        $json = Doc::json($doc);
        return [
            'website' => ['slug' => $site->slug, 'name' => $site->name, 'language' => $doc['settings']['language'] ?? 'it', 'url' => $this->canonicalBase($site)],
            'version' => $version, 'schema_version' => $doc['schemaVersion'],
            'theme' => Doc::objectify($doc['theme']), 'settings' => Doc::objectify($doc['settings'] ?? [], 'settings'),
            'pages' => Doc::objectify($doc['pages']),
            'business' => $biz,
            'cache' => ['etag' => substr(hash('sha256', $json.($biz['updated_at'] ?? '')), 0, 32), 'max_age' => 300],
        ];
    }

    public function findRedirect(Website $site, string $path): ?Redirect
    {
        $r = Redirect::where('scope', 'website')->where('website_id', $site->id)->where('from_path', '/'.trim($path, '/'))->first();
        if ($r) {
            $r->increment('hits', 1, ['last_hit_at' => now()]);
        }
        return $r;
    }

    /**
     * Render HTML del sito. $mode=live usa lo snapshot pubblicato; $mode=preview la bozza corrente.
     * @return array{status:int, html:string}
     */
    public function render(Website $site, string $path, string $mode, string $basePath, ?Request $request = null): array
    {
        $doc = $mode === 'live' ? $this->snapshot($site)['doc'] : $this->websites->assemble($site, 'draft');
        $b = Business::withoutGlobalScopes()->findOrFail($site->business_id);
        $biz = $this->readModel->for($b);
        if ($mode === 'live') {
            $biz['json_ld'] = ['url' => $this->canonicalBase($site).'/'] + $this->readModel->jsonLd($biz, $this->canonicalBase($site));
            $biz['json_ld']['url'] = $this->canonicalBase($site).'/';
        }
        $out = $this->renderer->render($doc, $biz, $path, [
            'basePath' => $basePath, 'mode' => $mode,
            // moduli ed eventi sullo stesso host del sito (nessun CORS, funziona anche sui domini personalizzati)
            'formAction' => $mode === 'live' ? $basePath.'/_site/forms' : '',
            'eventUrl' => $mode === 'live' ? $basePath.'/_site/events' : null,
            'canonicalBase' => $mode === 'live' ? $this->canonicalBase($site) : null,
        ]);
        if ($mode === 'live' && $out['status'] === 200 && $request) {
            $this->stats->track($b->id, 'website_view', 'website', hash('sha256', $request->ip().'|'.$request->userAgent().'|'.now()->toDateString().'|'.config('app.key')),
                $request->headers->get('referer'), (string) $request->userAgent(), $site->id, app(\App\Services\Analytics\VisitorLocationService::class)->fromRequest($request));
        }
        return $out;
    }

    /** Invio del modulo contatti di un sito pubblicato. */
    public function submitForm(Website $site, string $componentId, array $fields, Request $request): WebsiteFormSubmission
    {
        $doc = $this->snapshot($site)['doc'];
        [$node, $pageNodeId] = $this->findNode($doc, $componentId);
        if (! $node || $node['type'] !== 'contact-form') {
            throw ApiException::notFound('Modulo');
        }
        // anti-spam: campo honeypot nascosto (_hp) e consenso privacy obbligatorio
        $spam = trim((string) ($fields['_hp'] ?? '')) !== '';
        $privacy = filter_var($fields['_privacy'] ?? ($request->input('privacy_accepted') ?? false), FILTER_VALIDATE_BOOLEAN);
        if (! $privacy) {
            throw new ApiException('VALIDATION_ERROR', 'Occorre accettare l\'informativa privacy', 422, ['fields' => ['privacy_accepted' => ['Obbligatorio']]]);
        }
        $defs = $node['props']['fields'] ?? [];
        $clean = [];
        $errors = [];
        foreach ($defs as $f) {
            $name = $f['id'];
            $raw = $fields['f_'.$name] ?? $fields[$name] ?? '';
            $val = ($f['type'] ?? '') === 'checkbox' ? (filter_var($raw, FILTER_VALIDATE_BOOLEAN) ? 'si' : '') : trim(is_scalar($raw) ? (string) $raw : '');
            if (($f['required'] ?? false) && $val === '') { $errors[$name][] = 'Campo obbligatorio'; continue; }
            if ($val === '') { continue; }
            if (($f['type'] ?? '') === 'email' && ! filter_var($val, FILTER_VALIDATE_EMAIL)) { $errors[$name][] = 'Email non valida'; continue; }
            if (($f['type'] ?? '') === 'select' && isset($f['options']) && ! in_array($val, array_map(fn ($o) => is_array($o) ? ($o['value'] ?? $o['label'] ?? '') : $o, $f['options']), true)) { $errors[$name][] = 'Valore non valido'; continue; }
            $clean[$f['label'] ?? $name] = mb_substr(strip_tags($val), 0, min((int) ($f['maxLength'] ?? 5000), ($f['type'] ?? '') === 'textarea' ? 5000 : 300));
        }
        if ($errors) {
            throw new ApiException('VALIDATION_ERROR', 'Controlla i campi del modulo', 422, ['fields' => $errors]);
        }
        $email = collect($defs)->first(fn ($f) => ($f['type'] ?? '') === 'email');
        $pageId = WebsitePage::where('website_id', $site->id)->get()->first(fn ($p) => ($p->draft_content['nodeId'] ?? null) === $pageNodeId)?->id;
        $sub = WebsiteFormSubmission::create([
            'website_id' => $site->id, 'page_id' => $pageId, 'component_id' => $componentId, 'data' => $clean,
            'sender_email' => $email ? ($clean[$email['label'] ?? $email['id']] ?? null) : null, 'status' => $spam ? 'spam' : 'new',
            'spam_score' => $spam ? 1 : 0, 'ip_hash' => hash('sha256', $request->ip().config('app.key')),
        ]);
        if (! $spam) {
            $b = Business::withoutGlobalScopes()->find($site->business_id);
            $this->stats->track($b->id, 'form_submit', 'website', null, $request->headers->get('referer'), (string) $request->userAgent(), $site->id);
            // destinatario: email principale dell'attivita' (fonte unica) + notifica in-app ai titolari
            $biz = $this->readModel->for($b);
            $recipient = $biz['contacts']['email'] ?? null;
            $owners = $b->users()->wherePivotIn('role_id', \App\Models\Role::where('name', 'business_owner')->pluck('id'))->get();
            foreach ($owners as $u) {
                $u->notify(new WebsiteFormSubmitted($site->name, $sub, $u->email !== $recipient));
            }
            if ($recipient && filter_var($recipient, FILTER_VALIDATE_EMAIL) && ! $owners->contains('email', $recipient)) {
                \Illuminate\Support\Facades\Notification::route('mail', $recipient)->notify(new WebsiteFormSubmitted($site->name, $sub, true));
            }
        }
        return $sub;
    }

    private function findNode(array $doc, string $id): array
    {
        foreach ($doc['pages'] as $p) {
            $stack = $p['sections'];
            while ($stack) {
                $n = array_shift($stack);
                if (($n['id'] ?? null) === $id) { return [$n, $p['id']]; }
                foreach ($n['children'] ?? [] as $c) { $stack[] = $c; }
            }
        }
        return [null, null];
    }
}

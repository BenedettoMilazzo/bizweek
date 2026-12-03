<?php

namespace App\Services\Builder;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\Website;
use App\Models\WebsitePage;
use App\Models\WebsitePageVersion;
use App\Models\WebsiteTemplate;
use App\Models\WebsiteVersion;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\FeatureGate;
use App\Services\Business\SlugService;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Siti del Website Builder. Il contenuto e' SEMPRE JSON validato (mai HTML): bozza per pagina
 * (website_pages.draft_content + revisione per lock ottimistico), cronologia (website_page_versions),
 * snapshot pubblicati immutabili (website_versions).
 */
class WebsiteService
{
    public function __construct(
        private FeatureGate $gate,
        private BuilderSchemaService $schema,
        private SlugService $slugs,
        private AuditLogger $audit,
        private TemplateLibrary $library,
    ) {}

    public const DEFAULT_THEME = [
        'colors' => ['primary' => '#2D46E6', 'secondary' => '#0E1A33', 'accent' => '#FF6A3D', 'background' => '#F6F5F1', 'surface' => '#FFFFFF', 'text' => '#0E1A33', 'muted' => '#5B6475'],
        'typography' => ['headingFont' => 'Plus Jakarta Sans', 'bodyFont' => 'Inter', 'baseSize' => 16, 'scale' => 1.25],
        'radius' => 'md', 'spacing' => 'normal', 'buttonStyle' => 'solid', 'mode' => 'light',
    ];

    public function list(Business $b)
    {
        return Website::with('domains')->where('business_id', $b->id)->get();
    }

    public function find(Business $b, int $id): Website
    {
        return Website::where('business_id', $b->id)->findOrFail($id);
    }

    public function create(Business $b, array $data): Website
    {
        $this->gate->ensureEnabled($b, 'builder.enabled');
        if (Website::where('business_id', $b->id)->exists()) {
            throw ApiException::conflict('WEBSITE_EXISTS', 'L\'attivita\' ha gia\' un sito');
        }
        $slug = isset($data['slug']) ? Str::slug($data['slug']) : null;
        $reserved = ['www', 'api', 'admin', 'app', 'mail', 'static', 'cdn', 'preview', 'insegna'];
        if ($slug && (in_array($slug, $reserved, true) || Website::withTrashed()->where('slug', $slug)->exists())) {
            throw new ApiException('VALIDATION_ERROR', 'Sottodominio non disponibile', 422, ['fields' => ['slug' => ['Sottodominio non disponibile']]]);
        }
        $site = DB::transaction(function () use ($b, $data, $slug) {
            $site = Website::create([
                'uuid' => (string) Str::uuid(),
                'business_id' => $b->id,
                'name' => $data['name'] ?? $b->name,
                'slug' => $slug ?: Str::limit($this->slugs->unique(Str::limit($b->name, 50, ''), Website::class, 'slug', null, 50), 63, ''),
                'status' => 'draft',
                'settings' => ['theme' => self::DEFAULT_THEME, 'site' => ['language' => 'it', 'cookieBanner' => true, 'showPlatformBadge' => true]],
                'draft_updated_at' => now(),
            ]);
            if (! empty($data['template_code'])) {
                $this->applyTemplate($b, $site, $data['template_code']);
            } else {
                $this->createPage($b, $site, ['title' => 'Home', 'slug' => '/', 'page_type' => 'home']);
            }
            return $site;
        });
        $this->audit->log('website.created', $site, [], ['slug' => $site->slug], $b->id);
        return $site->fresh();
    }

    public function update(Website $site, array $data): Website
    {
        $settings = $site->settings ?? [];
        if (isset($data['site_settings'])) {
            $settings['site'] = array_merge($settings['site'] ?? [], $data['site_settings']);
            if (array_key_exists('showPlatformBadge', $data['site_settings']) && ! $data['site_settings']['showPlatformBadge']) {
                $this->gate->ensureEnabled($site->business()->first(), 'branding.remove');
            }
        }
        $site->fill(array_intersect_key($data, array_flip(['name'])) + ['settings' => $settings, 'draft_updated_at' => now()])->save();
        $this->assertDocValid($site);
        return $site;
    }

    public function theme(Website $site): array
    {
        return $site->settings['theme'] ?? self::DEFAULT_THEME;
    }

    public function updateTheme(Website $site, array $theme): array
    {
        $settings = $site->settings ?? [];
        $old = $settings['theme'] ?? self::DEFAULT_THEME;
        $settings['theme'] = $theme;
        $site->settings = $settings;
        $this->schema->assertValid($this->assemble($site, 'draft'));
        $site->draft_updated_at = now();
        $site->save();
        return $theme;
    }

    // -------------------------------------------------------------- template
    public function templatesFor(Business $b)
    {
        return WebsiteTemplate::where('is_active', 1)->orderBy('sort_order')->get()->map(fn ($t) => [
            'code' => $t->code, 'name' => $t->name, 'sector' => $t->sector, 'description' => $t->description,
            'premium' => $t->required_feature === 'builder.templates.premium',
            'available' => $this->gate->enabled($b, $t->required_feature),
            'theme' => $t->default_theme, 'pages' => collect($t->structure['pages'])->map(fn ($p) => ['title' => $p['title'], 'slug' => $p['slug']]),
        ]);
    }

    public function applyTemplate(Business $b, Website $site, string $code, bool $replace = true): Website
    {
        $tpl = WebsiteTemplate::where('code', $code)->where('is_active', 1)->firstOrFail();
        $this->gate->ensureEnabled($b, $tpl->required_feature);
        $structure = Doc::reId(['settings' => $tpl->structure['settings'], 'pages' => $tpl->structure['pages']]);
        $this->gate->ensureWithinLimit($b, 'builder.pages.max', 0, count($structure['pages']));
        return DB::transaction(function () use ($site, $tpl, $structure, $replace) {
            if ($replace) {
                // le pagine esistenti restano nella cronologia (soft delete), nessun dato perso
                WebsitePage::where('website_id', $site->id)->get()->each(function ($p) {
                    $p->update(['slug' => substr($p->slug.'-old-'.$p->id, 0, 150)]);
                    $p->delete();
                });
            }
            $settings = $site->settings ?? [];
            $settings['theme'] = $tpl->default_theme;
            $settings['site'] = array_merge($settings['site'] ?? [], $structure['settings']);
            $site->update(['template_id' => $tpl->id, 'settings' => $settings, 'draft_updated_at' => now()]);
            foreach ($structure['pages'] as $i => $p) {
                $page = WebsitePage::create([
                    'website_id' => $site->id, 'page_type' => $p['type'], 'title' => $p['title'], 'slug' => $p['slug'], 'in_menu' => $p['inMenu'] ?? true,
                    'status' => 'draft', 'sort_order' => $i, 'draft_content' => ['nodeId' => $p['id'], 'sections' => $p['sections']], 'draft_revision' => 1,
                ]);
                WebsitePageVersion::create(['page_id' => $page->id, 'revision' => 1, 'content' => $page->draft_content, 'reason' => 'template', 'created_by' => request()?->user()?->id]);
            }
            $this->assertDocValid($site->fresh());
            return $site->fresh();
        });
    }

    // -------------------------------------------------------------- pagine
    public function pages(Website $site)
    {
        return WebsitePage::where('website_id', $site->id)->orderBy('sort_order')->get(['id', 'website_id', 'page_type', 'title', 'slug', 'seo_title', 'seo_description', 'noindex', 'in_menu', 'status', 'sort_order', 'draft_revision', 'updated_at']);
    }

    public function createPage(Business $b, Website $site, array $data): WebsitePage
    {
        $count = WebsitePage::where('website_id', $site->id)->count();
        $this->gate->ensureWithinLimit($b, 'builder.pages.max', $count);
        $slug = $data['slug'] ?? '/'.Str::slug($data['title']);
        if (WebsitePage::where('website_id', $site->id)->where('slug', $slug)->exists()) {
            throw new ApiException('VALIDATION_ERROR', 'Esiste gia\' una pagina con questo indirizzo', 422, ['fields' => ['slug' => ['Indirizzo gia\' usato']]]);
        }
        $page = WebsitePage::create([
            'website_id' => $site->id, 'page_type' => $data['page_type'] ?? 'custom', 'title' => $data['title'], 'slug' => $slug,
            'in_menu' => $data['in_menu'] ?? true, 'status' => 'draft', 'sort_order' => $count,
            'draft_content' => ['nodeId' => 'n_'.Str::random(10), 'sections' => []], 'draft_revision' => 1,
        ]);
        WebsitePageVersion::create(['page_id' => $page->id, 'revision' => 1, 'content' => $page->draft_content, 'reason' => 'manual', 'created_by' => request()?->user()?->id]);
        $this->assertDocValid($site);
        $site->update(['draft_updated_at' => now()]);
        return $page;
    }

    public function updatePage(Website $site, WebsitePage $page, array $data): WebsitePage
    {
        if (isset($data['seo_title']) || isset($data['seo_description']) || ! empty($data['noindex'])) {
            $this->gate->ensureEnabled($site->business()->first(), 'seo.advanced');
        }
        if (isset($data['slug']) && $data['slug'] !== $page->slug) {
            if ($page->page_type === 'home') {
                throw new ApiException('VALIDATION_ERROR', 'La home deve restare su /', 422);
            }
            if (WebsitePage::where('website_id', $site->id)->where('slug', $data['slug'])->where('id', '!=', $page->id)->exists()) {
                throw new ApiException('VALIDATION_ERROR', 'Indirizzo gia\' usato', 422, ['fields' => ['slug' => ['Indirizzo gia\' usato']]]);
            }
            if ($site->published_version_id) {
                \App\Models\Redirect::create(['scope' => 'website', 'website_id' => $site->id, 'from_path' => $page->slug, 'to_path' => $data['slug'], 'status_code' => 301, 'is_automatic' => 1]);
            }
        }
        $page->update(array_intersect_key($data, array_flip(['title', 'slug', 'seo_title', 'seo_description', 'noindex', 'in_menu', 'status', 'page_type'])));
        $this->assertDocValid($site);
        $site->update(['draft_updated_at' => now()]);
        return $page;
    }

    public function deletePage(Website $site, WebsitePage $page): void
    {
        if ($page->page_type === 'home') {
            throw ApiException::conflict('HOME_PAGE', 'La home non puo\' essere eliminata');
        }
        $page->update(['slug' => substr($page->slug.'-del-'.$page->id, 0, 150)]);
        $page->delete();
        $site->update(['draft_updated_at' => now()]);
    }

    public function duplicatePage(Business $b, Website $site, WebsitePage $page): WebsitePage
    {
        $this->gate->ensureWithinLimit($b, 'builder.pages.max', WebsitePage::where('website_id', $site->id)->count());
        $content = Doc::reId($page->draft_content);
        $i = 2;
        while (WebsitePage::where('website_id', $site->id)->where('slug', $page->slug.'-copia'.($i > 2 ? '-'.$i : ''))->exists()) { $i++; }
        $copy = WebsitePage::create([
            'website_id' => $site->id, 'page_type' => $page->page_type === 'home' ? 'custom' : $page->page_type, 'title' => $page->title.' (copia)',
            'slug' => ($page->slug === '/' ? '/home' : $page->slug).'-copia'.($i > 2 ? '-'.$i : ''), 'in_menu' => false, 'status' => 'draft',
            'sort_order' => WebsitePage::where('website_id', $site->id)->max('sort_order') + 1, 'draft_content' => $content, 'draft_revision' => 1,
        ]);
        WebsitePageVersion::create(['page_id' => $copy->id, 'revision' => 1, 'content' => $content, 'reason' => 'manual', 'created_by' => request()?->user()?->id]);
        return $copy;
    }

    public function reorderPages(Website $site, array $ids): void
    {
        DB::transaction(function () use ($site, $ids) {
            foreach (array_values($ids) as $i => $id) {
                WebsitePage::where('website_id', $site->id)->whereKey($id)->update(['sort_order' => $i]);
            }
            $site->update(['draft_updated_at' => now()]);
        });
    }

    /**
     * Salvataggio contenuto pagina con lock ottimistico: base_revision deve coincidere con draft_revision,
     * altrimenti 409 REVISION_CONFLICT (un altro utente/scheda ha salvato nel frattempo).
     */
    public function saveContent(Business $b, Website $site, WebsitePage $page, array $sections, int $baseRevision, string $reason = 'autosave'): WebsitePage
    {
        return DB::transaction(function () use ($b, $site, $page, $sections, $baseRevision, $reason) {
            $locked = WebsitePage::whereKey($page->id)->lockForUpdate()->first();
            if ($locked->draft_revision !== $baseRevision) {
                throw ApiException::conflict('REVISION_CONFLICT', 'La pagina e\' stata modificata da un\'altra sessione', ['current_revision' => $locked->draft_revision]);
            }
            $content = ['nodeId' => $locked->draft_content['nodeId'] ?? 'n_'.Str::random(10), 'sections' => $sections];
            $locked->draft_content = $content;
            $this->schema->assertValid($this->assemble($site, 'draft', [$locked->id => $locked]));
            $locked->draft_revision = $baseRevision + 1;
            $locked->save();
            WebsitePageVersion::create(['page_id' => $locked->id, 'revision' => $locked->draft_revision, 'content' => $content, 'reason' => $reason, 'created_by' => request()?->user()?->id]);
            $this->prunePageVersions($b, $locked);
            $site->update(['draft_updated_at' => now()]);
            return $locked;
        });
    }

    private function prunePageVersions(Business $b, WebsitePage $page): void
    {
        $keep = max(10, $this->gate->limit($b, 'builder.versions.max') * 5);
        $ids = WebsitePageVersion::where('page_id', $page->id)->orderByDesc('revision')->skip($keep)->take(500)->pluck('id');
        if ($ids->isNotEmpty()) {
            WebsitePageVersion::whereIn('id', $ids)->where('reason', 'autosave')->delete();
        }
    }

    public function history(WebsitePage $page)
    {
        return WebsitePageVersion::where('page_id', $page->id)->orderByDesc('revision')->limit(100)->get(['id', 'revision', 'reason', 'created_by', 'created_at']);
    }

    public function restoreRevision(Business $b, Website $site, WebsitePage $page, int $revision): WebsitePage
    {
        $v = WebsitePageVersion::where('page_id', $page->id)->where('revision', $revision)->firstOrFail();
        return $this->saveContent($b, $site, $page, $v->content['sections'] ?? [], $page->draft_revision, 'restore');
    }

    // -------------------------------------------------------------- documento, pubblicazione
    /**
     * Assembla il documento sito (schema v1) dalle bozze o dalle sole pagine pubblicabili.
     * @param array<int,WebsitePage> $override pagine con contenuto non ancora salvato (validazione pre-salvataggio)
     */
    public function assemble(Website $site, string $mode = 'draft', array $override = []): array
    {
        $business = Business::withoutGlobalScopes()->findOrFail($site->business_id);
        $pages = WebsitePage::where('website_id', $site->id)->orderBy('sort_order')->get()->map(fn ($p) => $override[$p->id] ?? $p);
        $s = $site->settings ?? [];
        $siteSettings = array_intersect_key($s['site'] ?? [], array_flip(['language', 'favicon', 'cookieBanner', 'analytics', 'headerNodeId', 'footerNodeId', 'showPlatformBadge']));
        $docPages = $pages->filter(fn ($p) => $mode === 'draft' || $p->status !== 'hidden')->map(function ($p) {
            $seo = array_filter(['title' => $p->seo_title, 'description' => $p->seo_description, 'noindex' => $p->noindex ?: null], fn ($v) => $v !== null && $v !== '');
            $page = ['id' => $p->draft_content['nodeId'] ?? 'n_p'.str_pad((string) $p->id, 8, '0', STR_PAD_LEFT), 'slug' => $p->slug, 'title' => $p->title, 'type' => $p->page_type,
                'status' => $p->status === 'hidden' ? 'hidden' : 'published', 'inMenu' => (bool) $p->in_menu, 'sections' => $p->draft_content['sections'] ?? []];
            if ($seo) { $page['seo'] = $seo; }
            return $page;
        })->values()->all();
        $nodeIds = json_encode($docPages);
        foreach (['headerNodeId', 'footerNodeId'] as $k) {
            if (isset($siteSettings[$k]) && ! str_contains($nodeIds, '"'.$siteSettings[$k].'"')) { unset($siteSettings[$k]); }
        }
        return [
            'schemaVersion' => 1,
            'website' => array_filter(['uuid' => $site->uuid, 'businessRef' => $business->uuid, 'templateCode' => $site->template?->code]),
            'theme' => $s['theme'] ?? self::DEFAULT_THEME,
            'settings' => $siteSettings,
            'pages' => $docPages ?: [['id' => 'n_emptyhome', 'slug' => '/', 'title' => 'Home', 'type' => 'home', 'sections' => []]],
        ];
    }

    private function assertDocValid(Website $site): void
    {
        $this->schema->assertValid($this->assemble($site, 'draft'));
    }

    public function publish(Business $b, Website $site, ?string $note = null): WebsiteVersion
    {
        $this->gate->ensureEnabled($b, 'builder.enabled');
        if ($b->status === 'suspended' || $site->status === 'suspended') {
            throw new ApiException('FORBIDDEN', 'Sito o attivita\' sospesi', 403);
        }
        $doc = $this->assemble($site, 'live');
        $this->schema->assertValid($doc);
        return DB::transaction(function () use ($b, $site, $doc, $note) {
            $number = (int) WebsiteVersion::where('website_id', $site->id)->max('version_number') + 1;
            $json = Doc::json($doc);
            $v = WebsiteVersion::create([
                'website_id' => $site->id, 'version_number' => $number, 'schema_version' => 1, 'snapshot' => json_decode($json, true),
                'checksum' => hash('sha256', $json), 'note' => $note, 'published_by' => request()?->user()?->id, 'published_at' => now(),
            ]);
            WebsitePage::where('website_id', $site->id)->where('status', 'draft')->update(['status' => 'published']);
            $site->update(['status' => 'published', 'published_version_id' => $v->id, 'published_at' => now()]);
            $this->pruneSiteVersions($b, $site);
            $this->audit->log('website.published', $site, [], ['version' => $number], $b->id);
            return $v;
        });
    }

    private function pruneSiteVersions(Business $b, Website $site): void
    {
        $max = $this->gate->limit($b, 'builder.versions.max');
        if ($max === -1 || $max <= 0) { return; }
        $old = WebsiteVersion::where('website_id', $site->id)->where('id', '!=', $site->published_version_id)->orderByDesc('version_number')->skip($max - 1)->take(1000)->pluck('id');
        if ($old->isNotEmpty()) { WebsiteVersion::whereIn('id', $old)->delete(); }
    }

    public function delete(Website $site): void
    {
        // soft delete: il sottodominio resta riservato e lo storico versioni rimane
        $site->update(['status' => 'unpublished']);
        $site->delete();
        $this->audit->log('website.deleted', $site, [], [], $site->business_id);
    }

    public function unpublish(Website $site): Website
    {
        $site->update(['status' => 'unpublished']);
        $this->audit->log('website.unpublished', $site, [], [], $site->business_id);
        return $site;
    }

    public function versions(Website $site)
    {
        return WebsiteVersion::where('website_id', $site->id)->orderByDesc('version_number')->get(['id', 'version_number', 'note', 'published_by', 'published_at', 'restored_from_id', 'checksum'])
            ->map(fn ($v) => $v->toArray() + ['is_live' => $v->id === $site->published_version_id]);
    }

    // -------------------------------------------------------------- hosting FTP
    /** Config FTP mascherata per le API (mai la password in chiaro). */
    public function presentFtp(Website $site): ?array
    {
        $ftp = $site->settings['site']['ftp'] ?? null;
        if (! is_array($ftp) || empty($ftp['host'])) {
            return null;
        }
        return [
            'host' => (string) ($ftp['host'] ?? ''),
            'port' => (int) ($ftp['port'] ?? (($ftp['protocol'] ?? 'ftp') === 'sftp' ? 22 : 21)),
            'username' => (string) ($ftp['username'] ?? ''),
            'password_set' => ! empty($ftp['password']),
            'root_path' => (string) ($ftp['root_path'] ?? '/'),
            'protocol' => in_array($ftp['protocol'] ?? 'ftp', ['ftp', 'ftps', 'sftp'], true) ? $ftp['protocol'] : 'ftp',
            'passive' => (bool) ($ftp['passive'] ?? true),
        ];
    }

    public function saveFtp(Website $site, array $data): array
    {
        $settings = $site->settings ?? [];
        $current = $settings['site']['ftp'] ?? [];
        $protocol = $data['protocol'] ?? ($current['protocol'] ?? 'ftp');
        $defaultPort = $protocol === 'sftp' ? 22 : 21;
        $ftp = [
            'host' => trim((string) ($data['host'] ?? '')),
            'port' => (int) ($data['port'] ?? $defaultPort),
            'username' => trim((string) ($data['username'] ?? '')),
            'root_path' => trim((string) ($data['root_path'] ?? '/')) ?: '/',
            'protocol' => $protocol,
            'passive' => array_key_exists('passive', $data) ? (bool) $data['passive'] : (bool) ($current['passive'] ?? true),
        ];
        if ($ftp['host'] === '' || $ftp['username'] === '') {
            throw new ApiException('VALIDATION_ERROR', 'Host e username FTP sono obbligatori', 422, [
                'fields' => array_filter([
                    'host' => $ftp['host'] === '' ? ['Obbligatorio'] : null,
                    'username' => $ftp['username'] === '' ? ['Obbligatorio'] : null,
                ]),
            ]);
        }
        $password = isset($data['password']) ? (string) $data['password'] : '';
        if ($password !== '') {
            $ftp['password'] = Crypt::encryptString($password);
        } elseif (! empty($current['password'])) {
            $ftp['password'] = $current['password'];
        } else {
            throw new ApiException('VALIDATION_ERROR', 'Password FTP obbligatoria alla prima configurazione', 422, [
                'fields' => ['password' => ['Obbligatoria']],
            ]);
        }
        $settings['site'] = array_merge($settings['site'] ?? [], ['ftp' => $ftp]);
        $site->settings = $settings;
        $site->save();
        $this->audit->log('website.ftp_saved', $site, [], ['host' => $ftp['host'], 'protocol' => $ftp['protocol']], $site->business_id);
        return $this->presentFtp($site->fresh());
    }

    public function testFtp(Website $site): array
    {
        $disk = $this->ftpDisk($site);
        try {
            $listing = $disk->files('/');
            $dirs = $disk->directories('/');
            return [
                'ok' => true,
                'message' => 'Connessione riuscita',
                'entries' => count($listing) + count($dirs),
            ];
        } catch (\Throwable $e) {
            Log::warning('website.ftp_test_failed', ['website_id' => $site->id, 'error' => $e->getMessage()]);
            throw new ApiException('FTP_CONNECTION_FAILED', 'Connessione FTP non riuscita: verifica host, credenziali e firewall', 422);
        }
    }

    /**
     * Esporta le pagine HTML (snapshot pubblicato se disponibile, altrimenti bozza) e le carica via FTP/SFTP.
     * @return array{uploaded:int, files:string[]}
     */
    public function publishToFtp(Business $b, Website $site): array
    {
        $this->gate->ensureEnabled($b, 'builder.enabled');
        $this->ftpConfigOrFail($site);
        $public = app(PublicSiteService::class);
        $mode = ($site->status === 'published' && $site->published_version_id) ? 'live' : 'draft';
        $doc = $mode === 'live' ? $public->snapshot($site)['doc'] : $this->assemble($site, 'draft');
        $pages = collect($doc['pages'])->filter(fn ($p) => ($p['status'] ?? 'published') !== 'hidden');
        if ($pages->isEmpty()) {
            throw new ApiException('VALIDATION_ERROR', 'Nessuna pagina da pubblicare', 422);
        }
        $disk = $this->ftpDisk($site);
        $uploaded = [];
        try {
            foreach ($pages as $p) {
                $path = $p['slug'] === '/' ? '/' : $p['slug'];
                $out = $public->render($site, $path, $mode, '');
                if (($out['status'] ?? 500) >= 400) {
                    continue;
                }
                $relative = $p['slug'] === '/' ? 'index.html' : trim($p['slug'], '/').'/index.html';
                $disk->put($relative, $out['html']);
                $uploaded[] = $relative;
            }
            if (! $uploaded) {
                throw new ApiException('FTP_PUBLISH_FAILED', 'Nessuna pagina renderizzata correttamente', 422);
            }
            $this->audit->log('website.ftp_published', $site, [], ['files' => count($uploaded), 'mode' => $mode], $b->id);
            return ['uploaded' => count($uploaded), 'files' => $uploaded, 'mode' => $mode];
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::warning('website.ftp_publish_failed', ['website_id' => $site->id, 'error' => $e->getMessage()]);
            throw new ApiException('FTP_PUBLISH_FAILED', 'Pubblicazione su hosting non riuscita. Controlla la connessione FTP.', 422);
        }
    }

    private function ftpConfigOrFail(Website $site): array
    {
        $ftp = $site->settings['site']['ftp'] ?? null;
        if (! is_array($ftp) || empty($ftp['host']) || empty($ftp['username']) || empty($ftp['password'])) {
            throw new ApiException('FTP_NOT_CONFIGURED', 'Configura prima le credenziali FTP in Hosting FTP', 422);
        }
        return $ftp;
    }

    private function ftpDisk(Website $site)
    {
        $ftp = $this->ftpConfigOrFail($site);
        try {
            $password = Crypt::decryptString($ftp['password']);
        } catch (\Throwable) {
            throw new ApiException('FTP_NOT_CONFIGURED', 'Password FTP non valida: salvala di nuovo', 422);
        }
        $protocol = $ftp['protocol'] ?? 'ftp';
        $root = (string) ($ftp['root_path'] ?? '/');
        if ($protocol === 'sftp') {
            return Storage::build([
                'driver' => 'sftp',
                'host' => $ftp['host'],
                'username' => $ftp['username'],
                'password' => $password,
                'port' => (int) ($ftp['port'] ?? 22),
                'root' => $root,
                'timeout' => 30,
            ]);
        }
        return Storage::build([
            'driver' => 'ftp',
            'host' => $ftp['host'],
            'username' => $ftp['username'],
            'password' => $password,
            'port' => (int) ($ftp['port'] ?? 21),
            'root' => $root,
            'passive' => (bool) ($ftp['passive'] ?? true),
            'ssl' => $protocol === 'ftps',
            'timeout' => 30,
        ]);
    }

    /** Ripristino: lo snapshot torna nelle bozze (nuova revisione) e viene ripubblicato come nuova versione. */
    public function restoreVersion(Business $b, Website $site, int $versionId): WebsiteVersion
    {
        $v = WebsiteVersion::where('website_id', $site->id)->findOrFail($versionId);
        return DB::transaction(function () use ($b, $site, $v) {
            $snap = $v->snapshot;
            $existing = WebsitePage::where('website_id', $site->id)->get();
            foreach ($snap['pages'] as $i => $p) {
                $page = $existing->first(fn ($e) => ($e->draft_content['nodeId'] ?? null) === $p['id']) ?? $existing->firstWhere('slug', $p['slug']);
                if (! $page) {
                    $page = WebsitePage::create(['website_id' => $site->id, 'page_type' => $p['type'], 'title' => $p['title'], 'slug' => $p['slug'], 'status' => 'draft', 'sort_order' => $i,
                        'draft_content' => ['nodeId' => $p['id'], 'sections' => []], 'draft_revision' => 0]);
                }
                $page->update(['title' => $p['title'], 'slug' => $p['slug'], 'in_menu' => $p['inMenu'] ?? true, 'sort_order' => $i]);
                $content = ['nodeId' => $p['id'], 'sections' => $p['sections']];
                $page->update(['draft_content' => $content, 'draft_revision' => $page->draft_revision + 1]);
                WebsitePageVersion::create(['page_id' => $page->id, 'revision' => $page->draft_revision, 'content' => $content, 'reason' => 'restore', 'created_by' => request()?->user()?->id]);
            }
            $settings = $site->settings ?? [];
            $settings['theme'] = $snap['theme'];
            $settings['site'] = array_merge($settings['site'] ?? [], $snap['settings'] ?? []);
            $site->update(['settings' => $settings]);
            $new = $this->publish($b, $site->fresh(), 'Ripristino della versione '.$v->version_number);
            $new->update(['restored_from_id' => $v->id]);
            return $new;
        });
    }
}

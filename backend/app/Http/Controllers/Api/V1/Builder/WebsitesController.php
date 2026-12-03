<?php

namespace App\Http\Controllers\Api\V1\Builder;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Redirect;
use App\Models\Website;
use App\Models\WebsiteDomain;
use App\Models\WebsiteFormSubmission;
use App\Models\WebsitePage;
use App\Models\WebsiteVersion;
use App\Services\Billing\EntitlementService;
use App\Services\Builder\Doc;
use App\Services\Builder\PreviewService;
use App\Services\Builder\PublicSiteService;
use App\Services\Builder\WebsiteService;
use App\Services\Domains\DomainService;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Request;

/** Website Builder (/websites/*): sempre nel contesto dell'attivita' corrente (X-Business-Id). */
class WebsitesController extends Controller
{
    public function __construct(
        private TenantContext $ctx,
        private WebsiteService $sites,
        private DomainService $domains,
        private PreviewService $preview,
        private PublicSiteService $public,
        private EntitlementService $entitlements,
    ) {}

    private function site(int $id): Website
    {
        return $this->sites->find($this->ctx->business(), $id);
    }

    private function page(Website $site, int $pageId): WebsitePage
    {
        return WebsitePage::where('website_id', $site->id)->findOrFail($pageId);
    }

    private function present(Website $s): array
    {
        $base = config('insegna.sites_base_domain');
        $siteSettings = $s->settings['site'] ?? [];
        // FTP: esponi solo password_set, mai la password cifrata
        unset($siteSettings['ftp']);
        $ftp = $this->sites->presentFtp($s);
        if ($ftp) {
            $siteSettings['ftp'] = $ftp;
        }
        return $s->only(['id', 'uuid', 'name', 'slug', 'status', 'schema_version', 'published_at', 'draft_updated_at', 'created_at']) + [
            'template_code' => $s->template?->code,
            'theme' => Doc::objectify($s->settings['theme'] ?? WebsiteService::DEFAULT_THEME, 'theme'),
            'site_settings' => Doc::objectify($siteSettings, 'settings'),
            'ftp' => $ftp,
            'subdomain_url' => 'https://'.$s->slug.'.'.$base,
            'local_url' => url('/sites/'.$s->slug),
            'public_url' => $this->public->canonicalBase($s),
            'published_version' => $s->published_version_id ? WebsiteVersion::whereKey($s->published_version_id)->value('version_number') : null,
            'has_unpublished_changes' => $s->status !== 'published' || ($s->draft_updated_at && $s->published_at && $s->draft_updated_at->gt($s->published_at)),
        ];
    }

    private function presentPage(WebsitePage $p, bool $content = false): array
    {
        $a = $p->only(['id', 'website_id', 'page_type', 'title', 'slug', 'seo_title', 'seo_description', 'noindex', 'in_menu', 'status', 'sort_order', 'draft_revision', 'updated_at']);
        if ($content) {
            $a['content'] = Doc::objectify($p->draft_content);
        }
        return $a;
    }

    public function index()
    {
        return ApiResponse::ok($this->sites->list($this->ctx->business())->map(fn ($s) => $this->present($s)));
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'name' => 'nullable|string|max:150',
            'slug' => ['nullable', 'string', 'min:3', 'max:63', 'regex:/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/'],
            'template_code' => 'nullable|string|exists:website_templates,code',
        ]);
        return ApiResponse::created($this->present($this->sites->create($this->ctx->business(), $data)));
    }

    public function show(int $id)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->present($s) + [
            'pages' => $this->sites->pages($s)->map(fn ($p) => $this->presentPage($p)),
            'limits' => [
                'pages_max' => $this->entitlements->features($this->ctx->business())['builder.pages.max'] ?? 0,
                'versions_max' => $this->entitlements->features($this->ctx->business())['builder.versions.max'] ?? 0,
                'custom_domain' => (bool) ($this->entitlements->features($this->ctx->business())['domain.custom'] ?? false),
                'branding_remove' => (bool) ($this->entitlements->features($this->ctx->business())['branding.remove'] ?? false),
                'premium_templates' => (bool) ($this->entitlements->features($this->ctx->business())['builder.templates.premium'] ?? false),
            ],
        ]);
    }

    public function update(Request $r, int $id)
    {
        $data = $r->validate([
            'name' => 'sometimes|string|max:150',
            'site_settings' => 'sometimes|array',
            'site_settings.language' => 'sometimes|in:it,en,de,fr,es',
            'site_settings.cookieBanner' => 'sometimes|boolean',
            'site_settings.showPlatformBadge' => 'sometimes|boolean',
            'site_settings.headerNodeId' => 'sometimes|nullable|string|max:40',
            'site_settings.footerNodeId' => 'sometimes|nullable|string|max:40',
            'site_settings.analytics' => 'sometimes|array',
            'site_settings.analytics.ga4MeasurementId' => ['sometimes', 'nullable', 'regex:/^G-[A-Z0-9]{4,20}$/'],
            'site_settings.favicon' => 'sometimes|nullable|array',
        ]);
        if (isset($data['site_settings'])) {
            $data['site_settings'] = array_filter($data['site_settings'], fn ($v) => $v !== null);
        }
        return ApiResponse::ok($this->present($this->sites->update($this->site($id), $data)));
    }

    public function destroy(int $id)
    {
        $this->sites->delete($this->site($id));
        return ApiResponse::ok(['deleted' => true]);
    }

    public function theme(int $id)
    {
        return ApiResponse::ok(Doc::objectify($this->sites->theme($this->site($id)), 'theme'));
    }

    public function updateTheme(Request $r, int $id)
    {
        $site = $this->site($id);
        $r->validate(['colors' => 'required|array', 'typography' => 'required|array']);
        $theme = array_filter($r->only(['colors', 'typography', 'radius', 'spacing', 'buttonStyle', 'mode']), fn ($v) => $v !== null);
        return ApiResponse::ok(Doc::objectify($this->sites->updateTheme($site, $theme), 'theme'));
    }

    public function applyTemplate(Request $r, int $id)
    {
        $data = $r->validate(['template_code' => 'required|string|exists:website_templates,code']);
        $s = $this->sites->applyTemplate($this->ctx->business(), $this->site($id), $data['template_code']);
        return ApiResponse::ok($this->present($s) + ['pages' => $this->sites->pages($s)->map(fn ($p) => $this->presentPage($p))]);
    }

    // ---------- pagine
    public function pages(int $id)
    {
        return ApiResponse::ok($this->sites->pages($this->site($id))->map(fn ($p) => $this->presentPage($p)));
    }

    private function pageRules(bool $create): array
    {
        return [
            'title' => ($create ? 'required' : 'sometimes').'|string|max:150',
            'slug' => ['sometimes', 'string', 'max:150', 'regex:/^\/([a-z0-9-]+(\/[a-z0-9-]+)*)?$/'],
            'page_type' => 'sometimes|in:home,about,services,products,gallery,contacts,reviews,faq,custom',
            'seo_title' => 'sometimes|nullable|string|max:70',
            'seo_description' => 'sometimes|nullable|string|max:170',
            'noindex' => 'sometimes|boolean',
            'in_menu' => 'sometimes|boolean',
            'status' => 'sometimes|in:draft,published,hidden',
        ];
    }

    public function storePage(Request $r, int $id)
    {
        $data = $r->validate($this->pageRules(true));
        if (($data['page_type'] ?? null) === 'home') { $data['page_type'] = 'custom'; }
        return ApiResponse::created($this->presentPage($this->sites->createPage($this->ctx->business(), $this->site($id), $data), true));
    }

    public function showPage(int $id, int $pageId)
    {
        return ApiResponse::ok($this->presentPage($this->page($this->site($id), $pageId), true));
    }

    public function updatePage(Request $r, int $id, int $pageId)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->presentPage($this->sites->updatePage($s, $this->page($s, $pageId), $r->validate($this->pageRules(false)))));
    }

    public function destroyPage(int $id, int $pageId)
    {
        $s = $this->site($id);
        $this->sites->deletePage($s, $this->page($s, $pageId));
        return ApiResponse::ok(['deleted' => true]);
    }

    public function reorderPages(Request $r, int $id)
    {
        $data = $r->validate(['ids' => 'required|array|min:1', 'ids.*' => 'integer']);
        $s = $this->site($id);
        $this->sites->reorderPages($s, $data['ids']);
        return ApiResponse::ok($this->sites->pages($s)->map(fn ($p) => $this->presentPage($p)));
    }

    public function saveContent(Request $r, int $id, int $pageId)
    {
        $data = $r->validate(['base_revision' => 'required|integer|min:0', 'content' => 'required|array', 'content.sections' => 'present|array', 'reason' => 'sometimes|in:autosave,manual']);
        $s = $this->site($id);
        $p = $this->sites->saveContent($this->ctx->business(), $s, $this->page($s, $pageId), $data['content']['sections'], (int) $data['base_revision'], $data['reason'] ?? 'autosave');
        return ApiResponse::ok($this->presentPage($p, true));
    }

    public function duplicatePage(int $id, int $pageId)
    {
        $s = $this->site($id);
        return ApiResponse::created($this->presentPage($this->sites->duplicatePage($this->ctx->business(), $s, $this->page($s, $pageId))));
    }

    public function history(int $id, int $pageId)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->sites->history($this->page($s, $pageId)));
    }

    public function restoreRevision(int $id, int $pageId, int $revision)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->presentPage($this->sites->restoreRevision($this->ctx->business(), $s, $this->page($s, $pageId), $revision), true));
    }

    // ---------- anteprima / pubblicazione / versioni
    public function preview(Request $r, int $id)
    {
        $s = $this->site($id);
        $doc = $this->sites->assemble($s, 'draft');
        return ApiResponse::ok($this->preview->issue($s, $r->user()?->id) + ['payload' => $this->public->payload($s, $doc, null)]);
    }

    public function publish(Request $r, int $id)
    {
        $data = $r->validate(['note' => 'nullable|string|max:255']);
        $s = $this->site($id);
        $v = $this->sites->publish($this->ctx->business(), $s, $data['note'] ?? null);
        return ApiResponse::ok(['version' => $v->only(['id', 'version_number', 'note', 'published_at', 'checksum']), 'website' => $this->present($s->fresh())]);
    }

    public function saveFtp(Request $r, int $id)
    {
        $data = $r->validate([
            'host' => 'required|string|max:253',
            'port' => 'sometimes|integer|min:1|max:65535',
            'username' => 'required|string|max:191',
            'password' => 'nullable|string|max:500',
            'root_path' => 'sometimes|nullable|string|max:500',
            'protocol' => 'sometimes|in:ftp,ftps,sftp',
            'passive' => 'sometimes|boolean',
        ]);
        return ApiResponse::ok($this->sites->saveFtp($this->site($id), $data));
    }

    public function testFtp(int $id)
    {
        return ApiResponse::ok($this->sites->testFtp($this->site($id)));
    }

    public function publishFtp(int $id)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->sites->publishToFtp($this->ctx->business(), $s));
    }

    public function unpublish(int $id)
    {
        return ApiResponse::ok($this->present($this->sites->unpublish($this->site($id))));
    }

    public function versions(int $id)
    {
        return ApiResponse::ok($this->sites->versions($this->site($id)));
    }

    public function version(int $id, int $versionId)
    {
        $v = WebsiteVersion::where('website_id', $this->site($id)->id)->findOrFail($versionId);
        return ApiResponse::ok($v->only(['id', 'version_number', 'note', 'published_at', 'checksum', 'restored_from_id']) + ['snapshot' => Doc::objectify($v->snapshot)]);
    }

    public function restoreVersion(int $id, int $versionId)
    {
        $s = $this->site($id);
        $v = $this->sites->restoreVersion($this->ctx->business(), $s, $versionId);
        return ApiResponse::ok(['version' => $v->only(['id', 'version_number', 'note', 'published_at', 'restored_from_id']), 'website' => $this->present($s->fresh())]);
    }

    // ---------- domini
    private function domain(Website $s, int $domainId): WebsiteDomain
    {
        return WebsiteDomain::where('website_id', $s->id)->findOrFail($domainId);
    }

    public function domains(int $id)
    {
        return ApiResponse::ok($this->domains->list($this->site($id)));
    }

    public function storeDomain(Request $r, int $id)
    {
        $data = $r->validate(['hostname' => 'required|string|max:253', 'redirect_www' => 'sometimes|boolean']);
        return ApiResponse::created($this->domains->present($this->domains->add($this->ctx->business(), $this->site($id), $data)));
    }

    public function showDomain(int $id, int $domainId)
    {
        return ApiResponse::ok($this->domains->present($this->domain($this->site($id), $domainId)));
    }

    public function destroyDomain(int $id, int $domainId)
    {
        $this->domains->remove($this->domain($this->site($id), $domainId));
        return ApiResponse::ok(['deleted' => true]);
    }

    public function verifyDomain(int $id, int $domainId)
    {
        return ApiResponse::ok($this->domains->present($this->domains->verify($this->domain($this->site($id), $domainId))));
    }

    public function primaryDomain(int $id, int $domainId)
    {
        $s = $this->site($id);
        return ApiResponse::ok($this->domains->present($this->domains->makePrimary($s, $this->domain($s, $domainId))));
    }

    // ---------- messaggi dei moduli
    public function submissions(Request $r, int $id)
    {
        $q = WebsiteFormSubmission::where('website_id', $this->site($id)->id)->orderByDesc('id');
        if ($r->filled('status')) { $q->where('status', $r->query('status')); } else { $q->where('status', '!=', 'spam'); }
        return ApiResponse::paginated($q->paginate(min(100, (int) $r->query('per_page', 20))));
    }

    public function updateSubmission(Request $r, int $id, int $submissionId)
    {
        $data = $r->validate(['status' => 'required|in:new,read,archived,spam']);
        $sub = WebsiteFormSubmission::where('website_id', $this->site($id)->id)->findOrFail($submissionId);
        $sub->update($data);
        return ApiResponse::ok($sub);
    }

    // ---------- redirect
    public function redirects(int $id)
    {
        return ApiResponse::ok(Redirect::where('scope', 'website')->where('website_id', $this->site($id)->id)->orderByDesc('id')->get());
    }

    public function storeRedirect(Request $r, int $id)
    {
        $data = $r->validate([
            'from_path' => ['required', 'string', 'max:500', 'regex:/^\/[^\s]*$/'],
            'to_path' => ['required', 'string', 'max:500', 'regex:/^(\/[^\s]*|https?:\/\/[^\s]+)$/'],
            'status_code' => 'sometimes|in:301,302,307,308,410',
        ]);
        $s = $this->site($id);
        if (Redirect::where('scope', 'website')->where('website_id', $s->id)->where('from_path', $data['from_path'])->exists()) {
            throw ApiException::conflict('REDIRECT_EXISTS', 'Esiste gia\' un reindirizzamento per questo percorso');
        }
        return ApiResponse::created(Redirect::create($data + ['scope' => 'website', 'website_id' => $s->id, 'status_code' => $data['status_code'] ?? 301]));
    }

    public function destroyRedirect(int $id, int $redirectId)
    {
        Redirect::where('scope', 'website')->where('website_id', $this->site($id)->id)->findOrFail($redirectId)->delete();
        return ApiResponse::ok(['deleted' => true]);
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Website;
use App\Services\Builder\PreviewService;
use App\Services\Builder\PublicSiteService;
use App\Services\Analytics\VisitorLocationService;
use Illuminate\Http\Request;

/**
 * Siti pubblicati serviti come HTML statico dal renderer unico:
 *  - {slug}.insegna.site e domini personalizzati verificati (host risolto dalla richiesta)
 *  - /sites/{slug}/{path?} per lo sviluppo locale
 *  - /preview/{token}/{path?} anteprima bozza (noindex)
 */
class SiteController extends Controller
{
    public function __construct(private PublicSiteService $public, private PreviewService $preview) {}

    private function html(array $out, array $headers = [])
    {
        $all = array_filter($headers + [
            'Content-Type' => 'text/html; charset=utf-8',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'strict-origin-when-cross-origin',
            'X-Frame-Options' => 'SAMEORIGIN',
            'Permissions-Policy' => 'camera=(), microphone=(), geolocation=()',
        ], fn ($v) => $v !== null);
        return response($out['html'], $out['status'])->withHeaders($all);
    }

    private function serve(Request $r, Website $site, string $path, string $basePath)
    {
        if ($red = $this->public->findRedirect($site, $path)) {
            if ($red->status_code === 410) { abort(410); }
            $to = str_starts_with($red->to_path, 'http') ? $red->to_path : $basePath.$red->to_path;
            return redirect($to, $red->status_code);
        }
        $out = $this->public->render($site, $path, 'live', $basePath, $r);
        $etag = '"'.substr(sha1($out['html']), 0, 32).'"';
        if ($r->headers->get('If-None-Match') === $etag) {
            return response('', 304, ['ETag' => $etag]);
        }
        return $this->html($out, ['Cache-Control' => 'public, max-age=300', 'ETag' => $etag]);
    }

    public function host(Request $r, ?string $path = null)
    {
        $res = $this->public->resolveHost($r->getHost());
        abort_unless($res, 404);
        if ($path === 'robots.txt' || $path === 'sitemap.xml') {
            return $this->seoFile($res['website'], $path);
        }
        if ($res['redirect']) {
            return redirect($res['redirect'].'/'.ltrim((string) $path, '/'), 301);
        }
        return $this->serve($r, $res['website'], '/'.ltrim((string) $path, '/'), '');
    }

    /** robots.txt e sitemap.xml del sito pubblicato (pagine dello snapshot, escluse quelle noindex/nascoste). */
    public function seoFile(Website $site, string $file)
    {
        $base = $this->public->canonicalBase($site);
        if ($file === 'robots.txt') {
            return response("User-agent: *\nAllow: /\nSitemap: $base/sitemap.xml\n", 200, ['Content-Type' => 'text/plain; charset=utf-8']);
        }
        $doc = $this->public->snapshot($site)['doc'];
        $xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
        foreach ($doc['pages'] as $p) {
            if (($p['status'] ?? 'published') === 'hidden' || ($p['seo']['noindex'] ?? false)) { continue; }
            $xml .= '<url><loc>'.htmlspecialchars($base.($p['slug'] === '/' ? '/' : $p['slug'])).'</loc><lastmod>'.optional($site->published_at)->toDateString().'</lastmod></url>';
        }
        return response($xml.'</urlset>', 200, ['Content-Type' => 'application/xml; charset=utf-8']);
    }

    private function siteFor(Request $r, ?string $slug): Website
    {
        $site = $slug ? $this->public->live($slug) : ($this->public->resolveHost($r->getHost())['website'] ?? null);
        abort_unless($site, 404);
        return $site;
    }

    /** POST {sito}/_site/forms/{componentId}: invio modulo contatti dal sito pubblicato. */
    public function form(Request $r, string $componentId, ?string $slug = null)
    {
        $r->validate(['fields' => 'required|array']);
        $this->public->submitForm($this->siteFor($r, $slug), $componentId, $r->input('fields'), $r);
        return response()->json(['success' => true, 'data' => ['message' => 'Messaggio inviato']], 202);
    }

    /** POST {sito}/_site/events: click su telefono/WhatsApp/indicazioni dal sito (statistiche). */
    public function event(Request $r, ?string $slug = null)
    {
        $data = json_decode($r->getContent(), true) ?: $r->all();
        $type = $data['type'] ?? '';
        if (! in_array($type, ['phone_click', 'whatsapp_click', 'email_click', 'directions_click', 'website_click', 'share_click'], true)) {
            return response()->noContent(422);
        }
        $site = $this->siteFor($r, $slug);
        app(\App\Services\Business\StatsService::class)->track($site->business_id, $type, 'website',
            hash('sha256', $r->ip().'|'.$r->userAgent().'|'.now()->toDateString().'|'.config('app.key')), $r->headers->get('referer'), (string) $r->userAgent(), $site->id,
            app(VisitorLocationService::class)->fromRequest($r, $data));
        return response()->noContent(202);
    }

    public function local(Request $r, string $slug, ?string $path = null)
    {
        $site = $this->public->live($slug);
        abort_unless($site, 404, 'Sito non pubblicato');
        return $this->serve($r, $site, '/'.ltrim((string) $path, '/'), '/sites/'.$slug);
    }

    public function preview(Request $r, string $token, ?string $path = null)
    {
        $site = $this->preview->website($token);
        abort_unless($site, 404, 'Anteprima scaduta o non valida');
        $out = $this->public->render($site, '/'.ltrim((string) $path, '/'), 'preview', '/preview/'.$token);
        return $this->html($out, ['Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex, nofollow', 'X-Frame-Options' => null,
            // l'anteprima viene mostrata in un iframe dal builder (frontend su altra origine)
            'Content-Security-Policy' => "frame-ancestors 'self' ".rtrim(config('app.frontend_url'), '/')]);
    }
}

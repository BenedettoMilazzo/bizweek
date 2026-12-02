<?php

namespace App\Services\Seo;

use App\Models\Business;
use App\Models\Category;
use App\Models\CmsPage;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/** Sitemap del portale (schede pubblicate, categorie, landing categoria+citta' con risultati, pagine CMS). */
class SitemapService
{
    public function xml(): string
    {
        return Cache::remember('seo:sitemap', 3600, function () {
            $base = rtrim(config('app.frontend_url'), '/');
            $urls = [[$base.'/', now()->toDateString(), '1.0']];
            Category::where('is_active', 1)->orderBy('path')->get(['slug', 'updated_at'])->each(function ($c) use (&$urls, $base) { $urls[] = [$base.'/categorie/'.$c->slug, optional($c->updated_at)->toDateString(), '0.7']; });
            Business::where('status', 'published')->where('seo_noindex', 0)->orderBy('id')->limit(45000)->get(['slug', 'updated_at'])
                ->each(function ($b) use (&$urls, $base) { $urls[] = [$base.'/attivita/'.$b->slug, optional($b->updated_at)->toDateString(), '0.8']; });
            // landing "categoria a citta'" solo dove esistono attivita' pubblicate (niente pagine vuote)
            DB::table('businesses as b')->join('business_categories as bc', 'bc.business_id', '=', 'b.id')->join('categories as c', 'c.id', '=', 'bc.category_id')
                ->join('business_locations as l', fn ($j) => $j->on('l.business_id', '=', 'b.id')->where('l.is_primary', 1))->join('municipalities as m', 'm.id', '=', 'l.municipality_id')
                ->where('b.status', 'published')->whereNull('b.deleted_at')->distinct()->limit(5000)->get(['c.slug as c', 'm.slug as m'])
                ->each(function ($r) use (&$urls, $base) { $urls[] = [$base.'/'.$r->c.'/'.$r->m, null, '0.6']; });
            CmsPage::where('status', 'published')->get(['slug', 'updated_at'])->each(function ($p) use (&$urls, $base) { $urls[] = [$base.'/pagine/'.$p->slug, optional($p->updated_at)->toDateString(), '0.3']; });
            $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n".'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
            foreach ($urls as [$loc, $mod, $prio]) {
                $xml .= '<url><loc>'.htmlspecialchars($loc, ENT_XML1).'</loc>'.($mod ? '<lastmod>'.$mod.'</lastmod>' : '').'<priority>'.$prio.'</priority></url>';
            }
            return $xml.'</urlset>';
        });
    }

    public function robots(): string
    {
        $base = rtrim(config('app.frontend_url'), '/');
        $cfg = app(\App\Services\Settings\SettingsService::class); // Impostazioni > SEO
        if (! $cfg->bool('seo.indexing_enabled')) {
            return "User-agent: *\nDisallow: /\n";
        }
        if (! $cfg->bool('seo.sitemap_enabled')) {
            return "User-agent: *\nDisallow: /area/\nDisallow: /admin/\nDisallow: /accedi\nDisallow: /registrati\nDisallow: /cerca?*page=\nAllow: /\n";
        }
        return "User-agent: *\nDisallow: /area/\nDisallow: /admin/\nDisallow: /accedi\nDisallow: /registrati\nDisallow: /cerca?*page=\nAllow: /\n\nSitemap: $base/sitemap.xml\n";
    }
}

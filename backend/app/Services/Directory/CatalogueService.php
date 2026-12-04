<?php

namespace App\Services\Directory;

use App\Models\Banner;
use App\Models\Business;
use App\Models\Category;
use App\Models\CmsPage;
use App\Models\Municipality;
use App\Models\Province;
use App\Models\Subscription;
use Illuminate\Support\Facades\Cache;

/** Dati pubblici del portale: home, albero categorie, landing categoria+localita', pagine CMS, banner. */
class CatalogueService
{
    public function __construct(private SearchService $search) {}

    public function categoryTree()
    {
        return Cache::remember('categories:tree', 600, function () {
            $all = Category::where('is_active', 1)->orderBy('sort_order')->orderBy('name')->get(['id', 'parent_id', 'name', 'slug', 'icon', 'image_path', 'description', 'businesses_count', 'depth']);
            $byParent = $all->groupBy(fn ($c) => $c->parent_id ?? 0);
            $build = function ($pid) use (&$build, $byParent) {
                return ($byParent[$pid] ?? collect())->map(fn ($c) => array_merge($c->toArray(), ['children' => $build($c->id)]))->values();
            };
            return $build(0);
        });
    }

    public function category(string $slug): array
    {
        $c = Category::where('slug', $slug)->where('is_active', 1)->firstOrFail();
        return [
            'category' => array_merge(
                $c->only(['id', 'name', 'slug', 'icon', 'image_path', 'description', 'seo_title', 'seo_description', 'businesses_count']),
                ['image_url' => $c->image_url]
            ),
            'parent' => $c->parent?->only(['id', 'name', 'slug']),
            'children' => $c->children()->where('is_active', 1)->get(['id', 'name', 'slug', 'icon', 'image_path', 'businesses_count'])->map(fn ($ch) => array_merge($ch->toArray(), ['image_url' => $ch->image_url]))->values(),
        ];
    }

    public function home(): array
    {
        // In evidenza = attivita' pubblicate con abbonamento PREMIUM attivo/in prova
        $featuredIds = Subscription::withoutGlobalScopes()
            ->join('subscription_plans', 'subscription_plans.id', '=', 'subscriptions.plan_id')
            ->where('subscription_plans.code', 'PREMIUM')
            ->whereIn('subscriptions.status', ['active', 'trialing'])
            ->pluck('subscriptions.business_id')
            ->unique()
            ->values()
            ->all();
        [, $featured] = $featuredIds
            ? $this->search->search(['ids' => $featuredIds, 'sort' => 'recent', 'per_page' => 50], log: false)
            : [null, collect()];
        $featured = collect($featured)->map(fn ($b) => array_merge($b, ['is_promoted' => true]))->values();
        [, $recent] = $this->search->search(['sort' => 'recent', 'per_page' => 8], log: false);
        [, $top] = $this->search->search(['sort' => 'rating', 'per_page' => 8], log: false);
        return [
            'categories' => Category::whereNull('parent_id')->where('is_active', 1)->orderBy('sort_order')->get(['id', 'name', 'slug', 'icon', 'image_path', 'businesses_count']),
            'featured' => $featured,
            'recent' => $recent,
            'top_rated' => collect($top)->filter(fn ($b) => $b['reviews_count'] > 0)->values(),
            'stats' => [
                'businesses' => Business::where('status', 'published')->count(),
                'categories' => Category::where('is_active', 1)->count(),
            ],
            'banners' => $this->banners('home_hero'),
        ];
    }

    public function landing(string $categorySlug, string $locationSlug, array $extra = []): array
    {
        $cat = Category::where('slug', $categorySlug)->firstOrFail();
        $place = Municipality::where('slug', $locationSlug)->first() ?? Province::where('slug', $locationSlug)->firstOrFail();
        [$page, $cards] = $this->search->search(array_merge($extra, ['category' => $categorySlug, 'where' => $locationSlug]), log: false);
        return [
            'title' => $cat->name.' a '.$place->name,
            'seo_description' => 'Trova '.mb_strtolower($cat->name).' a '.$place->name.': indirizzi, orari, recensioni e contatti.',
            'category' => $cat->only(['id', 'name', 'slug']),
            'place' => ['name' => $place->name, 'slug' => $place->slug],
            'results' => $cards,
            'total' => $page->total(),
        ];
    }

    public function cmsPage(string $slug): CmsPage
    {
        return CmsPage::where('slug', $slug)->where('status', 'published')->firstOrFail();
    }

    public function banners(?string $placement)
    {
        return Banner::where('is_active', 1)->when($placement, fn ($q) => $q->where('placement', $placement))
            ->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->orderBy('sort_order')->get(['id', 'title', 'placement', 'image_path', 'link_url']);
    }
}

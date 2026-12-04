<?php

namespace App\Repositories;

use App\Models\Business;
use App\Models\Category;
use App\Models\Municipality;
use App\Models\Province;
use App\Models\Region;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** Query di ricerca del classificatore (FULLTEXT + filtri + distanza ST_Distance_Sphere). */
class SearchRepository
{
    public function search(array $f, int $perPage = 20)
    {
        $q = DB::table('businesses as b')->where('b.status', 'published')->whereNull('b.deleted_at');
        $q->join('business_locations as l', function ($j) {
            $j->on('l.business_id', '=', 'b.id')->where('l.is_primary', 1)->whereNull('l.deleted_at');
        })->join('municipalities as m', 'm.id', '=', 'l.municipality_id')->join('provinces as p', 'p.id', '=', 'm.province_id');

        $select = ['b.id', 'b.uuid', 'b.name', 'b.slug', 'b.short_description', 'b.rating_avg', 'b.reviews_count', 'b.is_verified', 'b.logo_media_id', 'b.cover_media_id', 'b.popularity_score', 'b.published_at',
            'm.name as city', 'm.slug as city_slug', 'p.abbreviation as province', 'l.address_line', 'l.street_number', 'l.latitude', 'l.longitude'];
        if (\Illuminate\Support\Facades\Schema::hasColumn('businesses', 'google_rating')) {
            $select[] = 'b.google_rating';
        }
        if (\Illuminate\Support\Facades\Schema::hasColumn('businesses', 'google_reviews_count')) {
            $select[] = 'b.google_reviews_count';
        }
        $bindings = [];
        $hasRelevance = false;

        $boost = "(SELECT COALESCE(MAX(pf.value_int),0) FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id JOIN features ft ON ft.id = pf.feature_id AND ft.code = 'search.boost' WHERE s.business_id = b.id AND s.status IN ('active','trialing'))";
        $q->selectRaw(implode(',', $select).", $boost AS boost");

        if (! empty($f['q'])) {
            $term = trim(preg_replace('/[+\-><()~*"@]+/', ' ', $f['q']));
            $words = array_filter(explode(' ', $term), fn ($w) => mb_strlen($w) >= 2);
            if ($words) {
                $boolean = implode(' ', array_map(fn ($w) => '+'.$w.'*', $words));
                $q->where(function ($w) use ($boolean, $words) {
                    $w->whereRaw('MATCH(b.name, b.short_description, b.description) AGAINST (? IN BOOLEAN MODE)', [$boolean]);
                    foreach ([$words] as $ws) {
                        $w->orWhere(function ($x) use ($ws) {
                            foreach ($ws as $word) { $x->where(fn ($y) => $y->where('b.name', 'like', '%'.$word.'%')->orWhere('b.short_description', 'like', '%'.$word.'%')); }
                        });
                    }
                    $w->orWhereExists(fn ($s) => $s->from('business_services as bs')->whereColumn('bs.business_id', 'b.id')->whereNull('bs.deleted_at')->where('bs.name', 'like', '%'.implode('%', $words).'%'));
                    $w->orWhereExists(fn ($s) => $s->from('business_tags as bt')->join('tags as t', 't.id', '=', 'bt.tag_id')->whereColumn('bt.business_id', 'b.id')->where('t.name', 'like', '%'.implode('%', $words).'%'));
                    $w->orWhereExists(fn ($s) => $s->from('business_categories as bc2')->join('categories as c2', 'c2.id', '=', 'bc2.category_id')->whereColumn('bc2.business_id', 'b.id')->where('c2.name', 'like', '%'.implode('%', $words).'%'));
                });
                $q->selectRaw('MATCH(b.name, b.short_description, b.description) AGAINST (? IN BOOLEAN MODE) AS relevance', [$boolean]);
                $hasRelevance = true;
            } else {
                // Query troppo corta per FULLTEXT: fallback LIKE sul nome.
                $like = '%'.$term.'%';
                $q->where(function ($w) use ($like) {
                    $w->where('b.name', 'like', $like)->orWhere('b.short_description', 'like', $like);
                });
            }
        }

        if (! empty($f['category'])) {
            $cat = Category::where('slug', $f['category'])->first();
            if ($cat) {
                $ids = Category::where('id', $cat->id)->orWhere('path', 'like', $cat->path.'/%')->pluck('id');
                $q->whereExists(fn ($s) => $s->from('business_categories as bc')->whereColumn('bc.business_id', 'b.id')->whereIn('bc.category_id', $ids));
            } else {
                $q->whereRaw('1 = 0');
            }
        }

        $center = null;
        if (! empty($f['where'])) {
            $where = trim((string) $f['where']);
            $mun = Municipality::where('slug', $where)->first()
                ?: Municipality::whereRaw('LOWER(name) = ?', [mb_strtolower($where)])->first();
            if ($mun) {
                $center = [$mun->latitude, $mun->longitude];
                if (empty($f['radius_km'])) { $q->where('m.id', $mun->id); }
            } elseif ($prov = Province::where('slug', $where)->orWhereRaw('LOWER(name) = ?', [mb_strtolower($where)])->first()) {
                $q->where('p.id', $prov->id);
            } elseif ($reg = Region::where('slug', $where)->orWhereRaw('LOWER(name) = ?', [mb_strtolower($where)])->first()) {
                $q->where('p.region_id', $reg->id);
            } else {
                // fallback: match city name loosely so free-text "Citta'" non azzera i risultati
                $q->where(function ($w) use ($where) {
                    $w->where('m.name', 'like', '%'.$where.'%')
                        ->orWhere('m.slug', 'like', '%'.$where.'%');
                });
            }
        }
        if (isset($f['lat'], $f['lng']) && $f['lat'] !== null) {
            $center = [(float) $f['lat'], (float) $f['lng']];
        }
        if ($center) {
            $pt = sprintf("ST_GeomFromText('POINT(%F %F)', 4326)", $center[0], $center[1]);
            $q->selectRaw("ROUND(ST_Distance_Sphere(l.geo_point, $pt) / 1000, 2) AS distance_km");
            if (! empty($f['radius_km'])) {
                $q->whereRaw("ST_Distance_Sphere(l.geo_point, $pt) <= ?", [(float) $f['radius_km'] * 1000]);
            }
        }

        if (! empty($f['ids'])) {
            $ids = array_values(array_filter(array_map('intval', (array) $f['ids'])));
            $ids ? $q->whereIn('b.id', $ids) : $q->whereRaw('1 = 0');
        }
        if (! empty($f['verified'])) { $q->where('b.is_verified', 1); }
        if (! empty($f['min_rating'])) { $q->where('b.rating_avg', '>=', (float) $f['min_rating']); }
        if (! empty($f['open_now'])) {
            $now = now();
            $q->whereExists(fn ($s) => $s->from('business_opening_hours as oh')->whereColumn('oh.business_id', 'b.id')
                ->where('oh.weekday', $now->dayOfWeekIso)->where('oh.is_closed', 0)
                ->where('oh.opens_at', '<=', $now->format('H:i:s'))->where('oh.closes_at', '>', $now->format('H:i:s')));
        }
        foreach ((array) ($f['attributes'] ?? []) as $code) {
            $q->whereExists(fn ($s) => $s->from('business_attribute_values as av')->join('attributes as a', 'a.id', '=', 'av.attribute_id')
                ->whereColumn('av.business_id', 'b.id')->where('a.code', $code)->where('av.value_bool', 1));
        }

        $sort = $f['sort'] ?? 'relevance';
        match ($sort) {
            'rating' => $q->orderByDesc('b.rating_avg')->orderByDesc('b.reviews_count'),
            'distance' => $center ? $q->orderBy('distance_km') : $q->orderByDesc('boost'),
            'recent' => $q->orderByDesc('b.published_at'),
            'name' => $q->orderBy('b.name'),
            default => ($hasRelevance
                ? $q->orderByDesc('boost')->orderByDesc('relevance')
                : $q->orderByDesc('boost')
            )->orderByDesc('b.popularity_score')->orderByDesc('b.rating_avg'),
        };
        $q->orderBy('b.id');

        return $q->paginate(min($perPage, 50));
    }

    public function suggest(string $term, int $limit = 8): array
    {
        $term = trim($term);
        return [
            'categories' => Category::where('is_active', 1)->where('name', 'like', '%'.$term.'%')->orderByDesc('businesses_count')->limit(5)->get(['id', 'name', 'slug']),
            'businesses' => Business::where('status', 'published')->where('name', 'like', '%'.$term.'%')->orderByDesc('popularity_score')->limit($limit)->get(['id', 'name', 'slug']),
            'places' => Municipality::query()->join('provinces', 'provinces.id', '=', 'municipalities.province_id')->where('municipalities.name', 'like', $term.'%')
                ->orderByRaw('municipalities.population IS NULL, municipalities.population DESC')->limit(5)
                ->get(['municipalities.name', 'municipalities.slug', 'provinces.abbreviation as province']),
        ];
    }

    public function primaryCategorySlugs(array $businessIds): array
    {
        return DB::table('business_categories as bc')->join('categories as c', 'c.id', '=', 'bc.category_id')
            ->whereIn('bc.business_id', $businessIds)->where('bc.is_primary', 1)->pluck('c.slug', 'bc.business_id')->all()
            + DB::table('business_categories as bc')->join('categories as c', 'c.id', '=', 'bc.category_id')->whereIn('bc.business_id', $businessIds)->pluck('c.slug', 'bc.business_id')->all();
    }

    public function categoryNames(array $businessIds): array
    {
        return DB::table('business_categories as bc')->join('categories as c', 'c.id', '=', 'bc.category_id')
            ->whereIn('bc.business_id', $businessIds)->where('bc.is_primary', 1)->pluck('c.name', 'bc.business_id')->all();
    }

    public function mediaUrls(array $ids): array
    {
        return \App\Models\BusinessMedia::withoutGlobalScopes()->whereIn('id', array_filter($ids))->get()->mapWithKeys(fn ($m) => [$m->id => $m->url])->all();
    }
}

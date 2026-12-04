<?php

namespace App\Services\Directory;

use App\Models\SearchLog;
use App\Repositories\SearchRepository;
use App\Services\Business\StatsService;

class SearchService
{
    public function __construct(private SearchRepository $repo, private StatsService $stats) {}

    public function search(array $filters, ?int $userId = null, ?string $sessionHash = null, bool $log = true, array $location = [])
    {
        $page = $this->repo->search($filters, (int) ($filters['per_page'] ?? 20));
        $items = collect($page->items());
        $ids = $items->pluck('id')->all();
        $cats = $this->repo->primaryCategorySlugs($ids);
        $catNames = $this->repo->categoryNames($ids);
        $media = $this->repo->mediaUrls($items->flatMap(fn ($b) => [$b->logo_media_id, $b->cover_media_id])->all());
        $cards = $items->map(fn ($b) => [
            'id' => $b->id,
            'uuid' => $b->uuid,
            'name' => $b->name,
            'slug' => $b->slug,
            'url_path' => '/attivita/'.($cats[$b->id] ?? 'attivita').'/'.$b->slug,
            'category' => $catNames[$b->id] ?? null,
            'short_description' => $b->short_description,
            'city' => $b->city,
            'province' => $b->province,
            'address' => trim($b->address_line.' '.$b->street_number),
            'lat' => (float) $b->latitude,
            'lng' => (float) $b->longitude,
            'rating_avg' => (float) $b->rating_avg,
            'reviews_count' => (int) $b->reviews_count,
            'google_rating' => isset($b->google_rating) && $b->google_rating !== null ? (float) $b->google_rating : null,
            'google_reviews_count' => isset($b->google_reviews_count) && $b->google_reviews_count !== null ? (int) $b->google_reviews_count : null,
            'is_verified' => (bool) $b->is_verified,
            'is_promoted' => (int) $b->boost > 0,
            'distance_km' => isset($b->distance_km) ? (float) $b->distance_km : null,
            'logo' => $media[$b->logo_media_id] ?? null,
            'cover' => $media[$b->cover_media_id] ?? null,
        ]);
        if ($log) {
            $this->stats->trackImpressions($ids);
            SearchLog::create([
                'user_id' => $userId,
                'query' => isset($filters['q']) ? mb_substr($filters['q'], 0, 191) : null,
                'normalized_query' => isset($filters['q']) ? mb_substr(mb_strtolower(trim($filters['q'])), 0, 191) : null,
                'filters' => array_diff_key($filters, array_flip(['q', 'page', 'per_page'])) ?: null,
                'sort' => $filters['sort'] ?? null,
                'results_count' => $page->total(),
                'session_hash' => $sessionHash,
                'visitor_country' => $location['country'] ?? null, 'visitor_city' => $location['city'] ?? null, 'visitor_region' => $location['region'] ?? null,
                'visitor_latitude' => $location['latitude'] ?? null, 'visitor_longitude' => $location['longitude'] ?? null,
                'latitude' => $filters['lat'] ?? null,
                'longitude' => $filters['lng'] ?? null,
            ]);
        }
        return [$page, $cards];
    }

    public function suggest(string $term): array
    {
        return mb_strlen(trim($term)) < 2 ? ['categories' => [], 'businesses' => [], 'places' => []] : $this->repo->suggest($term);
    }
}

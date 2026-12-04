<?php

namespace App\Services\Integrations;

use App\Models\Business;
use App\Services\Settings\SettingsService;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Sync rating / review count from Google Places Details into businesses columns.
 * Requires settings.google.places_api_key and settings.google_place_id on the business.
 */
class GooglePlacesService
{
    public function __construct(private SettingsService $settings) {}

    public function apiKey(): ?string
    {
        $key = $this->settings->get('google.places_api_key');
        return is_string($key) && $key !== '' ? $key : null;
    }

    public function placeIdOf(Business $b): ?string
    {
        $id = $b->settings['google_place_id'] ?? null;
        return is_string($id) && $id !== '' ? $id : null;
    }

    /** Fetch Place Details rating fields. Returns null on missing key/id or API failure. */
    public function fetchRating(string $placeId): ?array
    {
        $key = $this->apiKey();
        if (! $key) {
            return null;
        }
        try {
            $res = Http::timeout(12)->get('https://maps.googleapis.com/maps/api/place/details/json', [
                'place_id' => $placeId,
                'fields' => 'rating,user_ratings_total',
                'key' => $key,
            ]);
            if (! $res->ok()) {
                Log::warning('Google Places HTTP error', ['status' => $res->status(), 'place_id' => $placeId]);
                return null;
            }
            $json = $res->json();
            if (($json['status'] ?? '') !== 'OK') {
                Log::warning('Google Places status', ['status' => $json['status'] ?? null, 'place_id' => $placeId]);
                return null;
            }
            $result = $json['result'] ?? [];
            if (! isset($result['rating'])) {
                return null;
            }
            return [
                'google_rating' => round((float) $result['rating'], 1),
                'google_reviews_count' => isset($result['user_ratings_total']) ? (int) $result['user_ratings_total'] : null,
            ];
        } catch (\Throwable $e) {
            Log::warning('Google Places exception', ['message' => $e->getMessage(), 'place_id' => $placeId]);
            return null;
        }
    }

    /** Sync one business. Returns true if columns were updated. */
    public function syncBusiness(Business $b): bool
    {
        $placeId = $this->placeIdOf($b);
        if (! $placeId) {
            return false;
        }
        $data = $this->fetchRating($placeId);
        if (! $data) {
            return false;
        }
        $b->forceFill([
            'google_rating' => $data['google_rating'],
            'google_reviews_count' => $data['google_reviews_count'],
            'google_rating_synced_at' => now(),
        ])->save();
        return true;
    }

    /**
     * Sync all businesses that have a google_place_id.
     * @return array{synced:int, skipped:int, failed:int}
     */
    public function syncAll(int $limit = 200, int $sleepMs = 120): array
    {
        $stats = ['synced' => 0, 'skipped' => 0, 'failed' => 0];
        if (! $this->apiKey()) {
            return $stats;
        }
        $q = Business::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->whereNotNull('settings')
            ->orderBy('id');
        $n = 0;
        foreach ($q->cursor() as $b) {
            if ($n >= $limit) {
                break;
            }
            if (! $this->placeIdOf($b)) {
                $stats['skipped']++;
                continue;
            }
            $n++;
            if ($this->syncBusiness($b)) {
                $stats['synced']++;
            } else {
                $stats['failed']++;
            }
            if ($sleepMs > 0) {
                usleep($sleepMs * 1000);
            }
        }
        return $stats;
    }
}

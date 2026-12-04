<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessStatistic;
use App\Models\StatisticEvent;
use App\Services\Billing\FeatureGate;
use Carbon\CarbonPeriod;
use Illuminate\Support\Facades\DB;

/**
 * Eventi grezzi in statistic_events + contatori giornalieri in business_statistics (upsert atomico),
 * cosi' i grafici leggono una tabella piccola. Il livello di dettaglio dipende da stats.level del piano.
 */
class StatsService
{
    public const COLUMNS = [
        'listing_view' => 'listing_views', 'website_view' => 'website_views', 'phone_click' => 'phone_clicks',
        'whatsapp_click' => 'whatsapp_clicks', 'email_click' => 'email_clicks', 'website_click' => 'website_clicks',
        'directions_click' => 'directions_clicks', 'share_click' => 'share_clicks', 'search_impression' => 'search_impressions',
        'form_submit' => 'form_submissions',
    ];

    public function __construct(private FeatureGate $gate) {}

    public function track(int $businessId, string $type, string $source, ?string $sessionHash, ?string $referrer, string $userAgent, ?int $websiteId = null, array $location = []): void
    {
        $device = $this->device($userAgent);
        if ($device === 'bot') {
            return; // i bot non vengono conteggiati
        }
        $col = self::COLUMNS[$type];
        // Visite scheda/sito: un solo conteggio per IP+UA (session_hash) nella giornata di calendario DB.
        $isNewVisitor = false;
        if (in_array($type, ['listing_view', 'website_view'], true) && $sessionHash) {
            $alreadyToday = StatisticEvent::withoutGlobalScopes()
                ->where('business_id', $businessId)
                ->where('session_hash', $sessionHash)
                ->where('event_type', $type)
                ->whereRaw('DATE(created_at) = CURDATE()')
                ->exists();
            if ($alreadyToday) {
                return;
            }
            $isNewVisitor = ! StatisticEvent::withoutGlobalScopes()
                ->where('business_id', $businessId)
                ->where('session_hash', $sessionHash)
                ->whereIn('event_type', ['listing_view', 'website_view'])
                ->whereRaw('DATE(created_at) = CURDATE()')
                ->exists();
        }
        StatisticEvent::create([
            'business_id' => $businessId, 'website_id' => $websiteId, 'event_type' => $type, 'source' => $source,
            'session_hash' => $sessionHash, 'referrer_host' => $referrer ? substr((string) parse_url($referrer, PHP_URL_HOST), 0, 191) : null,
            'device' => $device, 'country' => $location['country'] ?? null, 'visitor_city' => $location['city'] ?? null,
            'visitor_region' => $location['region'] ?? null, 'visitor_latitude' => $location['latitude'] ?? null, 'visitor_longitude' => $location['longitude'] ?? null,
        ]);
        DB::statement(
            "INSERT INTO business_statistics (business_id, date, $col, unique_visitors, created_at, updated_at) VALUES (?, CURDATE(), 1, ?, NOW(), NOW())
             ON DUPLICATE KEY UPDATE $col = $col + 1, unique_visitors = unique_visitors + VALUES(unique_visitors), updated_at = NOW()",
            [$businessId, $isNewVisitor ? 1 : 0]
        );
    }

    public function trackImpressions(array $businessIds): void
    {
        foreach (array_unique($businessIds) as $id) {
            DB::statement('INSERT INTO business_statistics (business_id, date, search_impressions, created_at, updated_at) VALUES (?, CURDATE(), 1, NOW(), NOW()) ON DUPLICATE KEY UPDATE search_impressions = search_impressions + 1', [$id]);
        }
    }

    public function device(string $ua): string
    {
        $ua = strtolower($ua);
        return match (true) {
            $ua === '' => 'unknown',
            (bool) preg_match('/bot|crawl|spider|slurp|headless|lighthouse/', $ua) => 'bot',
            str_contains($ua, 'ipad') || str_contains($ua, 'tablet') => 'tablet',
            str_contains($ua, 'mobi') || str_contains($ua, 'android') => 'mobile',
            default => 'desktop',
        };
    }

    private function maxDays(Business $b): int
    {
        return match ($this->gate->value($b, 'stats.level')) {
            'advanced' => 365,
            'basic' => 30,
            default => throw ApiException::featureNotIncluded('stats.level'),
        };
    }

    public function summary(Business $b, int $days = 30): array
    {
        $days = min($days, $this->maxDays($b));
        $cols = array_values(self::COLUMNS);
        $sum = fn ($from, $to) => (array) BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->whereBetween('date', [$from, $to])
            ->selectRaw(implode(',', array_map(fn ($c) => "COALESCE(SUM($c),0) AS $c", array_merge($cols, ['unique_visitors']))))->first()->getAttributes();
        $cur = $sum(now()->subDays($days - 1)->toDateString(), now()->toDateString());
        $prev = $sum(now()->subDays(2 * $days - 1)->toDateString(), now()->subDays($days)->toDateString());
        $contacts = $cur['phone_clicks'] + $cur['whatsapp_clicks'] + $cur['email_clicks'] + $cur['website_clicks'] + $cur['directions_clicks'];
        return [
            'days' => $days,
            'level' => $this->gate->value($b, 'stats.level'),
            'totals' => array_map('intval', $cur),
            'previous' => array_map('intval', $prev),
            'contacts' => $contacts,
            'conversion_rate' => $cur['listing_views'] > 0 ? round($contacts / $cur['listing_views'] * 100, 2) : 0,
        ];
    }

    public function timeseries(Business $b, int $days = 30, array $metrics = ['listing_views', 'phone_clicks', 'website_views']): array
    {
        $days = min($days, $this->maxDays($b));
        $metrics = array_values(array_intersect($metrics, array_merge(array_values(self::COLUMNS), ['unique_visitors'])));
        $from = now()->subDays($days - 1)->startOfDay();
        $rows = BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->where('date', '>=', $from->toDateString())->get()->keyBy(fn ($r) => $r->date->format('Y-m-d'));
        $labels = [];
        $series = array_fill_keys($metrics, []);
        foreach (CarbonPeriod::create($from, now()->startOfDay()) as $d) {
            $k = $d->format('Y-m-d');
            $labels[] = $k;
            foreach ($metrics as $m) { $series[$m][] = (int) ($rows[$k]->$m ?? 0); }
        }
        return ['labels' => $labels, 'series' => $series];
    }

    public function exportCsv(Business $b, int $days = 365): string
    {
        if ($this->gate->value($b, 'stats.level') !== 'advanced') {
            throw ApiException::featureNotIncluded('stats.level');
        }
        $cols = array_merge(['date', 'unique_visitors'], array_values(self::COLUMNS));
        $out = fopen('php://temp', 'r+');
        fputcsv($out, $cols, ';');
        BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->where('date', '>=', now()->subDays($days)->toDateString())->orderBy('date')
            ->each(function ($r) use ($out, $cols) {
                fputcsv($out, array_map(fn ($c) => $c === 'date' ? $r->date->format('Y-m-d') : $r->$c, $cols), ';');
            });
        rewind($out);
        return stream_get_contents($out);
    }
}

<?php

namespace App\Services\Admin;

use App\Exceptions\ApiException;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\BusinessFeatureOverride;
use App\Models\BusinessReview;
use App\Models\BusinessStatistic;
use App\Models\BusinessUser;
use App\Models\Feature;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PlanFeature;
use App\Models\PlanPrice;
use App\Models\Report;
use App\Models\Role;
use App\Models\SearchLog;
use App\Models\Setting;
use App\Models\StatisticEvent;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Models\Website;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\EntitlementService;
use App\Services\Billing\Gateways\PaymentGateway;
use App\Services\Business\BusinessReadModel;
use App\Services\Business\BusinessService;
use App\Services\Business\ReviewService;
use Carbon\CarbonPeriod;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Backoffice: moderazione, utenti, piani, abbonamenti, impostazioni, audit. */
class AdminService
{
    public function __construct(
        private AuditLogger $audit,
        private EntitlementService $entitlements,
        private BusinessService $businesses,
        private ReviewService $reviews,
        private BusinessReadModel $readModel,
    ) {}

    private function like(string $q): string
    {
        return '%'.str_replace(['%', '_'], ['\%', '\_'], $q).'%';
    }

    public function dashboard(): array
    {
        $since = now()->subDays(30);
        $mrr = Subscription::withoutGlobalScopes()->join('plan_prices', 'plan_prices.id', '=', 'subscriptions.plan_price_id')
            ->whereIn('subscriptions.status', ['active', 'past_due'])->where('subscriptions.gateway', '!=', 'demo')
            ->selectRaw("COALESCE(SUM(CASE WHEN plan_prices.billing_interval = 'year' THEN plan_prices.amount_cents / 12 ELSE plan_prices.amount_cents END), 0) AS mrr")->value('mrr');
        $byPlan = DB::table('subscriptions as s')->join('subscription_plans as p', 'p.id', '=', 's.plan_id')
            ->whereIn('s.status', ['active', 'trialing', 'past_due'])->groupBy('p.code')->pluck(DB::raw('COUNT(*)'), 'p.code');
        $signups = DB::table('businesses')->where('created_at', '>=', $since)->selectRaw('DATE(created_at) d, COUNT(*) c')->groupBy('d')->orderBy('d')->pluck('c', 'd');
        $revenue = DB::table('payments')->where('status', 'succeeded')->where('paid_at', '>=', now()->subMonths(12)->startOfMonth())
            ->selectRaw("DATE_FORMAT(paid_at, '%Y-%m') m, SUM(amount_cents - refunded_cents) c")->groupBy('m')->orderBy('m')->pluck('c', 'm');
        return [
            'totals' => [
                'businesses' => Business::count(),
                'published' => Business::where('status', 'published')->count(),
                'pending_review' => Business::where('status', 'pending_review')->count(),
                'users' => User::count(),
                'websites_published' => Website::withoutGlobalScopes()->where('status', 'published')->count(),
                'reviews_pending' => BusinessReview::withoutGlobalScopes()->where('status', 'pending')->count(),
                'reports_open' => Report::whereIn('status', ['open', 'in_review'])->count(),
                'mrr_cents' => (int) $mrr,
                'past_due' => Subscription::withoutGlobalScopes()->where('status', 'past_due')->count(),
            ],
            'subscriptions_by_plan' => $byPlan,
            'signups_30d' => $signups,
            'revenue_12m' => $revenue,
            'top_searches' => DB::table('search_logs')->where('created_at', '>=', $since)->whereNotNull('normalized_query')->where('normalized_query', '!=', '')
                ->groupBy('normalized_query')->orderByRaw('COUNT(*) DESC')->limit(10)->pluck(DB::raw('COUNT(*)'), 'normalized_query'),
            'zero_result_searches' => DB::table('search_logs')->where('created_at', '>=', $since)->where('results_count', 0)->count(),
        ];
    }

    /** Analytics piattaforma: traffico, funnel, device/OS, KPI e serie temporali. */
    public function platformAnalytics(int $days = 30): array
    {
        $days = max(1, min(365, $days));
        $from = now()->subDays($days - 1)->startOfDay();
        $prevFrom = now()->subDays(2 * $days - 1)->startOfDay();
        $prevTo = now()->subDays($days)->endOfDay();

        $cols = [
            'listing_views', 'website_views', 'phone_clicks', 'whatsapp_clicks', 'email_clicks',
            'website_clicks', 'directions_clicks', 'share_clicks', 'search_impressions',
            'form_submissions', 'unique_visitors',
        ];

        $sumRange = function ($fromDate, $toDate) use ($cols) {
            if (! Schema::hasTable('business_statistics')) {
                return array_fill_keys($cols, 0);
            }
            $select = implode(',', array_map(fn ($c) => "COALESCE(SUM($c),0) AS $c", $cols));
            $row = BusinessStatistic::withoutGlobalScopes()
                ->whereBetween('date', [$fromDate, $toDate])
                ->selectRaw($select)
                ->first();

            return array_map('intval', $row?->getAttributes() ?? array_fill_keys($cols, 0));
        };

        $totals = $sumRange($from->toDateString(), now()->toDateString());
        $previous = $sumRange($prevFrom->toDateString(), $prevTo->toDateString());
        $contacts = $totals['phone_clicks'] + $totals['whatsapp_clicks'] + $totals['email_clicks']
            + $totals['website_clicks'] + $totals['directions_clicks'];
        $prevContacts = $previous['phone_clicks'] + $previous['whatsapp_clicks'] + $previous['email_clicks']
            + $previous['website_clicks'] + $previous['directions_clicks'];

        $seriesLabels = [];
        $series = [
            'listing_views' => [],
            'website_views' => [],
            'phone_clicks' => [],
            'unique_visitors' => [],
            'contacts' => [],
        ];
        if (Schema::hasTable('business_statistics')) {
            $byDay = BusinessStatistic::withoutGlobalScopes()
                ->where('date', '>=', $from->toDateString())
                ->selectRaw('date, COALESCE(SUM(listing_views),0) listing_views, COALESCE(SUM(website_views),0) website_views, COALESCE(SUM(phone_clicks),0) phone_clicks, COALESCE(SUM(whatsapp_clicks),0) whatsapp_clicks, COALESCE(SUM(email_clicks),0) email_clicks, COALESCE(SUM(website_clicks),0) website_clicks, COALESCE(SUM(directions_clicks),0) directions_clicks, COALESCE(SUM(unique_visitors),0) unique_visitors')
                ->groupBy('date')
                ->orderBy('date')
                ->get()
                ->keyBy(fn ($r) => $r->date instanceof \DateTimeInterface ? $r->date->format('Y-m-d') : substr((string) $r->date, 0, 10));

            foreach (CarbonPeriod::create($from, now()->startOfDay()) as $d) {
                $k = $d->format('Y-m-d');
                $seriesLabels[] = $k;
                $row = $byDay->get($k);
                $series['listing_views'][] = (int) ($row->listing_views ?? 0);
                $series['website_views'][] = (int) ($row->website_views ?? 0);
                $series['phone_clicks'][] = (int) ($row->phone_clicks ?? 0);
                $series['unique_visitors'][] = (int) ($row->unique_visitors ?? 0);
                $series['contacts'][] = (int) (
                    ($row->phone_clicks ?? 0) + ($row->whatsapp_clicks ?? 0) + ($row->email_clicks ?? 0)
                    + ($row->website_clicks ?? 0) + ($row->directions_clicks ?? 0)
                );
            }
        }

        $byDevice = [];
        $byOs = [];
        $bySource = [];
        $byType = [];
        $byVisitorCountry = [];
        $byVisitorCity = [];
        $topReferrers = [];
        $today = [
            'listing_views_today' => 0,
            'website_views_today' => 0,
            'unique_views_today' => 0,
            'contacts_today' => 0,
        ];

        if (Schema::hasTable('statistic_events')) {
            $base = StatisticEvent::withoutGlobalScopes()->where('created_at', '>=', $from);
            $byDevice = (clone $base)->selectRaw('device, COUNT(*) as c')->groupBy('device')->pluck('c', 'device')->map(fn ($v) => (int) $v)->all();
            $bySource = (clone $base)->selectRaw('source, COUNT(*) as c')->groupBy('source')->pluck('c', 'source')->map(fn ($v) => (int) $v)->all();
            $byType = (clone $base)->selectRaw('event_type, COUNT(*) as c')->groupBy('event_type')->pluck('c', 'event_type')->map(fn ($v) => (int) $v)->all();
            $byVisitorCountry = (clone $base)->whereNotNull('country')->where('country', '!=', '')
                ->selectRaw('country, COUNT(*) as c')->groupBy('country')->orderByDesc('c')->limit(30)->pluck('c', 'country')->map(fn ($v) => (int) $v)->all();
            if (Schema::hasColumn('statistic_events', 'visitor_city')) {
                $byVisitorCity = (clone $base)->whereNotNull('visitor_city')->where('visitor_city', '!=', '')
                    ->selectRaw('visitor_city as city, visitor_region as region, COUNT(*) as c')->groupBy('visitor_city', 'visitor_region')->orderByDesc('c')->limit(30)
                    ->get()->map(fn ($r) => ['city' => $r->city, 'region' => $r->region, 'count' => (int) $r->c])->values()->all();
            }
            if (Schema::hasColumn('statistic_events', 'os')) {
                $byOs = (clone $base)->selectRaw("COALESCE(NULLIF(os,''),'unknown') as os, COUNT(*) as c")->groupBy('os')->pluck('c', 'os')->map(fn ($v) => (int) $v)->all();
            }
            $topReferrers = (clone $base)
                ->whereNotNull('referrer_host')->where('referrer_host', '!=', '')
                ->selectRaw('referrer_host, COUNT(*) as c')->groupBy('referrer_host')->orderByDesc('c')->limit(10)
                ->get()->map(fn ($r) => ['host' => $r->referrer_host, 'count' => (int) $r->c])->values()->all();
        }

        // Le ricerche sono registrate separatamente dagli eventi: includile
        // nelle distribuzioni della località mostrate nella dashboard.
        if (Schema::hasTable('search_logs') && Schema::hasColumn('search_logs', 'visitor_country')) {
            $searchBase = DB::table('search_logs')->where('created_at', '>=', $from);
            $searchCountries = (clone $searchBase)->whereNotNull('visitor_country')->where('visitor_country', '!=', '')
                ->selectRaw('visitor_country as country, COUNT(*) as c')->groupBy('visitor_country')->get();
            foreach ($searchCountries as $row) {
                $byVisitorCountry[$row->country] = ($byVisitorCountry[$row->country] ?? 0) + (int) $row->c;
            }
            arsort($byVisitorCountry);
            $byVisitorCountry = array_slice($byVisitorCountry, 0, 30, true);

            if (Schema::hasColumn('search_logs', 'visitor_city')) {
                $searchCities = (clone $searchBase)->whereNotNull('visitor_city')->where('visitor_city', '!=', '')
                    ->selectRaw('visitor_city as city, visitor_region as region, COUNT(*) as c')
                    ->groupBy('visitor_city', 'visitor_region')->get();
                $cityCounts = [];
                foreach ($byVisitorCity as $row) {
                    $key = ($row['city'] ?? '') . '|' . ($row['region'] ?? '');
                    $cityCounts[$key] = ['city' => $row['city'], 'region' => $row['region'], 'count' => (int) $row['count']];
                }
                foreach ($searchCities as $row) {
                    $key = $row->city . '|' . ($row->region ?? '');
                    if (! isset($cityCounts[$key])) {
                        $cityCounts[$key] = ['city' => $row->city, 'region' => $row->region, 'count' => 0];
                    }
                    $cityCounts[$key]['count'] += (int) $row->c;
                }
                usort($cityCounts, fn ($a, $b) => $b['count'] <=> $a['count']);
                $byVisitorCity = array_slice(array_values($cityCounts), 0, 30);
            }
        }

        if (Schema::hasTable('business_statistics')) {
            $todayRow = BusinessStatistic::withoutGlobalScopes()
                ->whereDate('date', now()->toDateString())
                ->selectRaw('COALESCE(SUM(listing_views),0) listing_views, COALESCE(SUM(website_views),0) website_views, COALESCE(SUM(unique_visitors),0) unique_visitors, COALESCE(SUM(phone_clicks+whatsapp_clicks+email_clicks+website_clicks+directions_clicks),0) contacts')
                ->first();
            $today = [
                'listing_views_today' => (int) ($todayRow->listing_views ?? 0),
                'website_views_today' => (int) ($todayRow->website_views ?? 0),
                'unique_views_today' => (int) ($todayRow->unique_visitors ?? 0),
                'contacts_today' => (int) ($todayRow->contacts ?? 0),
            ];
        }

        $topBusinesses = [];
        $byProvince = [];
        $byCity = [];
        if (Schema::hasTable('business_statistics')) {
            $fromDate = $from->toDateString();
            $topBusinesses = DB::table('business_statistics as s')
                ->join('businesses as b', 'b.id', '=', 's.business_id')
                ->where('s.date', '>=', $fromDate)
                ->whereNull('b.deleted_at')
                ->groupBy('b.id', 'b.name', 'b.slug')
                ->orderByDesc(DB::raw('SUM(s.listing_views)'))
                ->limit(20)
                ->selectRaw('b.id, b.name, b.slug, COALESCE(SUM(s.listing_views),0) as listing_views, COALESCE(SUM(s.unique_visitors),0) as unique_visitors, COALESCE(SUM(s.website_views),0) as website_views')
                ->get()
                ->map(fn ($r) => [
                    'id' => (int) $r->id,
                    'name' => $r->name,
                    'slug' => $r->slug,
                    'listing_views' => (int) $r->listing_views,
                    'unique_visitors' => (int) $r->unique_visitors,
                    'website_views' => (int) $r->website_views,
                ])->values()->all();

            if (Schema::hasTable('business_locations') && Schema::hasTable('municipalities') && Schema::hasTable('provinces')) {
                $zoneBase = DB::table('business_statistics as s')
                    ->join('businesses as b', 'b.id', '=', 's.business_id')
                    ->join('business_locations as l', function ($j) {
                        $j->on('l.business_id', '=', 'b.id')->where('l.is_primary', 1)->whereNull('l.deleted_at');
                    })
                    ->join('municipalities as m', 'm.id', '=', 'l.municipality_id')
                    ->join('provinces as p', 'p.id', '=', 'm.province_id')
                    ->where('s.date', '>=', $fromDate)
                    ->whereNull('b.deleted_at');

                $byProvince = (clone $zoneBase)
                    ->groupBy('p.id', 'p.name', 'p.abbreviation')
                    ->orderByDesc(DB::raw('SUM(s.listing_views)'))
                    ->selectRaw('p.name, p.abbreviation as code, COALESCE(SUM(s.listing_views),0) as listing_views, COALESCE(SUM(s.unique_visitors),0) as unique_visitors')
                    ->get()
                    ->map(fn ($r) => [
                        'name' => $r->name,
                        'code' => $r->code,
                        'listing_views' => (int) $r->listing_views,
                        'unique_visitors' => (int) $r->unique_visitors,
                    ])->values()->all();

                $byCity = (clone $zoneBase)
                    ->groupBy('m.id', 'm.name', 'p.abbreviation')
                    ->orderByDesc(DB::raw('SUM(s.listing_views)'))
                    ->limit(30)
                    ->selectRaw('m.name, p.abbreviation as province, COALESCE(SUM(s.listing_views),0) as listing_views, COALESCE(SUM(s.unique_visitors),0) as unique_visitors')
                    ->get()
                    ->map(fn ($r) => [
                        'name' => $r->name,
                        'province' => $r->province,
                        'listing_views' => (int) $r->listing_views,
                        'unique_visitors' => (int) $r->unique_visitors,
                    ])->values()->all();
            }
        }

        $dash = $this->dashboard();
        $platform = $dash['totals'] ?? [];
        if (! isset($platform['active_subscriptions'])) {
            $platform['active_subscriptions'] = (int) Subscription::withoutGlobalScopes()
                ->whereIn('status', ['active', 'trialing', 'past_due'])->count();
        }
        $views = max(1, $totals['listing_views'] + $totals['website_views']);

        return [
            'days' => $days,
            'totals' => $totals + ['contacts' => $contacts],
            'previous' => $previous + ['contacts' => $prevContacts],
            'today' => $today,
            'series' => ['labels' => $seriesLabels, 'metrics' => $series],
            'by_device' => $byDevice,
            'by_os' => $byOs,
            'by_source' => $bySource,
            'by_type' => $byType,
            'by_visitor_country' => $byVisitorCountry,
            'by_visitor_city' => $byVisitorCity,
            'top_referrers' => $topReferrers,
            'top_businesses' => $topBusinesses,
            'by_province' => $byProvince,
            'by_city' => $byCity,
            'funnel' => [
                ['step' => 'Impressioni ricerca', 'value' => $totals['search_impressions']],
                ['step' => 'Visite scheda', 'value' => $totals['listing_views']],
                ['step' => 'Visite sito', 'value' => $totals['website_views']],
                ['step' => 'Click contatto', 'value' => $contacts],
                ['step' => 'Condivisioni', 'value' => $totals['share_clicks']],
                ['step' => 'Moduli inviati', 'value' => $totals['form_submissions']],
            ],
            'rates' => [
                'contact_rate' => round($contacts / $views * 100, 2),
                'share_rate' => round($totals['share_clicks'] / $views * 100, 2),
                'form_rate' => round($totals['form_submissions'] / max(1, $totals['website_views']) * 100, 2),
                'search_ctr' => $totals['search_impressions'] > 0
                    ? round($totals['listing_views'] / $totals['search_impressions'] * 100, 2)
                    : 0,
            ],
            'platform' => $platform,
            'subscriptions_by_plan' => $dash['subscriptions_by_plan'] ?? [],
            'signups_30d' => $dash['signups_30d'] ?? [],
            'revenue_12m' => $dash['revenue_12m'] ?? [],
            'business_funnel' => $dash['funnel'] ?? [],
            'top_searches' => $dash['top_searches'] ?? [],
            'zero_result_searches' => $dash['zero_result_searches'] ?? 0,
            'growth' => $dash['growth'] ?? null,
        ];
    }

    /** Azzera eventi, aggregati giornalieri e log ricerche della piattaforma. */
    public function resetAnalytics(?User $actor = null): array
    {
        $deleted = [
            'business_statistics' => 0,
            'statistic_events' => 0,
            'search_logs' => 0,
        ];

        if (Schema::hasTable('business_statistics')) {
            $deleted['business_statistics'] = (int) BusinessStatistic::withoutGlobalScopes()->count();
            BusinessStatistic::withoutGlobalScopes()->delete();
        }
        if (Schema::hasTable('statistic_events')) {
            $deleted['statistic_events'] = (int) StatisticEvent::withoutGlobalScopes()->count();
            StatisticEvent::withoutGlobalScopes()->delete();
        }
        if (Schema::hasTable('search_logs')) {
            $deleted['search_logs'] = (int) SearchLog::query()->count();
            SearchLog::query()->delete();
        }

        $this->audit->log('admin.analytics.reset', null, [], [
            'deleted' => $deleted,
            'actor_id' => $actor?->id,
        ]);

        return [
            'deleted' => $deleted,
            'total' => array_sum($deleted),
            'message' => 'Analytics azzerate',
        ];
    }

    // ---------------- attivita'
    public function businesses(array $p)
    {
        $q = Business::query()->withTrashed(! empty($p['with_deleted']))
            ->with(['categories:id,name', 'locations' => fn ($l) => $l->withoutGlobalScopes()->where('is_primary', 1)->with('municipality:id,name')])
            ->orderByDesc('id');
        if (! empty($p['q'])) { $q->where(fn ($w) => $w->where('name', 'like', $this->like($p['q']))->orWhere('vat_number', $p['q'])->orWhere('slug', 'like', $this->like($p['q']))); }
        if (! empty($p['status'])) { $q->where('status', $p['status']); }
        if (! empty($p['plan'])) {
            $q->whereIn('id', Subscription::withoutGlobalScopes()->whereIn('status', ['active', 'trialing', 'past_due'])->whereHas('plan', fn ($x) => $x->where('code', $p['plan']))->select('business_id'));
        }
        if (! empty($p['category_id'])) { $q->whereHas('categories', fn ($c) => $c->where('categories.id', $p['category_id'])); }
        $page = $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
        $page->getCollection()->transform(fn ($b) => $b->only(['id', 'uuid', 'name', 'slug', 'status', 'status_reason', 'is_verified', 'rating_avg', 'reviews_count', 'created_at', 'published_at', 'deleted_at']) + [
            'plan' => $this->entitlements->effectivePlan($b)->code,
            'city' => $b->locations->first()?->municipality?->name,
            'categories' => $b->categories->pluck('name'),
            'is_demo' => (bool) ($b->settings['demo'] ?? false),
        ]);
        return $page;
    }

    public function business(int $id): array
    {
        $b = Business::withTrashed()->findOrFail($id);
        $roleNames = Role::whereIn('id', $b->users()->pluck('business_users.role_id')->unique()->filter())->pluck('name', 'id');
        $members = $b->users()->get(['users.id', 'first_name', 'last_name', 'email'])->map(function ($u) use ($roleNames) {
            $roleId = (int) $u->pivot->role_id;
            return $u->only(['id', 'first_name', 'last_name', 'email']) + [
                'role_id' => $roleId,
                'role' => $roleNames[$roleId] ?? null,
            ];
        });
        $owner = $members->first(fn ($m) => ($m['role'] ?? null) === 'business_owner');
        $read = app(\App\Services\Business\BusinessReadModel::class)->build($b);
        $urlPath = $read['url_path'] ?? ('/attivita/'.($b->slug ?: ''));
        $redirects = \App\Models\Redirect::query()
            ->where('scope', 'portal')
            ->where(function ($q) use ($urlPath, $b) {
                $q->where('to_path', $urlPath)
                    ->orWhere('from_path', $urlPath)
                    ->orWhere('to_path', 'like', '%/'.$b->slug)
                    ->orWhere('from_path', 'like', '%/'.$b->slug);
            })
            ->orderByDesc('id')
            ->limit(30)
            ->get(['id', 'from_path', 'to_path', 'status_code', 'is_automatic', 'hits']);

        return $this->businesses->profile($b) + [
            'url_path' => $urlPath,
            'redirects' => $redirects,
            'entitlements' => $this->entitlements->summary($b),
            'members' => $members->values(),
            'owner_user_id' => $owner['id'] ?? null,
            'owner' => $owner ? [
                'id' => $owner['id'],
                'first_name' => $owner['first_name'],
                'last_name' => $owner['last_name'],
                'email' => $owner['email'],
            ] : null,
            'websites' => Website::withoutGlobalScopes()->where('business_id', $b->id)->get(['id', 'slug', 'status', 'published_at']),
            'overrides' => BusinessFeatureOverride::with('feature:id,code,name,type')->where('business_id', $b->id)->get(),
            'reports' => Report::where('reportable_type', 'business')->where('reportable_id', $b->id)->latest()->limit(20)->get(),
            'audit' => AuditLog::where('business_id', $b->id)->latest('id')->limit(30)->get(),
        ];
    }

    public function updateBusiness(int $id, array $data, User $by): Business
    {
        $b = Business::findOrFail($id);
        // Backoffice: niente limiti di piano (listing.full_profile / seo.advanced) sulle modifiche admin.
        $this->businesses->updateProfile($b, array_intersect_key($data, array_flip(['name', 'short_description', 'description', 'founded_year', 'legal_name', 'vat_number', 'tax_code', 'rea_number', 'sdi_code', 'pec_email', 'logo_media_id', 'cover_media_id'])), $by, bypassPlanGates: true);
        if (array_key_exists('slug', $data) && is_string($data['slug'])) {
            $this->businesses->updateSlug($b->fresh(), $data['slug'], $by);
            $b = $b->fresh();
        }
        $seo = array_intersect_key($data, array_flip(['seo_title', 'seo_description', 'seo_noindex', 'og_title', 'og_description', 'twitter_title', 'twitter_description']));
        if ($seo) {
            $this->businesses->updateSeo($b, $seo, $by, bypassPlanGates: true);
        }
        $placeIdChanged = false;
        $settings = $b->fresh()->settings ?? [];
        if (array_key_exists('keywords', $data)) {
            $settings['seo_keywords'] = array_values(array_filter($data['keywords'], fn ($v) => is_string($v) && trim($v) !== ''));
        }
        if (array_key_exists('settings', $data) && is_array($data['settings'])) {
            $incoming = $data['settings'];
            if (array_key_exists('google_place_id', $incoming)) {
                $newPlace = is_string($incoming['google_place_id']) ? trim($incoming['google_place_id']) : null;
                $newPlace = $newPlace !== '' ? $newPlace : null;
                $placeIdChanged = ($settings['google_place_id'] ?? null) !== $newPlace;
                $settings['google_place_id'] = $newPlace;
            }
            foreach (['owner_name', 'messaging', 'bookings', 'ecommerce', 'payments'] as $k) {
                if (array_key_exists($k, $incoming)) {
                    $settings[$k] = $incoming[$k];
                }
            }
        }
        if (array_key_exists('keywords', $data) || array_key_exists('settings', $data)) {
            $this->businesses->updateProfile($b, ['settings' => $settings], $by);
        }
        $b = $b->fresh();
        if ($placeIdChanged) {
            if (empty($settings['google_place_id'])) {
                $b->forceFill([
                    'google_rating' => null,
                    'google_reviews_count' => null,
                    'google_rating_synced_at' => null,
                ])->save();
            } else {
                try {
                    app(\App\Services\Integrations\GooglePlacesService::class)->syncBusiness($b);
                } catch (\Throwable) {
                    // sync best-effort; place_id is already saved
                }
            }
        }
        if (array_key_exists('owner_user_id', $data)) {
            $this->assignOwner($b->fresh(), $data['owner_user_id'] !== null ? (int) $data['owner_user_id'] : null, $by);
        }
        if (array_key_exists('primary_id', $data) && $data['primary_id']) {
            $this->businesses->replaceCategories(
                $b->fresh(),
                (int) $data['primary_id'],
                array_map('intval', $data['secondary_ids'] ?? [])
            );
        }
        if (array_key_exists('tags', $data) && is_array($data['tags'])) {
            $this->businesses->replaceTags($b->fresh(), $data['tags']);
        }
        if (array_key_exists('contacts', $data) && is_array($data['contacts'])) {
            $this->businesses->replaceContacts($b->fresh(), $data['contacts']);
        }

        return $b->fresh();
    }

    /** Assegna (o rimuove) il titolare business_owner dell'attivita'. I precedenti titolari diventano business_editor. */
    public function assignOwner(Business $b, ?int $userId, User $by): void
    {
        $ownerRoleId = (int) Role::where('name', 'business_owner')->value('id');
        $editorRoleId = (int) Role::where('name', 'business_editor')->value('id');
        if (! $ownerRoleId || ! $editorRoleId) {
            throw new ApiException('SERVER_ERROR', 'Ruoli attivita\' non configurati', 500);
        }

        $prevIds = BusinessUser::where('business_id', $b->id)->where('role_id', $ownerRoleId)->pluck('user_id')->all();

        if ($userId !== null) {
            $user = User::with('roles')->find($userId);
            if (! $user) {
                throw ApiException::notFound('Utente');
            }
            if (($user->status ?? 'active') !== 'active') {
                throw new ApiException('VALIDATION_ERROR', 'Puoi assegnare solo utenti attivi', 422, ['fields' => ['owner_user_id' => ['Utente non attivo']]]);
            }
            if (! $user->hasPlatformRole('user')) {
                throw new ApiException('VALIDATION_ERROR', 'Puoi assegnare solo utenti con ruolo user', 422, ['fields' => ['owner_user_id' => ['Solo ruolo user']]]);
            }
        }

        DB::transaction(function () use ($b, $userId, $by, $ownerRoleId, $editorRoleId, $prevIds) {
            BusinessUser::where('business_id', $b->id)->where('role_id', $ownerRoleId)->update(['role_id' => $editorRoleId]);

            if ($userId === null) {
                $this->audit->log('admin.business.owner_cleared', $b, ['owner_user_ids' => $prevIds], ['owner_user_id' => null], $b->id);
                return;
            }

            $m = BusinessUser::firstOrNew(['business_id' => $b->id, 'user_id' => $userId]);
            $m->role_id = $ownerRoleId;
            if (! $m->accepted_at) {
                $m->accepted_at = now();
            }
            if (! $m->exists && ! $m->invited_by) {
                $m->invited_by = $by->id;
            }
            $m->save();

            $user = User::findOrFail($userId);
            app(\App\Services\Access\AccountLevelService::class)->promoteToUser($user);

            $settings = $b->settings ?? [];
            $display = trim(($user->first_name ?? '').' '.($user->last_name ?? ''));
            if ($display !== '' && empty($settings['owner_name'])) {
                $settings['owner_name'] = $display;
                $this->businesses->updateProfile($b, ['settings' => $settings], $by);
            }

            $this->audit->log(
                'admin.business.owner_assigned',
                $b,
                ['owner_user_ids' => $prevIds],
                ['owner_user_id' => $userId],
                $b->id
            );
        });
    }

    public function setStatus(int $id, string $action, ?string $reason, User $by): Business
    {
        $b = Business::findOrFail($id);
        $old = $b->only(['status', 'is_verified']);
        match ($action) {
            'suspend' => $b->update(['status' => 'suspended', 'status_reason' => $reason ?: 'Sospesa dall\'amministrazione']),
            'activate' => $b->update(['status' => $b->published_at ? 'published' : 'draft', 'status_reason' => null]),
            'publish' => $b->update(['status' => 'published', 'status_reason' => null, 'published_at' => $b->published_at ?? now()]),
            'reject' => $b->update(['status' => 'rejected', 'status_reason' => $reason ?: 'Scheda non conforme']),
            'verify' => $b->update(['is_verified' => 1, 'verified_at' => now()]),
            default => throw ApiException::notFound('Azione'),
        };
        if ($action === 'reject' && ! $reason) {
            throw new ApiException('VALIDATION_ERROR', 'Indica il motivo del rifiuto', 422, ['fields' => ['reason' => ['Obbligatorio']]]);
        }
        $b->touch();
        $this->businesses->refreshCategoryCounts();
        $this->audit->log('admin.business.'.$action, $b, $old, $b->only(['status', 'is_verified']) + ['reason' => $reason], $b->id);
        $owners = $b->users()->wherePivotIn('role_id', Role::where('name', 'business_owner')->pluck('id'))->get();
        $msg = ['suspend' => 'La tua attivita\' e\' stata sospesa', 'publish' => 'La tua scheda e\' stata pubblicata', 'reject' => 'La tua scheda richiede modifiche', 'verify' => 'La tua attivita\' e\' stata verificata', 'activate' => 'La tua attivita\' e\' stata riattivata'][$action];
        foreach ($owners as $u) { $u->notify(new \App\Notifications\SimpleNotification('business_'.$action, $msg.($reason ? ': '.$reason : ''), ['business_id' => $b->id])); }
        return $b->fresh();
    }

    public function bulk(array $ids, string $action, ?string $reason, User $by): int
    {
        $n = 0;
        foreach (array_slice(array_unique($ids), 0, 200) as $id) { $this->setStatus((int) $id, $action, $reason, $by); $n++; }
        return $n;
    }

    /** Soft-delete attivita' (scompare da directory e liste admin). */
    public function deleteBusiness(int $id, User $by): void
    {
        $b = Business::findOrFail($id);
        $snapshot = $b->only(['id', 'name', 'slug', 'status']);
        Subscription::withoutGlobalScopes()
            ->where('business_id', $b->id)
            ->whereIn('status', ['incomplete', 'trialing', 'active', 'past_due'])
            ->update([
                'status' => 'canceled',
                'cancel_at_period_end' => false,
                'canceled_at' => now(),
                'ended_at' => now(),
            ]);
        $this->entitlements->forget($b->id);
        // Stacca i membri cosi' conteggi/modale utente non restano agganciati all'attivita' soft-deleted
        DB::table('business_users')->where('business_id', $b->id)->delete();
        $b->delete();
        $this->businesses->refreshCategoryCounts();
        $this->audit->log('admin.business.deleted', null, $snapshot, ['deleted_by' => $by->id], $snapshot['id']);
    }

    public function bulkDeleteBusinesses(array $ids, User $by): array
    {
        $deleted = 0;
        $skipped = 0;
        $errors = [];
        foreach (array_slice(array_unique(array_map('intval', $ids)), 0, 200) as $id) {
            try {
                $this->deleteBusiness($id, $by);
                $deleted++;
            } catch (\Throwable $e) {
                $skipped++;
                $errors[] = ['id' => $id, 'message' => $e->getMessage()];
            }
        }

        return compact('deleted', 'skipped', 'errors');
    }

    public function featureOverrides(int $businessId, array $items, User $by)
    {
        $b = Business::findOrFail($businessId);
        DB::transaction(function () use ($b, $items, $by) {
            foreach ($items as $it) {
                $f = Feature::where('code', $it['feature'])->firstOrFail();
                if (array_key_exists('remove', $it) && $it['remove']) {
                    BusinessFeatureOverride::where('business_id', $b->id)->where('feature_id', $f->id)->delete();
                    continue;
                }
                BusinessFeatureOverride::updateOrCreate(['business_id' => $b->id, 'feature_id' => $f->id], [
                    'value_bool' => $f->type === 'boolean' ? (bool) $it['value'] : null, 'value_int' => $f->type === 'limit' ? (int) $it['value'] : null,
                    'value_string' => $f->type === 'enum' ? (string) $it['value'] : null, 'reason' => $it['reason'] ?? null,
                    'expires_at' => $it['expires_at'] ?? null, 'granted_by' => $by->id,
                ]);
            }
        });
        $this->entitlements->forget($b->id);
        $b->touch();
        $this->audit->log('admin.business.feature_overrides', $b, [], ['items' => $items], $b->id);
        return BusinessFeatureOverride::with('feature:id,code,name,type')->where('business_id', $b->id)->get();
    }

    // ---------------- utenti
    public function users(array $p)
    {
        $q = User::with('roles:id,name')
            ->withCount(['businesses' => fn ($b) => $b->whereNull('businesses.deleted_at')])
            ->orderByDesc('id');
        if (! empty($p['q'])) { $q->where(fn ($w) => $w->where('email', 'like', $this->like($p['q']))->orWhere(DB::raw("CONCAT(first_name,' ',last_name)"), 'like', $this->like($p['q']))); }
        if (! empty($p['status'])) { $q->where('status', $p['status']); }
        if (! empty($p['role'])) {
            $role = (string) $p['role'];
            $q->whereHas('roles', fn ($r) => $r->where('name', $role)->where(function ($w) {
                $w->where('scope', 'platform')->orWhereNull('scope');
            }));
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    public function user(int $id): array
    {
        $u = User::with('roles:id,name')->findOrFail($id);
        $roleNames = Role::pluck('name', 'id');
        $businesses = $u->businesses()
            ->whereNull('businesses.deleted_at')
            ->orderBy('businesses.name')
            ->get(['businesses.id', 'name', 'slug', 'status'])
            ->map(fn ($b) => [
                'id' => $b->id,
                'name' => $b->name,
                'slug' => $b->slug,
                'status' => $b->status,
                'role' => $roleNames[$b->pivot->role_id] ?? null,
                'role_id' => (int) $b->pivot->role_id,
            ])
            ->values();

        return $u->toArray() + [
            'businesses' => $businesses,
            'businesses_count' => $businesses->count(),
        ];
    }

    /** Sgancia un'attivita' dall'utente (rimuove la membership in business_users). */
    public function detachUserBusiness(int $userId, int $businessId, User $by): void
    {
        $u = User::findOrFail($userId);
        $m = BusinessUser::where('user_id', $userId)->where('business_id', $businessId)->first();
        if (! $m) {
            throw ApiException::notFound('Associazione');
        }
        $roleId = (int) $m->role_id;
        $m->delete();
        $this->audit->log(
            'admin.user.business_detached',
            $u,
            [],
            ['business_id' => $businessId, 'role_id' => $roleId, 'by' => $by->id],
            $businessId
        );
    }

    public function updateUser(int $id, array $data, User $by): User
    {
        $u = User::findOrFail($id);
        $editingSelf = $u->id === $by->id;
        // un editor non puo' modificare gli account di livello admin (email/password => presa dell'account)
        if (! $editingSelf && $u->isAdminLevel() && ! $by->isAdminLevel()) {
            throw new ApiException('FORBIDDEN', 'Solo un admin puo\' modificare un account admin', 403);
        }
        if ($editingSelf) {
            if (array_key_exists('status', $data) && ($data['status'] ?? null) !== 'active' && ($data['status'] ?? null) !== $u->status) {
                throw ApiException::conflict('SELF_CHANGE', 'Non puoi sospendere o disattivare il tuo account');
            }
            // Nome, email, telefono, password e avatar restano modificabili sul proprio utente.
            unset($data['platform_roles'], $data['status']);
        }
        if (isset($data['platform_roles'])) {
            if (! $by->hasPlatformPermission('admin.roles.manage')) {
                throw new ApiException('FORBIDDEN', 'Serve il permesso "Ruoli e permessi" per assegnare ruoli di piattaforma', 403);
            }
            $roles = $this->normalizePlatformRoles($data['platform_roles']);
            if ((in_array('admin', $roles, true) || $u->isAdminLevel()) && ! $by->isAdminLevel()) {
                throw new ApiException('FORBIDDEN', 'Solo un admin gestisce il ruolo admin', 403);
            }
            $ids = Role::where('scope', 'platform')->whereIn('name', $roles)->pluck('id');
            $u->roles()->syncWithPivotValues($ids, ['created_at' => now()]);
        }
        if (array_key_exists('email', $data) && $data['email'] !== null && $data['email'] !== '') {
            $email = \Illuminate\Support\Str::lower(trim((string) $data['email']));
            if ($email !== $u->email) {
                $data['email'] = $email;
                $data['email_verified_at'] = now();
            } else {
                unset($data['email']);
            }
        }
        $u->fill(array_intersect_key($data, array_flip([
            'first_name', 'last_name', 'email', 'email_verified_at', 'phone', 'mobile', 'pec', 'status',
        ])))->save();
        if (! empty($data['password'])) {
            $u->password = $data['password'];
            $u->save();
        }
        if (($data['status'] ?? null) === 'suspended') {
            $u->tokens()->delete();
        }
        $this->audit->log('admin.user.updated', $u, [], array_diff_key($data, ['password' => 1]));

        return $u->fresh('roles');
    }

    /** Crea un utente (anche staff); invito email oppure password impostata dall'admin. */
    public function createUser(array $data, User $by): User
    {
        $roles = $this->normalizePlatformRoles($data['platform_roles'] ?? []);
        if ($roles && ! $by->hasPlatformPermission('admin.roles.manage')) {
            throw new ApiException('FORBIDDEN', 'Serve il permesso "Ruoli e permessi" per assegnare ruoli di piattaforma', 403);
        }
        if (in_array('admin', $roles, true) && ! $by->isAdminLevel()) {
            throw new ApiException('FORBIDDEN', 'Solo un admin assegna il ruolo admin', 403);
        }
        $password = ! empty($data['password']) ? $data['password'] : \Illuminate\Support\Str::random(40);
        $u = \Illuminate\Support\Facades\DB::transaction(function () use ($data, $roles, $password) {
            $u = User::create([
                'first_name' => $data['first_name'],
                'last_name' => $data['last_name'],
                'email' => \Illuminate\Support\Str::lower($data['email']),
                'phone' => $data['phone'] ?? null,
                'mobile' => $data['mobile'] ?? null,
                'pec' => $data['pec'] ?? null,
                'password' => $password,
                'email_verified_at' => now(),
                'status' => $data['status'] ?? 'active',
            ]);
            if ($roles) {
                $u->roles()->syncWithPivotValues(Role::where('scope', 'platform')->whereIn('name', $roles)->pluck('id'), ['created_at' => now()]);
            }

            return $u;
        });
        if (! empty($data['send_invite']) && empty($data['password'])) {
            \Illuminate\Support\Facades\Password::sendResetLink(['email' => $u->email]);
        }
        $this->audit->log('admin.user.created', $u, [], ['platform_roles' => $roles, 'invite' => ! empty($data['send_invite'])]);

        return $u->fresh('roles');
    }

    public function deleteUser(int $id, User $by): void
    {
        $u = User::findOrFail($id);
        if ($u->id === $by->id) {
            throw ApiException::conflict('SELF_CHANGE', 'Non puoi eliminare il tuo account da qui');
        }
        if ($u->isAdminLevel()) {
            if (! $by->isAdminLevel()) {
                throw new ApiException('FORBIDDEN', 'Solo un admin puo\' eliminare un admin', 403);
            }
            $others = \Illuminate\Support\Facades\DB::table('user_roles')->join('roles', 'roles.id', '=', 'user_roles.role_id')->join('users', 'users.id', '=', 'user_roles.user_id')
                ->where('roles.name', 'admin')->whereNull('users.deleted_at')->where('users.id', '!=', $u->id)->count();
            if (! $others) {
                throw ApiException::conflict('LAST_ADMIN', 'Deve restare almeno un admin');
            }
        }
        $u->tokens()->delete();
        $this->audit->log('admin.user.deleted', $u);
        $u->delete();
    }

    /** Accetta un ruolo singolo o un array; tiene solo admin|user|editor|customer. */
    private function normalizePlatformRoles(mixed $roles): array
    {
        if (is_string($roles) && $roles !== '') {
            $roles = [$roles];
        }
        if (! is_array($roles)) {
            return [];
        }
        $allowed = ['admin', 'user', 'editor', 'customer'];

        return array_values(array_intersect($allowed, $roles));
    }

    /** Eliminazione multipla utenti (salta errori singoli). */
    public function bulkDeleteUsers(array $ids, User $by): array
    {
        $deleted = 0;
        $skipped = 0;
        $errors = [];
        foreach (array_slice(array_unique(array_map('intval', $ids)), 0, 200) as $id) {
            try {
                $this->deleteUser($id, $by);
                $deleted++;
            } catch (\Throwable $e) {
                $skipped++;
                $errors[] = ['id' => $id, 'message' => $e->getMessage()];
            }
        }

        return compact('deleted', 'skipped', 'errors');
    }

    // ---------------- piani
    public function plans()
    {
        return SubscriptionPlan::with(['prices', 'planFeatures.feature'])->orderBy('sort_order')->get();
    }

    public function updatePlan(int $id, array $data): SubscriptionPlan
    {
        $plan = SubscriptionPlan::findOrFail($id);
        DB::transaction(function () use ($plan, $data) {
            $plan->fill(array_intersect_key($data, array_flip(['name', 'description', 'trial_days', 'is_public', 'is_active', 'highlight_label', 'sort_order'])))->save();
            foreach ($data['prices'] ?? [] as $p) {
                $current = PlanPrice::where('plan_id', $plan->id)->where('billing_interval', $p['interval'])->where('is_active', 1)->first();
                if ($current && $current->amount_cents === (int) $p['amount_cents'] && ($p['gateway_price_id'] ?? $current->gateway_price_id) === $current->gateway_price_id) { continue; }
                if ($current && $current->amount_cents === (int) $p['amount_cents']) { $current->update(['gateway_price_id' => $p['gateway_price_id'] ?? null]); continue; }
                // nuovo prezzo: il precedente resta (inattivo) per gli abbonamenti esistenti
                $current?->update(['is_active' => 0]);
                PlanPrice::create(['plan_id' => $plan->id, 'billing_interval' => $p['interval'], 'amount_cents' => (int) $p['amount_cents'], 'currency' => 'EUR',
                    'gateway' => $current->gateway ?? 'stripe', 'gateway_price_id' => $p['gateway_price_id'] ?? null, 'is_active' => 1]);
            }
        });
        $this->entitlements->forget();
        $this->audit->log('admin.plan.updated', $plan, [], $data);
        return $plan->fresh(['prices', 'planFeatures.feature']);
    }

    public function updatePlanFeatures(int $id, array $items): SubscriptionPlan
    {
        $plan = SubscriptionPlan::findOrFail($id);
        DB::transaction(function () use ($plan, $items) {
            $codes = collect($items)->pluck('feature')->filter()->unique()->values();
            $featureIds = Feature::whereIn('code', $codes)->pluck('id');
            $query = PlanFeature::where('plan_id', $plan->id);
            if ($featureIds->isEmpty()) {
                $query->delete();
            } else {
                $query->whereNotIn('feature_id', $featureIds)->delete();
            }
            foreach ($items as $it) {
                $f = Feature::where('code', $it['feature'])->firstOrFail();
                if (! empty($it['name'])) {
                    $name = trim((string) $it['name']);
                    if ($name !== '' && $name !== $f->name) {
                        $f->update(['name' => mb_substr($name, 0, 150)]);
                    }
                }
                PlanFeature::query()->upsert([[
                    'plan_id' => $plan->id, 'feature_id' => $f->id,
                    'value_bool' => $f->type === 'boolean' ? (int) (bool) $it['value'] : null,
                    'value_int' => $f->type === 'limit' ? (int) $it['value'] : null,
                    'value_string' => $f->type === 'enum' ? (string) $it['value'] : null,
                ]], ['plan_id', 'feature_id'], ['value_bool', 'value_int', 'value_string']);
            }
        });
        $this->entitlements->forget();
        $this->audit->log('admin.plan.features', $plan, [], ['items' => $items]);
        return $plan->fresh(['prices', 'planFeatures.feature']);
    }

    /**
     * Crea una funzionalita' nel catalogo (usata dal form Aggiungi nel piano).
     *
     * @param  array{name:string,type:string,code?:string,group_name?:string,description?:string|null,options?:array|null,sort_order?:int}  $data
     */
    public function createFeature(array $data): Feature
    {
        $name = trim((string) $data['name']);
        $type = (string) $data['type'];
        $group = trim((string) ($data['group_name'] ?? 'custom')) ?: 'custom';
        $code = trim((string) ($data['code'] ?? ''));
        if ($code === '') {
            $code = $this->makeFeatureCode($name, $group);
        }
        if (Feature::where('code', $code)->exists()) {
            throw new \App\Exceptions\ApiException('VALIDATION_ERROR', 'Codice funzionalita\' gia\' in uso', 422, [
                'fields' => ['code' => ['Scegli un codice diverso']],
            ]);
        }
        $options = null;
        if ($type === 'enum') {
            $raw = $data['options'] ?? [];
            if (is_string($raw)) {
                $raw = preg_split('/\s*,\s*/', $raw, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            }
            $options = array_values(array_filter(array_map('strval', (array) $raw)));
            if (! $options) {
                throw new \App\Exceptions\ApiException('VALIDATION_ERROR', 'Per il tipo enum indica almeno un\'opzione', 422, [
                    'fields' => ['options' => ['Obbligatorio']],
                ]);
            }
        }
        $sort = isset($data['sort_order']) ? (int) $data['sort_order'] : ((int) Feature::max('sort_order') + 1);
        $f = Feature::create([
            'code' => $code,
            'name' => mb_substr($name, 0, 150),
            'type' => $type,
            'group_name' => mb_substr($group, 0, 64),
            'description' => isset($data['description']) ? mb_substr((string) $data['description'], 0, 255) : null,
            'options' => $options,
            'sort_order' => $sort,
        ]);
        $this->entitlements->forget();
        $this->audit->log('admin.feature.created', $f, [], ['code' => $f->code, 'type' => $f->type]);

        return $f->fresh();
    }

    private function makeFeatureCode(string $name, string $group): string
    {
        $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '_', $name) ?? '', '_'));
        $slug = $slug !== '' ? $slug : 'feature';
        $prefix = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '_', $group) ?? '', '_')) ?: 'custom';
        $base = mb_substr($prefix.'.'.$slug, 0, 60);
        $code = $base;
        $i = 2;
        while (Feature::where('code', $code)->exists()) {
            $code = mb_substr($base, 0, 58).'_'.$i;
            $i++;
        }

        return $code;
    }

    // ---------------- abbonamenti e pagamenti
    public function subscriptions(array $p)
    {
        $q = Subscription::withoutGlobalScopes()
            ->with([
                'plan:id,code,name',
                'price',
                'business:id,name,slug,deleted_at',
                'user:id,first_name,last_name,email',
            ])
            ->addSelect([
                'latest_invoice_id' => Invoice::withoutGlobalScopes()
                    ->select('id')
                    ->whereColumn('subscription_id', 'subscriptions.id')
                    ->orderByDesc('id')
                    ->limit(1),
            ])
            ->orderByDesc('id');
        if (! empty($p['status'])) { $q->where('status', $p['status']); }
        if (! empty($p['plan'])) { $q->whereHas('plan', fn ($x) => $x->where('code', $p['plan'])); }
        if (! empty($p['business_id'])) { $q->where('business_id', $p['business_id']); }
        if (! empty($p['user_id'])) { $q->where('user_id', (int) $p['user_id']); }
        if (! empty($p['q'])) {
            $like = $this->like((string) $p['q']);
            $q->where(function ($w) use ($like, $p) {
                if (ctype_digit((string) $p['q'])) {
                    $w->orWhere('subscriptions.id', (int) $p['q']);
                }
                $w->orWhere('subscriptions.gateway', 'like', $like)
                    ->orWhereHas('business', fn ($b) => $b->where('name', 'like', $like)->orWhere('slug', 'like', $like))
                    ->orWhereHas('plan', fn ($pl) => $pl->where('code', 'like', $like)->orWhere('name', 'like', $like))
                    ->orWhereHas('user', fn ($u) => $u->where('email', 'like', $like)
                        ->orWhere(DB::raw("CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,''))"), 'like', $like));
            });
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    /** Assegnazione manuale di un piano (omaggio/accordo commerciale): nessun addebito. */
    public function assignPlan(int $businessId, string $planCode, ?string $until, User $by, string $gateway = 'manual', string $status = 'active', string $interval = 'month', ?string $activatedAt = null, ?int $userId = null): Subscription
    {
        $b = Business::findOrFail($businessId);
        $plan = SubscriptionPlan::where('code', $planCode)->firstOrFail();
        $gateway = $this->normalizeSubscriptionGateway($gateway);
        $status = in_array($status, ['active', 'trialing', 'past_due', 'incomplete'], true) ? $status : 'active';
        $interval = in_array($interval, ['month', 'year'], true) ? $interval : 'month';
        $userId = $this->resolveSubscriptionUserId($b, $userId);
        $start = $activatedAt ? Carbon::parse($activatedAt)->startOfDay() : now();
        $until = $this->resolvePeriodEnd($until, $start, $interval);
        $price = PlanPrice::where('plan_id', $plan->id)->where('billing_interval', $interval)->where('is_active', 1)->first();
        return DB::transaction(function () use ($b, $plan, $until, $by, $gateway, $status, $start, $price, $interval, $userId) {
            $cur = $this->entitlements->currentSubscription($b);
            if ($cur && $cur->gateway === app(PaymentGateway::class)->name() && $cur->gateway_subscription_id) {
                throw ApiException::conflict('GATEWAY_SUBSCRIPTION', 'L\'attivita\' ha un abbonamento a pagamento attivo: gestiscilo dal gateway');
            }
            Subscription::withoutGlobalScopes()->where('business_id', $b->id)->whereIn('status', ['incomplete', 'trialing', 'active', 'past_due'])->update(['status' => 'canceled', 'ended_at' => now(), 'canceled_at' => now()]);
            $s = Subscription::create([
                'business_id' => $b->id,
                'user_id' => $userId,
                'plan_id' => $plan->id,
                'plan_price_id' => $price?->id,
                'status' => $status,
                'gateway' => $gateway,
                'current_period_start' => $start,
                'current_period_end' => $until,
                'cancel_at_period_end' => (bool) $until,
            ]);
            $this->entitlements->forget($b->id);
            $b->touch();
            $this->audit->log('admin.subscription.assigned', $s, [], ['plan' => $plan->code, 'until' => $until, 'gateway' => $gateway, 'interval' => $interval, 'user_id' => $userId], $b->id);
            $s = $s->load(['plan:id,code,name', 'price:id,billing_interval,amount_cents', 'business:id,name,slug', 'user:id,first_name,last_name,email']);
            app(\App\Services\Billing\SubscriptionNotifier::class)->onSubscriptionReady($s, $by);

            return $s;
        });
    }

    /** Utente obbligatorio per l'abbonamento: usa quello passato o il titolare dell'attivita'. */
    private function resolveSubscriptionUserId(Business $b, ?int $userId): int
    {
        if ($userId) {
            $u = User::with('roles')->find($userId);
            if (! $u) {
                throw ApiException::notFound('Utente');
            }
            if (($u->status ?? 'active') !== 'active') {
                throw new ApiException('VALIDATION_ERROR', 'Puoi associare solo utenti attivi', 422, ['fields' => ['user_id' => ['Utente non attivo']]]);
            }
            if (! $u->hasPlatformRole('user')) {
                throw new ApiException('VALIDATION_ERROR', 'Puoi associare solo utenti con ruolo user', 422, ['fields' => ['user_id' => ['Solo ruolo user']]]);
            }

            return (int) $u->id;
        }
        $ownerRoleId = (int) Role::where('name', 'business_owner')->value('id');
        $ownerId = $ownerRoleId
            ? (int) BusinessUser::where('business_id', $b->id)->where('role_id', $ownerRoleId)->value('user_id')
            : 0;
        if ($ownerId) {
            return $ownerId;
        }
        throw new ApiException('VALIDATION_ERROR', 'Seleziona l\'utente a cui associare l\'abbonamento', 422, ['fields' => ['user_id' => ['Obbligatorio']]]);
    }

    /** Aggiorna piano/stato/scadenza di un abbonamento esistente (cambio piano = nuova riga). */
    public function updateSubscription(int $subscriptionId, array $data, User $by): Subscription
    {
        $s = Subscription::withoutGlobalScopes()->with(['plan', 'price'])->findOrFail($subscriptionId);
        $planCode = strtoupper((string) ($data['plan_code'] ?? $s->plan?->code ?? ''));
        $gateway = $this->normalizeSubscriptionGateway($data['payment_method'] ?? $data['gateway'] ?? $s->gateway ?? 'manual');
        $interval = in_array($data['interval'] ?? null, ['month', 'year'], true)
            ? $data['interval']
            : ($s->price?->billing_interval ?: 'month');
        $activatedAt = $data['activated_at'] ?? null;
        $start = $activatedAt
            ? Carbon::parse($activatedAt)->startOfDay()
            : ($s->current_period_start ?: now());
        $until = $data['until'] ?? null;
        if ($until === '') { $until = null; }
        if ($until === null && ! empty($data['interval'])) {
            $until = $this->resolvePeriodEnd(null, $start, $interval);
        } elseif ($until !== null) {
            $until = Carbon::parse($until)->toDateString();
        }
        $status = (string) ($data['status'] ?? $s->status);
        $cancelAtEnd = array_key_exists('cancel_at_period_end', $data) ? (bool) $data['cancel_at_period_end'] : (bool) $s->cancel_at_period_end;

        $biz = Business::withTrashed()->findOrFail((int) ($data['business_id'] ?? $s->business_id));
        $explicitUser = array_key_exists('user_id', $data) && $data['user_id'] !== null && $data['user_id'] !== ''
            ? (int) $data['user_id']
            : ($s->user_id ? (int) $s->user_id : null);
        $userId = $this->resolveSubscriptionUserId($biz, $explicitUser);

        if ($planCode && $planCode !== ($s->plan?->code ?? '')) {
            return $this->assignPlan(
                (int) $s->business_id,
                $planCode,
                $until,
                $by,
                $gateway,
                in_array($status, ['canceled', 'expired'], true) ? 'active' : $status,
                $interval,
                $activatedAt,
                $userId
            );
        }

        return DB::transaction(function () use ($s, $status, $until, $cancelAtEnd, $gateway, $by, $interval, $start, $data, $userId) {
            $price = PlanPrice::where('plan_id', $s->plan_id)->where('billing_interval', $interval)->where('is_active', 1)->first();
            $payload = [
                'gateway' => $gateway,
                'user_id' => $userId,
                'cancel_at_period_end' => $cancelAtEnd,
            ];
            if ($price) {
                $payload['plan_price_id'] = $price->id;
            }
            if (! empty($data['activated_at']) || ! empty($data['interval'])) {
                $payload['current_period_start'] = $start;
            }
            if (in_array($status, ['active', 'trialing', 'past_due', 'canceled', 'expired', 'incomplete'], true)) {
                $payload['status'] = $status;
                if (in_array($status, ['canceled', 'expired'], true)) {
                    $payload['canceled_at'] = $s->canceled_at ?: now();
                    $payload['ended_at'] = $s->ended_at ?: now();
                    $payload['cancel_at_period_end'] = false;
                } elseif (in_array($s->status, ['canceled', 'expired'], true)) {
                    $payload['canceled_at'] = null;
                    $payload['ended_at'] = null;
                }
            }
            if ($until !== null) {
                $payload['current_period_end'] = $until;
            }
            $s->update($payload);
            $this->entitlements->forget($s->business_id);
            $this->audit->log('admin.subscription.updated', $s, [], ['status' => $s->status, 'gateway' => $s->gateway, 'interval' => $interval, 'user_id' => $userId], $s->business_id);
            $fresh = $s->fresh(['plan:id,code,name', 'price:id,billing_interval,amount_cents', 'business:id,name,slug', 'user:id,first_name,last_name,email']);
            if ($userId && in_array($fresh->status, ['active', 'trialing', 'incomplete', 'past_due'], true)) {
                app(\App\Services\Billing\SubscriptionNotifier::class)->ensureBusinessOwner(
                    Business::withTrashed()->findOrFail((int) $fresh->business_id),
                    $userId,
                    $by
                );
            }

            return $fresh;
        });
    }

    /** Calcola current_period_end da attivazione + periodicità, oppure usa until se già valorizzato. */
    private function resolvePeriodEnd(?string $until, $start, string $interval): ?string
    {
        if ($until !== null && $until !== '') {
            return Carbon::parse($until)->toDateString();
        }
        $from = $start instanceof Carbon ? $start->copy() : Carbon::parse($start);
        return $interval === 'year'
            ? $from->addYear()->toDateString()
            : $from->addMonth()->toDateString();
    }

    public function setCancelAtPeriodEnd(int $subscriptionId, bool $flag, User $by): Subscription
    {
        $s = Subscription::withoutGlobalScopes()->findOrFail($subscriptionId);
        if (! in_array($s->status, ['active', 'trialing', 'past_due'], true)) {
            throw ApiException::conflict('NOT_LIVE', 'Solo gli abbonamenti attivi possono essere disdetti a fine periodo');
        }
        $s->update(['cancel_at_period_end' => $flag]);
        $this->entitlements->forget($s->business_id);
        $this->audit->log('admin.subscription.cancel_at_period_end', $s, [], ['flag' => $flag], $s->business_id);
        return $s->fresh(['plan:id,code,name', 'business:id,name,slug']);
    }

    public function cancelSubscription(int $subscriptionId, ?string $reason, User $by): Subscription
    {
        $s = Subscription::withoutGlobalScopes()->findOrFail($subscriptionId);
        if (in_array($s->status, ['canceled', 'expired'], true)) {
            return $s->load(['plan:id,code,name', 'business:id,name,slug']);
        }
        $s->update([
            'status' => 'canceled',
            'cancel_at_period_end' => false,
            'canceled_at' => now(),
            'ended_at' => now(),
        ]);
        $this->entitlements->forget($s->business_id);
        $this->audit->log('admin.subscription.canceled', $s, [], ['reason' => $reason], $s->business_id);
        return $s->fresh(['plan:id,code,name', 'business:id,name,slug']);
    }

    public function deleteSubscription(int $subscriptionId, User $by): void
    {
        $s = Subscription::withoutGlobalScopes()->findOrFail($subscriptionId);
        $businessId = $s->business_id;
        $s->delete();
        $this->entitlements->forget($businessId);
        $this->audit->log('admin.subscription.deleted', null, [], ['subscription_id' => $subscriptionId], $businessId);
    }

    public function bulkDeleteSubscriptions(array $ids, User $by): array
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $rows = Subscription::withoutGlobalScopes()->whereIn('id', $ids)->get();
        $deleted = 0;
        foreach ($rows as $s) {
            $businessId = $s->business_id;
            $s->delete();
            $this->entitlements->forget($businessId);
            $deleted++;
        }
        $this->audit->log('admin.subscription.bulk_deleted', null, [], ['ids' => $ids, 'deleted' => $deleted]);
        return ['deleted' => $deleted];
    }

    public function subscriptionInvoicePdf(int $subscriptionId): string
    {
        $s = Subscription::withoutGlobalScopes()->findOrFail($subscriptionId);
        $inv = Invoice::withoutGlobalScopes()->where('subscription_id', $s->id)->orderByDesc('id')->first()
            ?: Invoice::withoutGlobalScopes()->where('business_id', $s->business_id)->orderByDesc('id')->first();
        if (! $inv) {
            throw ApiException::notFound('Fattura');
        }
        return app(\App\Services\Billing\InvoiceService::class)->pdf($inv);
    }

    private function normalizeSubscriptionGateway(string $raw): string
    {
        $raw = strtolower(trim($raw));
        return match ($raw) {
            'card', 'credit_card', 'stripe' => 'stripe',
            'paypal' => 'paypal',
            'nexi', 'xpay' => 'nexi',
            'bank_transfer', 'bonifico', 'sepa', 'sepa_debit', 'bank' => 'bank',
            'cash', 'contante', 'contanti' => 'cash',
            'demo' => 'demo',
            default => 'manual',
        };
    }

    public function payments(array $p)
    {
        $q = Payment::with('business:id,name')->orderByDesc('id');
        if (! empty($p['status'])) { $q->where('status', $p['status']); }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    public function refund(int $paymentId, ?int $amount, User $by): Payment
    {
        $p = Payment::findOrFail($paymentId);
        if ($p->status !== 'succeeded' && $p->status !== 'partially_refunded') {
            throw ApiException::conflict('NOT_REFUNDABLE', 'Il pagamento non e\' rimborsabile');
        }
        $gw = app(PaymentGateway::class);
        if ($p->gateway !== $gw->name()) {
            throw ApiException::conflict('NOT_REFUNDABLE', 'Pagamento non gestito dal gateway configurato');
        }
        $max = $p->amount_cents - $p->refunded_cents;
        $amount = $amount ? min($amount, $max) : $max;
        $res = $gw->refund($p->gateway_payment_id, $amount);
        $ref = $p->refunded_cents + $res['amount_cents'];
        $p->update(['refunded_cents' => $ref, 'status' => $ref >= $p->amount_cents ? 'refunded' : 'partially_refunded']);
        $this->audit->log('admin.payment.refund', $p, [], ['amount_cents' => $amount], $p->business_id);
        return $p;
    }

    public function invoices(array $p)
    {
        $q = Invoice::with('business:id,name')->orderByDesc('id');
        if (! empty($p['year'])) { $q->where('fiscal_year', $p['year']); }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    // ---------------- moderazione
    public function reviewsList(array $p)
    {
        $q = BusinessReview::withoutGlobalScopes()->with('business:id,name,slug')->orderByDesc('id');
        $q->where('status', $p['status'] ?? 'pending');
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    public function moderateReview(int $id, string $status, ?string $note, User $by): BusinessReview
    {
        $r = BusinessReview::withoutGlobalScopes()->findOrFail($id);
        $res = $this->reviews->moderate($r, $status, $note);
        $this->audit->log('admin.review.'.$status, $r, [], ['note' => $note], $r->business_id);
        return $res;
    }

    public function reports(array $p)
    {
        $q = Report::orderByDesc('id');
        if (! empty($p['status'])) { $q->where('status', $p['status']); } else { $q->whereIn('status', ['open', 'in_review']); }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    public function updateReport(int $id, array $data, User $by): Report
    {
        $r = Report::findOrFail($id);
        $r->update($data + (in_array($data['status'], ['resolved', 'dismissed'], true) ? ['resolved_by' => $by->id, 'resolved_at' => now()] : []));
        $this->audit->log('admin.report.'.$data['status'], $r, [], $data);
        return $r;
    }

    public function websites(array $p)
    {
        $q = Website::withoutGlobalScopes()->with('business:id,name')->orderByDesc('id');
        if (! empty($p['status'])) { $q->where('status', $p['status']); }
        if (! empty($p['q'])) { $q->where('slug', 'like', $this->like($p['q'])); }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 25)));
    }

    public function suspendWebsite(int $id, bool $suspend, ?string $reason): Website
    {
        $w = Website::withoutGlobalScopes()->findOrFail($id);
        $w->update(['status' => $suspend ? 'suspended' : ($w->published_version_id ? 'published' : 'draft')]);
        $this->audit->log('admin.website.'.($suspend ? 'suspended' : 'restored'), $w, [], ['reason' => $reason], $w->business_id);
        return $w;
    }

    public function searchLogs(array $p)
    {
        $q = SearchLog::orderByDesc('id');
        if (! empty($p['zero_results'])) { $q->where('results_count', 0); }
        if (! empty($p['q'])) { $q->where('normalized_query', 'like', $this->like($p['q'])); }
        return $q->paginate(min(200, (int) ($p['per_page'] ?? 50)));
    }

    public function auditLogs(array $p)
    {
        $q = AuditLog::orderByDesc('id');
        foreach (['user_id', 'business_id'] as $k) { if (! empty($p[$k])) { $q->where($k, $p[$k]); } }
        if (! empty($p['action'])) { $q->where('action', 'like', str_replace(['%', '_'], ['\%', '\_'], $p['action']).'%'); }
        $page = $q->paginate(min(200, (int) ($p['per_page'] ?? 50)));
        $page->getCollection()->transform(fn ($a) => array_merge($a->toArray(), ['ip_address' => $a->ip_address ? @inet_ntop($a->ip_address) : null]));
        return $page;
    }


}

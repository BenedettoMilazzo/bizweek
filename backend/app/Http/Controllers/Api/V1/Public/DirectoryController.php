<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Report;
use App\Services\Business\BusinessReadModel;
use App\Services\Business\GeoService;
use App\Services\Business\ReviewService;
use App\Services\Business\StatsService;
use App\Services\Directory\CatalogueService;
use App\Services\Directory\SearchService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class DirectoryController extends Controller
{
    public function __construct(
        private CatalogueService $catalogue,
        private SearchService $search,
        private BusinessReadModel $readModel,
        private GeoService $geo,
        private StatsService $stats,
        private ReviewService $reviews,
    ) {}

    private function sessionHash(Request $r): string
    {
        return hash('sha256', $r->ip().'|'.$r->userAgent().'|'.now()->toDateString().'|'.config('app.key'));
    }

    public function home()
    {
        return ApiResponse::ok($this->catalogue->home());
    }

    public function categories()
    {
        return ApiResponse::ok($this->catalogue->categoryTree());
    }

    public function category(string $slug)
    {
        return ApiResponse::ok($this->catalogue->category($slug));
    }

    public function search(Request $request)
    {
        $f = $request->validate([
            'q' => 'nullable|string|max:120',
            'category' => 'nullable|string|max:170',
            'where' => 'nullable|string|max:170',
            'lat' => 'nullable|numeric|between:-90,90|required_with:lng',
            'lng' => 'nullable|numeric|between:-180,180|required_with:lat',
            'radius_km' => 'nullable|numeric|min:1|max:200',
            'open_now' => 'nullable|boolean',
            'verified' => 'nullable|boolean',
            'min_rating' => 'nullable|numeric|min:1|max:5',
            'attributes' => 'nullable|array',
            'attributes.*' => 'string|max:64',
            'sort' => 'nullable|in:relevance,rating,distance,recent,name',
            'page' => 'nullable|integer|min:1',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);
        $cfg = app(\App\Services\Settings\SettingsService::class);
        $f['per_page'] ??= $cfg->int('search.per_page'); // Impostazioni > Classificatore
        if (isset($f['lat']) && empty($f['radius_km'])) { $f['radius_km'] = $cfg->int('search.default_radius_km'); }
        [$page, $cards] = $this->search->search($f, $request->user('sanctum')?->id, $this->sessionHash($request));
        return ApiResponse::ok($cards, 200, ['pagination' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'last_page' => $page->lastPage()]]);
    }

    public function suggest(Request $request)
    {
        return ApiResponse::ok($this->search->suggest((string) $request->query('q', '')));
    }

    public function business(Request $request, string $slug)
    {
        $b = Business::where('slug', $slug)->where('status', 'published')->firstOrFail();
        $data = $this->readModel->for($b);
        $data['json_ld'] = $this->readModel->jsonLd($data, config('app.frontend_url'));
        $data['website_url'] = app(\App\Services\Builder\PublicSiteService::class)->liveUrlFor($b->id);
        return ApiResponse::ok($data);
    }

    public function businessReviews(string $slug)
    {
        $b = Business::where('slug', $slug)->where('status', 'published')->firstOrFail();
        return ApiResponse::paginated($this->reviews->publicList($b));
    }

    public function submitReview(Request $request, string $slug)
    {
        $b = Business::where('slug', $slug)->firstOrFail();
        $min = max(1, app(\App\Services\Settings\SettingsService::class)->int('reviews.min_length'));
        $data = $request->validate(['rating' => 'required|integer|between:1,5', 'title' => 'nullable|string|max:150', 'body' => 'required|string|min:'.$min.'|max:3000']);
        $review = $this->reviews->submit($b, $request->user(), $data, $request->ip());
        return ApiResponse::created(['id' => $review->id, 'status' => $review->status, 'message' => $review->status === 'approved' ? 'Grazie! La recensione e\' stata pubblicata.' : 'Grazie! La recensione sara\' pubblicata dopo la moderazione.']);
    }

    public function event(Request $request, string $slug)
    {
        $data = $request->validate(['type' => 'required|in:'.implode(',', array_keys(StatsService::COLUMNS)), 'source' => 'nullable|in:portal,website,search,api']);
        $b = Business::where('slug', $slug)->where('status', 'published')->firstOrFail();
        $this->stats->track($b->id, $data['type'], $data['source'] ?? 'portal', $this->sessionHash($request), $request->headers->get('referer'), (string) $request->userAgent());
        return ApiResponse::ok(null, 202);
    }

    public function submitMessage(Request $request, string $slug)
    {
        $b = Business::where('slug', $slug)->where('status', 'published')->whereNull('deleted_at')->firstOrFail();
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:191',
            'phone' => 'nullable|string|max:40',
            'subject' => 'nullable|string|max:150',
            'body' => 'required|string|min:10|max:4000',
        ]);

        $id = \Illuminate\Support\Facades\DB::table('business_messages')->insertGetId([
            'business_id' => $b->id,
            'name' => $data['name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'subject' => $data['subject'] ?? 'Richiesta prenotazione / contatto',
            'body' => $data['body'],
            'status' => 'new',
            'ip' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 500),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        try {
            $this->stats->track($b->id, 'form_submit', 'portal', $this->sessionHash($request), $request->headers->get('referer'), (string) $request->userAgent());
        } catch (\Throwable $e) {
            // non bloccare l'invio se la metrica non e' disponibile
        }

        return ApiResponse::created([
            'id' => $id,
            'message' => 'Messaggio inviato. L\'attivita\' ti ricontattera\' al piu\' presto.',
        ]);
    }

    public function report(Request $request)
    {
        $data = $request->validate([
            'type' => 'required|in:business,business_review,website',
            'id' => 'required|integer',
            'reason' => 'required|in:spam,offensive,fake,wrong_info,copyright,closed,other',
            'message' => 'nullable|string|max:2000',
            'email' => 'nullable|email|max:191',
        ]);
        $r = app(\App\Services\Directory\ReportService::class)->create($data, $request->user('sanctum')?->id);
        return ApiResponse::created(['id' => $r->id]);
    }

    public function regions()
    {
        return ApiResponse::ok($this->geo->regions());
    }

    public function provinces(string $slug)
    {
        return ApiResponse::ok($this->geo->provincesOfRegion($slug));
    }

    public function municipalities(string $slug)
    {
        return ApiResponse::ok($this->geo->municipalitiesOfProvince($slug));
    }

    public function locationSearch(Request $request)
    {
        return ApiResponse::ok($this->geo->search((string) $request->query('q', '')));
    }

    public function landing(Request $request, string $categorySlug, string $locationSlug)
    {
        return ApiResponse::ok($this->catalogue->landing($categorySlug, $locationSlug, $request->only(['sort', 'page'])));
    }

    public function page(string $slug)
    {
        return ApiResponse::ok($this->catalogue->cmsPage($slug));
    }

    public function banners(Request $request)
    {
        return ApiResponse::ok($this->catalogue->banners($request->query('placement')));
    }
}

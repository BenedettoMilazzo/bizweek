<?php

namespace App\Http\Controllers\Api\V1\Business;

use App\Http\Controllers\Controller;
use App\Models\BusinessLocation;
use App\Services\Billing\EntitlementService;
use App\Services\Business\BusinessService;
use App\Services\Business\CatalogService;
use App\Services\Business\LocationService;
use App\Services\Business\MediaService;
use App\Services\Business\ReviewService;
use App\Services\Business\StatsService;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Request;

/** Pannello aziendale (/business/*): opera sempre sull'attivita' corrente (X-Business-Id). */
class BusinessAreaController extends Controller
{
    public function __construct(
        private TenantContext $ctx,
        private BusinessService $businesses,
        private LocationService $locations,
        private CatalogService $catalog,
        private MediaService $media,
        private ReviewService $reviews,
        private StatsService $stats,
        private EntitlementService $entitlements,
    ) {}

    public function dashboard()
    {
        $b = $this->ctx->business();
        $stats = null;
        try { $stats = $this->stats->summary($b, 30); } catch (\App\Exceptions\ApiException) { $stats = null; }
        $completion = $this->completion($b);
        return ApiResponse::ok([
            'business' => $this->businesses->profile($b),
            'entitlements' => $this->entitlements->summary($b),
            'completion' => $completion,
            'stats' => $stats,
            'pending_reviews' => \App\Models\BusinessReview::where('business_id', $b->id)->where('status', 'pending')->count(),
            'media_usage' => $this->media->usage($b),
            'catalog_usage' => ['used' => $this->catalog->count($b), 'limit' => $this->entitlements->features($b)['catalog.items.max'] ?? 0],
            'locations_usage' => ['used' => BusinessLocation::where('business_id', $b->id)->count(), 'limit' => $this->entitlements->features($b)['listing.locations.max'] ?? 0],
            // messaggi, ordini, prenotazioni, follower e coupon della propria attivita'
            'engagement' => app(\App\Services\Engagement\InsightsService::class)->businessSummary($b),
        ]);
    }

    private function completion($b): array
    {
        $checks = [
            'short_description' => (bool) $b->short_description,
            'description' => (bool) $b->description,
            'logo' => (bool) $b->logo_media_id,
            'cover' => (bool) $b->cover_media_id,
            'contacts' => \App\Models\BusinessContact::where('business_id', $b->id)->exists(),
            'opening_hours' => \App\Models\BusinessOpeningHour::where('business_id', $b->id)->exists(),
            'gallery' => \App\Models\BusinessMedia::where('business_id', $b->id)->where('collection', 'gallery')->exists(),
            'services' => $this->catalog->count($b) > 0,
        ];
        return ['percent' => (int) round(count(array_filter($checks)) / count($checks) * 100), 'checks' => $checks];
    }

    public function profile()
    {
        return ApiResponse::ok($this->businesses->profile($this->ctx->business()));
    }

    public function updateProfile(Request $request)
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|min:2|max:191',
            'short_description' => 'nullable|string|max:300',
            'description' => 'nullable|string|max:10000',
            'founded_year' => 'nullable|integer|min:1800|max:'.date('Y'),
            'logo_media_id' => 'nullable|integer',
            'cover_media_id' => 'nullable|integer',
        ]);
        $this->businesses->updateProfile($this->ctx->business(), $data, $request->user());
        return ApiResponse::ok($this->businesses->profile($this->ctx->business()->fresh()));
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'google_place_id' => 'sometimes|nullable|string|max:255',
            'ecommerce' => 'sometimes|nullable|array',
            'ecommerce.enabled' => 'sometimes|boolean',
            'ecommerce.cart_enabled' => 'sometimes|boolean',
            'catalog_kind' => 'sometimes|nullable|in:products,services',
            'public_tabs' => 'sometimes|nullable|array',
            'public_tabs.booking' => 'sometimes|boolean',
            'public_tabs.contacts' => 'sometimes|boolean',
        ]);
        $b = $this->businesses->updateSettings($this->ctx->business(), $data, $request->user());

        return ApiResponse::ok($this->businesses->profile($b));
    }

    public function fiscal()
    {
        return ApiResponse::ok($this->ctx->business()->only(['legal_name', 'vat_number', 'tax_code', 'rea_number', 'sdi_code', 'pec_email']));
    }

    public function updateFiscal(Request $request)
    {
        $data = $request->validate([
            'legal_name' => 'nullable|string|max:191',
            'vat_number' => ['nullable', 'regex:/^(IT)?\d{11}$/'],
            'tax_code' => ['nullable', 'regex:/^([A-Z0-9]{16}|\d{11})$/i'],
            'rea_number' => 'nullable|string|max:30',
            'sdi_code' => 'nullable|alpha_num|size:7',
            'pec_email' => 'nullable|email|max:191',
        ]);
        $b = $this->businesses->updateFiscal($this->ctx->business(), $data, $request->user());
        return ApiResponse::ok($b->only(array_keys($data)));
    }

    public function seo()
    {
        $b = $this->ctx->business()->loadMissing(['cover', 'logo', 'primaryLocation', 'categories']);
        $coverUrl = $b->cover?->url ?? null;
        $primaryCat = $b->categories->first(fn ($c) => (bool) ($c->pivot->is_primary ?? false));
        $publicPath = '/attivita/'.($primaryCat?->slug ?: 'scheda').'/'.$b->slug;

        return ApiResponse::ok([
            'seo_title' => $b->seo_title,
            'seo_description' => $b->seo_description,
            'seo_noindex' => (bool) $b->seo_noindex,
            'og_title' => $b->og_title,
            'og_description' => $b->og_description,
            'twitter_title' => $b->twitter_title,
            'twitter_description' => $b->twitter_description,
            'preview' => [
                'name' => $b->name,
                'slug' => $b->slug,
                'path' => $publicPath,
                'city' => $b->primaryLocation?->city,
                'cover_url' => $coverUrl,
                'logo_url' => $b->logo?->url ?? null,
                'short_description' => $b->short_description,
            ],
        ]);
    }

    public function updateSeo(Request $request)
    {
        $data = $request->validate([
            'seo_title' => 'nullable|string|max:70',
            'seo_description' => 'nullable|string|max:170',
            'seo_noindex' => 'sometimes|boolean',
            'og_title' => 'nullable|string|max:120',
            'og_description' => 'nullable|string|max:300',
            'twitter_title' => 'nullable|string|max:120',
            'twitter_description' => 'nullable|string|max:300',
        ]);
        $b = $this->businesses->updateSeo($this->ctx->business(), $data, $request->user());

        return ApiResponse::ok($b->only([
            'seo_title', 'seo_description', 'seo_noindex',
            'og_title', 'og_description', 'twitter_title', 'twitter_description',
        ]));
    }

    public function publication()
    {
        $b = $this->ctx->business();
        return ApiResponse::ok($b->only(['status', 'status_reason', 'published_at']));
    }

    public function updatePublication(Request $request)
    {
        $data = $request->validate(['action' => 'required|in:submit,unpublish']);
        $b = $data['action'] === 'submit' ? $this->businesses->submit($this->ctx->business()) : $this->businesses->unpublish($this->ctx->business());
        return ApiResponse::ok($b->only(['status', 'status_reason', 'published_at']));
    }

    public function contacts()
    {
        return ApiResponse::ok($this->businesses->contacts($this->ctx->business()));
    }

    public function updateContacts(Request $request)
    {
        $data = $request->validate([
            'items' => 'present|array|max:30',
            'items.*.type' => 'required|in:phone,mobile,whatsapp,email,website,fax,pec',
            'items.*.value' => 'required|string|max:191',
            'items.*.label' => 'nullable|string|max:100',
            'items.*.is_primary' => 'boolean',
            'items.*.is_public' => 'boolean',
            'items.*.location_id' => 'nullable|integer',
        ]);
        foreach ($data['items'] as $i => $c) {
            $ok = match ($c['type']) {
                'email', 'pec' => filter_var($c['value'], FILTER_VALIDATE_EMAIL),
                'website' => preg_match('~^https?://~', $c['value']) && filter_var($c['value'], FILTER_VALIDATE_URL),
                default => preg_match('/^\+?[0-9 .\-\/]{6,20}$/', $c['value']),
            };
            if (! $ok) {
                throw \Illuminate\Validation\ValidationException::withMessages(["items.$i.value" => ['Valore non valido per il tipo '.$c['type']]]);
            }
        }
        $this->businesses->replaceContacts($this->ctx->business(), $data['items']);
        return ApiResponse::ok($this->businesses->contacts($this->ctx->business()));
    }

    public function openingHours()
    {
        return ApiResponse::ok($this->businesses->openingHours($this->ctx->business()));
    }

    public function updateOpeningHours(Request $request)
    {
        $data = $request->validate([
            'items' => 'present|array|max:60',
            'items.*.weekday' => 'required|integer|between:1,7',
            'items.*.slot' => 'nullable|integer|between:1,3',
            'items.*.is_closed' => 'boolean',
            'items.*.opens_at' => 'nullable|date_format:H:i',
            'items.*.closes_at' => 'nullable|date_format:H:i',
            'items.*.location_id' => 'nullable|integer',
        ]);
        $this->businesses->replaceOpeningHours($this->ctx->business(), $data['items']);
        return ApiResponse::ok($this->businesses->openingHours($this->ctx->business()));
    }

    public function specialHours()
    {
        return ApiResponse::ok($this->businesses->specialHours($this->ctx->business()));
    }

    public function updateSpecialHours(Request $request)
    {
        $data = $request->validate([
            'items' => 'present|array|max:100',
            'items.*.date' => 'required|date_format:Y-m-d',
            'items.*.is_closed' => 'boolean',
            'items.*.opens_at' => 'nullable|date_format:H:i',
            'items.*.closes_at' => 'nullable|date_format:H:i',
            'items.*.note' => 'nullable|string|max:150',
        ]);
        $this->businesses->replaceSpecialHours($this->ctx->business(), $data['items']);
        return ApiResponse::ok($this->businesses->specialHours($this->ctx->business()));
    }

    public function categories()
    {
        return ApiResponse::ok($this->businesses->profile($this->ctx->business())['categories']);
    }

    public function updateCategories(Request $request)
    {
        $data = $request->validate(['primary_id' => 'required|integer|exists:categories,id', 'secondary_ids' => 'array', 'secondary_ids.*' => 'integer|exists:categories,id']);
        $this->businesses->replaceCategories($this->ctx->business(), $data['primary_id'], $data['secondary_ids'] ?? []);
        return $this->categories();
    }

    public function attributes()
    {
        return ApiResponse::ok($this->businesses->attributes($this->ctx->business()));
    }

    /** Suggerimento AI per descrizioni e SEO (non salva nulla). */
    public function aiSuggest(Request $request, \App\Services\Business\BusinessAiService $ai)
    {
        $data = $request->validate(['target' => 'required|in:'.implode(',', array_keys(\App\Services\Business\BusinessAiService::TARGETS)), 'notes' => 'nullable|string|max:500']);
        return ApiResponse::ok($ai->suggest($this->ctx->business(), $data['target'], $data['notes'] ?? null));
    }

    public function availableAttributes()
    {
        return ApiResponse::ok($this->businesses->availableAttributes($this->ctx->business()));
    }

    public function updateAttributes(Request $request)
    {
        $data = $request->validate(['values' => 'present|array', 'values.*.attribute_id' => 'required|integer|exists:attributes,id', 'values.*.value' => 'present']);
        $this->businesses->replaceAttributes($this->ctx->business(), $data['values']);
        return $this->attributes();
    }

    public function updateTags(Request $request)
    {
        $data = $request->validate(['tags' => 'present|array|max:20', 'tags.*' => 'string|max:100']);
        $this->businesses->replaceTags($this->ctx->business(), $data['tags']);
        return ApiResponse::ok($this->ctx->business()->tags()->pluck('name'));
    }

    public function socialLinks()
    {
        return ApiResponse::ok($this->businesses->socialLinks($this->ctx->business()));
    }

    public function updateSocialLinks(Request $request)
    {
        $data = $request->validate([
            'items' => 'present|array|max:11',
            'items.*.network' => 'required|in:facebook,instagram,tiktok,linkedin,youtube,x,pinterest,tripadvisor,google_business,threads,telegram',
            'items.*.url' => 'required|url:https|max:255',
        ]);
        $this->businesses->replaceSocialLinks($this->ctx->business(), $data['items']);
        return $this->socialLinks();
    }

    // ---- sedi ----
    private function locationRules(bool $partial = false): array
    {
        $r = $partial ? 'sometimes|required|' : 'required|';
        return [
            'name' => $r.'string|max:150',
            'address_line' => $r.'string|max:191',
            'street_number' => 'nullable|string|max:20',
            'address_extra' => 'nullable|string|max:191',
            'municipality_id' => $r.'integer|exists:municipalities,id',
            'postal_code' => $r.'digits:5',
            'latitude' => 'nullable|numeric|between:35,48',
            'longitude' => 'nullable|numeric|between:6,19',
            'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:191',
            'is_primary' => 'boolean',
        ];
    }

    public function locations()
    {
        return ApiResponse::ok($this->locations->list($this->ctx->business()));
    }

    public function storeLocation(Request $request)
    {
        return ApiResponse::created($this->locations->create($this->ctx->business(), $request->validate($this->locationRules())));
    }

    public function showLocation(int $locationId)
    {
        return ApiResponse::ok(BusinessLocation::with('municipality')->findOrFail($locationId));
    }

    public function updateLocation(Request $request, int $locationId)
    {
        $loc = BusinessLocation::findOrFail($locationId);
        return ApiResponse::ok($this->locations->update($this->ctx->business(), $loc, $request->validate($this->locationRules(true))));
    }

    public function destroyLocation(int $locationId)
    {
        $this->locations->delete($this->ctx->business(), BusinessLocation::findOrFail($locationId));
        return ApiResponse::ok(null);
    }

    // ---- servizi e prodotti ----
    private function catalogRules(string $kind, bool $partial = false): array
    {
        $r = $partial ? 'sometimes|required|' : 'required|';
        $common = [
            'name' => $r.'string|max:150',
            'description' => 'nullable|string|max:3000',
            'is_active' => 'boolean',
            'media_id' => 'nullable|integer|exists:business_media,id',
            'seo_title' => 'nullable|string|max:70',
            'seo_description' => 'nullable|string|max:170',
            'seo_noindex' => 'sometimes|boolean',
        ];
        return $kind === 'products'
            ? $common + ['sku' => 'nullable|string|max:64', 'price' => 'nullable|numeric|min:0|max:9999999', 'sale_price' => 'nullable|numeric|min:0', 'availability' => 'nullable|in:in_stock,out_of_stock,on_request,preorder', 'brand' => 'nullable|string|max:100']
            : $common + ['price_from' => 'nullable|numeric|min:0|max:9999999', 'price_to' => 'nullable|numeric|min:0|max:9999999', 'price_unit' => 'nullable|string|max:30', 'duration_min' => 'nullable|integer|min:1|max:10000'];
    }

    public function catalogIndex(Request $request)
    {
        return ApiResponse::ok($this->catalog->list($this->ctx->business(), $this->kind($request)));
    }

    public function catalogStore(Request $request)
    {
        $kind = $this->kind($request);
        return ApiResponse::created($this->catalog->create($this->ctx->business(), $kind, $request->validate($this->catalogRules($kind))));
    }

    public function catalogUpdate(Request $request, int $itemId)
    {
        $kind = $this->kind($request);
        return ApiResponse::ok($this->catalog->update($this->ctx->business(), $kind, $itemId, $request->validate($this->catalogRules($kind, true))));
    }

    public function catalogDestroy(Request $request, int $itemId)
    {
        $this->catalog->delete($this->ctx->business(), $this->kind($request), $itemId);
        return ApiResponse::ok(null);
    }

    public function catalogReorder(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);
        $this->catalog->reorder($this->ctx->business(), $this->kind($request), $data['ids']);
        return ApiResponse::ok(null);
    }

    public function catalogImport(Request $request)
    {
        if ($this->kind($request) !== 'products') {
            throw new \App\Exceptions\ApiException('VALIDATION_ERROR', 'Import disponibile solo per i prodotti', 422);
        }
        $data = $request->validate([
            'items' => 'required|array|min:1|max:500',
            'items.*.name' => 'nullable|string|max:150',
            'items.*.sku' => 'nullable|string|max:64',
            'items.*.description' => 'nullable|string|max:3000',
            'items.*.price' => 'nullable|numeric|min:0|max:9999999',
            'items.*.sale_price' => 'nullable|numeric|min:0',
            'items.*.brand' => 'nullable|string|max:100',
            'items.*.availability' => 'nullable|string|max:40',
            'items.*.is_active' => 'nullable',
        ]);

        return ApiResponse::ok($this->catalog->importProducts($this->ctx->business(), $data['items']));
    }

    private function kind(Request $r): string
    {
        return str_contains($r->path(), 'business/products') ? 'products' : 'services';
    }

    // ---- media ----
    public function mediaIndex(Request $request)
    {
        return ApiResponse::ok($this->media->list($this->ctx->business(), $request->query('collection')), 200, ['usage' => $this->media->usage($this->ctx->business())]);
    }

    public function mediaUpload(Request $request)
    {
        $data = $request->validate([
            'file' => 'required|file|max:'.(int) (config('insegna.max_upload_kb', 8192)).'|mimes:'.implode(',', (array) app(\App\Services\Settings\SettingsService::class)->get('uploads.allowed_types')),
            'collection' => 'required|in:logo,cover,gallery,service,product,builder',
            'alt_text' => 'nullable|string|max:191',
        ]);
        return ApiResponse::created($this->media->upload($this->ctx->business(), $request->file('file'), $data['collection'], $data['alt_text'] ?? null, $request->user()->id));
    }

    public function mediaEmbed(Request $request)
    {
        $data = $request->validate(['url' => 'required|url:https|max:500', 'caption' => 'nullable|string|max:255']);
        return ApiResponse::created($this->media->embed($this->ctx->business(), $data['url'], $data['caption'] ?? null));
    }

    public function mediaUpdate(Request $request, int $mediaId)
    {
        $data = $request->validate(['alt_text' => 'nullable|string|max:191', 'caption' => 'nullable|string|max:255', 'location_id' => 'nullable|integer']);
        return ApiResponse::ok($this->media->update($this->ctx->business(), $mediaId, $data));
    }

    public function mediaDestroy(int $mediaId)
    {
        $this->media->delete($this->ctx->business(), $mediaId);
        return ApiResponse::ok(null);
    }

    public function mediaReorder(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);
        $this->media->reorder($this->ctx->business(), $data['ids']);
        return ApiResponse::ok(null);
    }

    // ---- recensioni ----
    public function reviews(Request $request)
    {
        return ApiResponse::paginated($this->reviews->ownerList($this->ctx->business(), $request->query('status')));
    }

    public function replyReview(Request $request, int $reviewId)
    {
        $data = $request->validate(['body' => 'required|string|min:2|max:2000']);
        return ApiResponse::ok($this->reviews->reply($this->ctx->business(), $reviewId, $data['body'], $request->user()));
    }

    public function reportReview(Request $request, int $reviewId)
    {
        $data = $request->validate(['reason' => 'required|in:spam,offensive,fake,wrong_info,copyright,closed,other', 'message' => 'nullable|string|max:2000']);
        return ApiResponse::created($this->reviews->report($this->ctx->business(), $reviewId, $data['reason'], $data['message'] ?? null, $request->user()));
    }

    // ---- statistiche ----
    public function statsSummary(Request $request)
    {
        return ApiResponse::ok($this->stats->summary($this->ctx->business(), (int) $request->query('days', 30)));
    }

    public function statsTimeseries(Request $request)
    {
        $metrics = array_filter(explode(',', (string) $request->query('metrics', 'listing_views,phone_clicks,website_views,unique_visitors')));
        return ApiResponse::ok($this->stats->timeseries($this->ctx->business(), (int) $request->query('days', 30), $metrics));
    }

    public function statsExport(Request $request)
    {
        $csv = $this->stats->exportCsv($this->ctx->business(), (int) $request->query('days', 365));
        return response($csv, 200, ['Content-Type' => 'text/csv; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="statistiche-'.$this->ctx->business()->slug.'.csv"']);
    }
}

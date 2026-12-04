<?php

namespace App\Services\Business;

use App\Models\Business;
use App\Models\BusinessReview;
use App\Models\BusinessStatistic;
use App\Services\Billing\EntitlementService;
use App\Services\Builder\PublicSiteService;
use App\Services\Engagement\BookingService;
use Illuminate\Support\Facades\Cache;

/**
 * Unica fonte di lettura dei dati pubblici di un'attivita': usata dalla scheda pubblica,
 * dal renderer dei siti (binding) e dal JSON-LD. La cache e' invalidata dal cambio di updated_at
 * (ogni servizio che modifica i dati collegati esegue touch() sull'attivita').
 */
class BusinessReadModel
{
    public function __construct(private EntitlementService $entitlements, private BookingService $bookings) {}

    public function for(Business $business): array
    {
        $key = sprintf('business:%d:read:%s', $business->id, optional($business->updated_at)->timestamp);
        $data = Cache::remember($key, now()->addHours(6), fn () => $this->build($business));
        // Fuori cache: le visite crescono a ogni hit e devono restare aggiornate.
        $data['listing_views_total'] = (int) BusinessStatistic::withoutGlobalScopes()
            ->where('business_id', $business->id)
            ->sum('listing_views');

        return $data;
    }

    public function build(Business $b): array
    {
        $b = Business::withoutGlobalScopes()->with([
            'locations.municipality.province', 'categories', 'tags', 'logo', 'cover',
            'contacts' => fn ($q) => $q->withoutGlobalScopes()->where('is_public', 1)->orderBy('sort_order'),
            'openingHours' => fn ($q) => $q->withoutGlobalScopes(),
            'specialHours' => fn ($q) => $q->withoutGlobalScopes()->where('date', '>=', now()->toDateString())->orderBy('date')->limit(20),
            // withoutGlobalScopes toglie anche SoftDeletes: escludiamo deleted_at esplicitamente
            'media' => fn ($q) => $q->withoutGlobalScopes()->whereNull('deleted_at')->where('status', 'ready')->orderBy('sort_order'),
            'services' => fn ($q) => $q->withoutGlobalScopes()->where('is_active', 1),
            'products' => fn ($q) => $q->withoutGlobalScopes()->where('is_active', 1),
            'socialLinks' => fn ($q) => $q->withoutGlobalScopes(),
            'attributeValues.attribute',
        ])->findOrFail($b->id);

        $features = $this->entitlements->features($b);
        $full = (bool) ($features['listing.full_profile'] ?? false);
        $primaryCat = $b->categories->firstWhere('pivot.is_primary', 1) ?? $b->categories->first();
        $primaryLoc = $b->locations->firstWhere('is_primary', true) ?? $b->locations->first();
        $contactOf = fn (string $type) => optional($b->contacts->where('type', $type)->sortByDesc('is_primary')->first())->value;
        $loc = fn ($l) => $l ? [
            'id' => $l->id, 'name' => $l->name, 'is_primary' => (bool) $l->is_primary,
            'address' => trim($l->address_line.' '.$l->street_number),
            'address_extra' => $l->address_extra,
            'postal_code' => $l->postal_code,
            'city' => $l->municipality?->name,
            'city_slug' => $l->municipality?->slug,
            'province' => $l->municipality?->province?->abbreviation,
            'province_slug' => $l->municipality?->province?->slug,
            'lat' => (float) $l->latitude, 'lng' => (float) $l->longitude,
            'phone' => $l->phone, 'email' => $l->email,
        ] : null;
        $gallery = $b->media->where('collection', 'gallery')->where('kind', 'image');
        $videos = $b->media->whereIn('kind', ['video_embed', 'video_file']);
        $reviews = BusinessReview::withoutGlobalScopes()->where('business_id', $b->id)->where('status', 'approved')
            ->latest('published_at')->limit(20)->get(['id', 'author_name', 'rating', 'title', 'body', 'reply_body', 'replied_at', 'published_at']);

        return [
            'id' => $b->id,
            'uuid' => $b->uuid,
            'name' => $b->name,
            'slug' => $b->slug,
            'status' => $b->status,
            'url_path' => '/attivita/'.($primaryCat->slug ?? 'attivita').'/'.$b->slug,
            'short_description' => $b->short_description,
            'description' => $full ? $b->description : null,
            'legal_name' => $b->legal_name,
            'vat_number' => $b->vat_number,
            'founded_year' => $b->founded_year,
            'is_verified' => (bool) $b->is_verified,
            'rating_avg' => (float) $b->rating_avg,
            'reviews_count' => (int) $b->reviews_count,
            'google_rating' => $b->google_rating !== null ? (float) $b->google_rating : null,
            'google_reviews_count' => $b->google_reviews_count !== null ? (int) $b->google_reviews_count : null,
            'logo' => $b->logo?->url,
            'cover' => $b->cover?->url,
            'seo' => ['title' => $b->seo_title, 'description' => $b->seo_description, 'noindex' => (bool) $b->seo_noindex, 'og_title' => $b->og_title, 'og_description' => $b->og_description, 'twitter_title' => $b->twitter_title, 'twitter_description' => $b->twitter_description],
            'primary_category' => $primaryCat ? ['id' => $primaryCat->id, 'name' => $primaryCat->name, 'slug' => $primaryCat->slug] : null,
            'categories' => $b->categories->map(fn ($c) => ['id' => $c->id, 'name' => $c->name, 'slug' => $c->slug, 'is_primary' => (bool) $c->pivot->is_primary])->values(),
            'tags' => $b->tags->pluck('name'),
            'contacts' => [
                'phone' => $contactOf('phone'), 'mobile' => $contactOf('mobile'), 'whatsapp' => $contactOf('whatsapp'),
                'email' => $contactOf('email'), 'website' => $full ? $contactOf('website') : null, 'pec' => $contactOf('pec'),
            ],
            'contact_list' => $b->contacts->map(fn ($c) => ['type' => $c->type, 'value' => $c->value, 'label' => $c->label, 'location_id' => $c->location_id])->values(),
            'primary_location' => $loc($primaryLoc),
            'locations' => $b->locations->map($loc)->values(),
            'opening_hours' => $b->openingHours->map(fn ($h) => ['location_id' => $h->location_id, 'weekday' => $h->weekday, 'slot' => $h->slot, 'opens_at' => $h->opens_at ? substr($h->opens_at, 0, 5) : null, 'closes_at' => $h->closes_at ? substr($h->closes_at, 0, 5) : null, 'is_closed' => (bool) $h->is_closed])->values(),
            'special_hours' => $b->specialHours->map(fn ($h) => ['date' => $h->date?->format('Y-m-d'), 'opens_at' => $h->opens_at ? substr($h->opens_at, 0, 5) : null, 'closes_at' => $h->closes_at ? substr($h->closes_at, 0, 5) : null, 'is_closed' => (bool) $h->is_closed, 'note' => $h->note])->values(),
            'gallery' => $gallery->values()->map(fn ($m) => ['id' => $m->id, 'url' => $m->url, 'alt' => $m->alt_text, 'caption' => $m->caption, 'width' => $m->width, 'height' => $m->height]),
            'videos' => $videos->values()->map(fn ($m) => ['id' => $m->id, 'url' => $m->url, 'provider' => $m->embed_provider, 'caption' => $m->caption]),
            'media_index' => $b->media->mapWithKeys(fn ($m) => [$m->id => ['url' => $m->url, 'alt' => $m->alt_text]]),
            'services' => $b->services->map(fn ($s) => ['id' => $s->id, 'name' => $s->name, 'description' => $s->description, 'price_from' => $s->price_from, 'price_to' => $s->price_to, 'price_unit' => $s->price_unit, 'duration_min' => $s->duration_min, 'image' => $s->media_id ? optional($b->media->firstWhere('id', $s->media_id))->url : null])->values(),
            'products' => $b->products->map(fn ($p) => ['id' => $p->id, 'name' => $p->name, 'description' => $p->description, 'price' => $p->price, 'sale_price' => $p->sale_price, 'currency' => $p->currency, 'availability' => $p->availability, 'brand' => $p->brand, 'image' => $p->media_id ? optional($b->media->firstWhere('id', $p->media_id))->url : null])->values(),
            'social_links' => $full ? $b->socialLinks->map(fn ($s) => ['network' => $s->network, 'url' => $s->url])->values() : [],
            'attributes' => $b->attributeValues->map(fn ($v) => ['code' => $v->attribute?->code, 'label' => $v->attribute?->label, 'type' => $v->attribute?->type, 'value' => $v->value_bool ?? $v->value_number ?? $v->value_text ?? $v->value_json])->values(),
            'reviews' => $reviews,
            'bookings' => $this->publicBookingsSummary($b),
            'public_tabs' => $this->publicTabsVisibility($b),
            'plan_features' => ['full_profile' => $full, 'branding_remove' => (bool) ($features['branding.remove'] ?? false)],
            'updated_at' => $b->updated_at?->toIso8601String(),
            // Sito: preferisci contatti.website; altrimenti URL pubblicato piattaforma; anteprima se solo bozza
            'website_url' => ($full ? $contactOf('website') : null) ?: app(PublicSiteService::class)->liveUrlFor($b->id),
            'website_preview_url' => app(PublicSiteService::class)->previewUrlFor($b->id),
        ];
    }

    /** Visibilità tab Prenota / Contatti sulla scheda pubblica (default: entrambe visibili). */
    private function publicTabsVisibility(Business $b): array
    {
        $tabs = is_array($b->settings['public_tabs'] ?? null) ? $b->settings['public_tabs'] : [];

        return [
            'booking' => array_key_exists('booking', $tabs) ? $this->flagOn($tabs['booking'], true) : true,
            'contacts' => array_key_exists('contacts', $tabs) ? $this->flagOn($tabs['contacts'], true) : true,
        ];
    }

    /** Interpreta flag di visibilità (gestisce false/0/"0"/"false"). */
    private function flagOn(mixed $value, bool $default = true): bool
    {
        if ($value === null) {
            return $default;
        }
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value) || is_float($value)) {
            return (int) $value !== 0;
        }
        if (is_string($value)) {
            $filtered = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

            return $filtered === null ? $default : $filtered;
        }

        return (bool) $value;
    }

    private function publicBookingsSummary(Business $b): array
    {
        $cfg = $this->bookings->availabilityConfig($b);
        return [
            'enabled' => (bool) $cfg['enabled'],
            'intro' => (string) ($cfg['intro'] ?? ''),
            'require_party_size' => $this->bookings->requiresPartySize($b, $cfg),
            'confirm_message' => (string) ($cfg['confirm_message'] ?? ''),
            'max_party_size' => (int) ($cfg['max_party_size'] ?? 20),
            'slot_minutes' => (int) ($cfg['slot_minutes'] ?? 60),
        ];
    }

    /** JSON-LD schema.org LocalBusiness generato dallo stesso read model. */
    public function jsonLd(array $d, string $baseUrl): array
    {
        $l = $d['primary_location'];
        $days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        $ld = [
            '@context' => 'https://schema.org',
            '@type' => 'LocalBusiness',
            'name' => $d['name'],
            'url' => rtrim($baseUrl, '/').$d['url_path'],
            'description' => $d['short_description'],
            'telephone' => $d['contacts']['phone'] ?? $d['contacts']['mobile'],
            'email' => $d['contacts']['email'],
            'image' => array_values(array_filter([$d['cover'], $d['logo']])),
        ];
        if ($l) {
            $ld['address'] = ['@type' => 'PostalAddress', 'streetAddress' => $l['address'], 'postalCode' => $l['postal_code'], 'addressLocality' => $l['city'], 'addressRegion' => $l['province'], 'addressCountry' => 'IT'];
            $ld['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => $l['lat'], 'longitude' => $l['lng']];
        }
        $spec = [];
        foreach ($d['opening_hours'] as $h) {
            if (! $h['is_closed'] && $h['opens_at']) {
                $spec[] = ['@type' => 'OpeningHoursSpecification', 'dayOfWeek' => $days[$h['weekday'] - 1] ?? null, 'opens' => $h['opens_at'], 'closes' => $h['closes_at']];
            }
        }
        if ($spec) { $ld['openingHoursSpecification'] = $spec; }
        if ($d['reviews_count'] > 0) {
            $ld['aggregateRating'] = ['@type' => 'AggregateRating', 'ratingValue' => $d['rating_avg'], 'reviewCount' => $d['reviews_count']];
        }
        return array_filter($ld, fn ($v) => $v !== null && $v !== []);
    }
}

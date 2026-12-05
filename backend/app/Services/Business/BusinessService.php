<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessContact;
use App\Models\BusinessOpeningHour;
use App\Models\BusinessRevision;
use App\Models\BusinessSocialLink;
use App\Models\BusinessSpecialHour;
use App\Models\BusinessUser;
use App\Models\Category;
use App\Models\Role;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\FeatureGate;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BusinessService
{
    public function __construct(
        private SlugService $slugs,
        private LocationService $locations,
        private FeatureGate $gate,
        private AuditLogger $audit,
    ) {}

    /** Registrazione di una nuova attivita' con il titolare, la sede principale e la categoria principale. */
    public function register(User $owner, array $data, bool $skipLimit = false): Business
    {
        if (! $skipLimit) {
            $this->assertCanCreateBusiness($owner);
        }
        // un cliente che registra la propria attivita' passa al livello "user"
        app(\App\Services\Access\AccountLevelService::class)->promoteToUser($owner);
        return DB::transaction(function () use ($owner, $data) {
            $loc = $data['location'];
            $city = \App\Models\Municipality::findOrFail($loc['municipality_id']);
            $online = (bool) ($data['online_sales'] ?? false);
            $catalogKind = in_array(($data['catalog_kind'] ?? null), ['products', 'services'], true)
                ? $data['catalog_kind']
                : 'services';
            $settings = [];
            if ($online) {
                $settings['ecommerce'] = ['enabled' => true, 'cart_enabled' => true];
                $settings['catalog_kind'] = $catalogKind;
            }
            $business = Business::create([
                'uuid' => (string) Str::uuid(),
                'name' => $data['name'],
                'slug' => $this->slugs->unique($data['name'].' '.$city->name, Business::class),
                'short_description' => $data['short_description'] ?? null,
                'description' => $data['description'] ?? null,
                'vat_number' => $data['vat_number'] ?? null,
                'status' => 'draft',
                'created_by' => $owner->id,
                'settings' => $settings,
            ]);
            BusinessUser::create([
                'business_id' => $business->id,
                'user_id' => $owner->id,
                'role_id' => Role::where('name', 'business_owner')->value('id'),
                'accepted_at' => now(),
            ]);
            $business->categories()->attach($data['category_id'], ['is_primary' => 1, 'created_at' => now()]);
            foreach (array_diff($data['secondary_category_ids'] ?? [], [$data['category_id']]) as $cid) {
                $business->categories()->attach($cid, ['is_primary' => 0, 'created_at' => now()]);
            }
            $this->locations->create($business, array_merge($loc, ['name' => $loc['name'] ?? 'Sede principale', 'is_primary' => true]), skipLimit: true);
            foreach (['phone', 'email', 'website', 'whatsapp'] as $type) {
                if (! empty($data['contacts'][$type])) {
                    BusinessContact::create(['business_id' => $business->id, 'type' => $type, 'value' => $data['contacts'][$type], 'is_primary' => 1]);
                }
            }
            $this->refreshCategoryCounts();
            $this->audit->log('business.created', $business, [], ['name' => $business->name], $business->id);
            return $business->fresh();
        });
    }

    /**
     * Crea una scheda tecnica minima per il checkout iniziale.
     * La scheda resta in bozza e senza abbonamento attivo: viene resa modificabile
     * solo dopo la conferma del pagamento.
     */
    public function createOnboardingShell(User $owner): Business
    {
        $existing = $owner->businesses()->orderBy('businesses.id')->first();
        if ($existing) {
            return $existing;
        }

        $category = Category::where('is_active', 1)->whereNotNull('parent_id')->orderBy('id')->first()
            ?: Category::where('is_active', 1)->orderBy('id')->firstOrFail();
        $municipalityId = DB::table('municipalities')->orderBy('id')->value('id');
        if (! $municipalityId) {
            throw new ApiException('CONFIGURATION_ERROR', 'Località non configurate', 500);
        }
        $postalCode = DB::table('postal_codes')->where('municipality_id', $municipalityId)->orderBy('code')->value('code') ?: '00000';
        $name = trim(($owner->first_name ?: '').' '.($owner->last_name ?: ''));

        return $this->register($owner, [
            'name' => $name !== '' ? 'Attività di '.$name : 'La mia attività',
            'category_id' => $category->id,
            'short_description' => null,
            'location' => [
                'address_line' => 'Da completare',
                'street_number' => null,
                'postal_code' => $postalCode,
                'municipality_id' => $municipalityId,
            ],
        ]);
    }


    /**
     * Prima attivita' sempre consentita. Le successive solo se il piano di un'attivita'
     * gia' posseduta ha account.businesses.max maggiore del numero attuale (-1 = illimitato).
     * Nei piani predefiniti (FREE, BUSINESS, PREMIUM, PRO) il limite e' 1.
     */
    public function assertCanCreateBusiness(User $owner): void
    {
        $owned = $owner->businesses()->pluck('businesses.id');
        $count = $owned->count();
        if ($count === 0) {
            return;
        }
        $max = 1;
        foreach (\App\Models\Business::whereIn('id', $owned)->get() as $b) {
            $limit = $this->gate->limit($b, 'account.businesses.max');
            if ($limit === -1) {
                return;
            }
            $max = max($max, $limit);
        }
        if ($count >= $max) {
            throw new ApiException('BUSINESS_LIMIT_REACHED', 'Il tuo piano non consente di registrare un\'altra attivita\'', 403, ['feature' => 'account.businesses.max', 'limit' => $max, 'current' => $count]);
        }
    }

    public function profile(Business $b): array
    {
        $b->load(['categories', 'tags', 'logo', 'cover', 'media', 'products']);
        return array_merge($b->only(['id', 'uuid', 'name', 'slug', 'short_description', 'description', 'founded_year', 'status', 'status_reason', 'is_verified', 'published_at', 'logo_media_id', 'cover_media_id', 'rating_avg', 'reviews_count', 'google_rating', 'google_reviews_count', 'google_rating_synced_at', 'seo_title', 'seo_description', 'seo_noindex', 'og_title', 'og_description', 'twitter_title', 'twitter_description', 'legal_name', 'vat_number', 'tax_code', 'rea_number', 'sdi_code', 'pec_email']), [
            'logo_url' => $b->logo?->url,
            'cover_url' => $b->cover?->url,
            'categories' => $b->categories->map(fn ($c) => [
                'id' => (int) $c->id,
                'name' => $c->name,
                'slug' => $c->slug,
                'parent_id' => $c->parent_id !== null ? (int) $c->parent_id : null,
                'depth' => (int) ($c->depth ?? 0),
                'is_primary' => (bool) $c->pivot->is_primary,
            ]),
            'tags' => $b->tags->pluck('name'),
            'keywords' => $b->settings['seo_keywords'] ?? [],
            'settings' => $b->settings ?? [],
            'media' => $b->media->map(fn ($m) => $m->toArray())->values(),
            'products' => $b->products->values(),
        ]);
    }

    public function updateProfile(Business $b, array $data, ?User $by = null, bool $bypassPlanGates = false): Business
    {
        if (! $bypassPlanGates && array_key_exists('description', $data) && ! empty($data['description'])) {
            $this->gate->ensureEnabled($b, 'listing.full_profile');
        }
        foreach (['logo_media_id', 'cover_media_id'] as $k) {
            if (! empty($data[$k]) && ! $b->media()->withoutGlobalScopes()->where('business_id', $b->id)->whereKey($data[$k])->where('kind', 'image')->exists()) {
                throw new ApiException('VALIDATION_ERROR', 'Immagine non valida', 422, ['fields' => [$k => ['Immagine non trovata']]]);
            }
        }
        return $this->tracked($b, 'profile', $data, $by);
    }

    public function updateFiscal(Business $b, array $data, ?User $by = null): Business
    {
        return $this->tracked($b, 'fiscal', $data, $by);
    }

    /**
     * Impostazioni scheda gestibili dal titolare: Google Place ID, vendita online, tipo catalogo.
     */
    public function updateSettings(Business $b, array $data, ?User $by = null): Business
    {
        $settings = $b->settings ?? [];
        $placeIdChanged = false;

        if (array_key_exists('google_place_id', $data)) {
            $newPlace = is_string($data['google_place_id']) ? trim($data['google_place_id']) : null;
            $newPlace = $newPlace !== '' ? $newPlace : null;
            $placeIdChanged = ($settings['google_place_id'] ?? null) !== $newPlace;
            $settings['google_place_id'] = $newPlace;
        }

        if (array_key_exists('ecommerce', $data) && is_array($data['ecommerce'])) {
            $prev = is_array($settings['ecommerce'] ?? null) ? $settings['ecommerce'] : [];
            $enabled = array_key_exists('enabled', $data['ecommerce'])
                ? (bool) $data['ecommerce']['enabled']
                : (bool) ($prev['enabled'] ?? false);
            $settings['ecommerce'] = [
                'enabled' => $enabled,
                'cart_enabled' => $enabled && (bool) ($data['ecommerce']['cart_enabled'] ?? $prev['cart_enabled'] ?? true),
            ];
        }

        if (array_key_exists('catalog_kind', $data)) {
            $kind = $data['catalog_kind'];
            $settings['catalog_kind'] = in_array($kind, ['products', 'services'], true) ? $kind : ($settings['catalog_kind'] ?? 'services');
        }

        if (array_key_exists('public_tabs', $data) && is_array($data['public_tabs'])) {
            $prev = is_array($settings['public_tabs'] ?? null) ? $settings['public_tabs'] : [];
            $settings['public_tabs'] = [
                'booking' => array_key_exists('booking', $data['public_tabs'])
                    ? $this->asBool($data['public_tabs']['booking'], true)
                    : $this->asBool($prev['booking'] ?? true, true),
                'contacts' => array_key_exists('contacts', $data['public_tabs'])
                    ? $this->asBool($data['public_tabs']['contacts'], true)
                    : $this->asBool($prev['contacts'] ?? true, true),
            ];
        }

        // Assegnazione + touch: la cache pubblica usa updated_at nel key; senza bump resta la scheda vecchia.
        $b->settings = $settings;
        $b->updated_at = now();
        $b->save();

        if ($placeIdChanged) {
            if (empty($settings['google_place_id'])) {
                $b->forceFill([
                    'google_rating' => null,
                    'google_reviews_count' => null,
                    'google_rating_synced_at' => null,
                ])->save();
            } else {
                try {
                    app(\App\Services\Integrations\GooglePlacesService::class)->syncBusiness($b->fresh());
                } catch (\Throwable) {
                    // sync best-effort
                }
            }
        }

        if ($by) {
            BusinessRevision::create([
                'business_id' => $b->id,
                'user_id' => $by->id,
                'section' => 'settings',
                'changes' => ['new' => [
                    'google_place_id' => $settings['google_place_id'] ?? null,
                    'ecommerce' => $settings['ecommerce'] ?? null,
                    'catalog_kind' => $settings['catalog_kind'] ?? null,
                    'public_tabs' => $settings['public_tabs'] ?? null,
                ]],
            ]);
        }

        return $b->fresh();
    }

    public function updateSeo(Business $b, array $data, ?User $by = null, bool $bypassPlanGates = false): Business
    {
        // Base SEO sempre consentita; Open Graph / Twitter richiedono seo.advanced (o bypass admin).
        $advancedKeys = ['og_title', 'og_description', 'twitter_title', 'twitter_description'];
        $wantsAdvanced = collect($advancedKeys)->contains(fn ($k) => array_key_exists($k, $data) && $data[$k] !== null && $data[$k] !== '');
        if (! $bypassPlanGates && $wantsAdvanced) {
            $this->gate->ensureEnabled($b, 'seo.advanced');
        }

        return $this->tracked($b, 'seo', $data, $by);
    }

    /** Boolean robusto per JSON/form (evita (bool)"false" === true). */
    private function asBool(mixed $value, bool $default = false): bool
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

    private function tracked(Business $b, string $section, array $data, ?User $by): Business
    {
        $old = array_intersect_key($b->getAttributes(), $data);
        $b->fill($data);
        $dirty = $b->getDirty();
        if ($dirty) {
            $b->save();
            BusinessRevision::create(['business_id' => $b->id, 'user_id' => $by?->id, 'section' => $section, 'changes' => ['old' => $old, 'new' => $dirty]]);
            if ($b->status === 'published' && isset($dirty['name'])) {
                $this->renameSlug($b);
            }
        }
        return $b->fresh();
    }

    /** Il nome e' cambiato: nuovo slug + redirect 301 automatico dal vecchio URL. */
    private function renameSlug(Business $b): void
    {
        $oldPath = app(BusinessReadModel::class)->build($b)['url_path'];
        $city = $b->primaryLocation()->withoutGlobalScopes()->first()?->municipality?->name;
        $b->slug = $this->slugs->unique($b->name.' '.$city, Business::class, 'slug', $b->id);
        $b->save();
        $newPath = app(BusinessReadModel::class)->build($b)['url_path'];
        if ($oldPath !== $newPath) {
            \App\Models\Redirect::create(['scope' => 'portal', 'from_path' => $oldPath, 'to_path' => $newPath, 'status_code' => 301, 'is_automatic' => 1]);
        }
    }

    /** Imposta manualmente lo slug (admin / SEO). Crea redirect 301 se l'URL cambia. */
    public function updateSlug(Business $b, string $requested, ?User $by = null): Business
    {
        $slug = Str::slug(trim($requested), '-', 'it');
        if ($slug === '') {
            throw new ApiException('VALIDATION_ERROR', 'Slug non valido', 422, ['fields' => ['slug' => ['Usa solo lettere minuscole, numeri e trattini']]]);
        }
        $taken = Business::withTrashed()->where('slug', $slug)->where('id', '!=', $b->id)->exists();
        if ($taken) {
            throw new ApiException('VALIDATION_ERROR', 'Slug gia\' in uso', 422, ['fields' => ['slug' => ['Slug gia\' usato da un\'altra attivita\'']]]);
        }
        if ($slug === $b->slug) {
            return $b;
        }
        $oldPath = app(BusinessReadModel::class)->build($b)['url_path'];
        $old = ['slug' => $b->slug];
        $b->slug = $slug;
        $b->save();
        $newPath = app(BusinessReadModel::class)->build($b)['url_path'];
        if ($oldPath !== $newPath) {
            \App\Models\Redirect::create([
                'scope' => 'portal',
                'from_path' => $oldPath,
                'to_path' => $newPath,
                'status_code' => 301,
                'is_automatic' => 1,
            ]);
        }
        BusinessRevision::create([
            'business_id' => $b->id,
            'user_id' => $by?->id,
            'section' => 'slug',
            'changes' => ['old' => $old, 'new' => ['slug' => $slug]],
        ]);

        return $b->fresh();
    }

    public function contacts(Business $b)
    {
        return BusinessContact::where('business_id', $b->id)->orderBy('sort_order')->get();
    }

    public function replaceContacts(Business $b, array $items): void
    {
        DB::transaction(function () use ($b, $items) {
            BusinessContact::where('business_id', $b->id)->delete();
            foreach (array_values($items) as $i => $c) {
                BusinessContact::create(['business_id' => $b->id, 'location_id' => $c['location_id'] ?? null, 'type' => $c['type'], 'value' => $c['value'], 'label' => $c['label'] ?? null, 'is_primary' => (bool) ($c['is_primary'] ?? false), 'is_public' => (bool) ($c['is_public'] ?? true), 'sort_order' => $i]);
            }
            $b->touch();
        });
    }

    public function openingHours(Business $b)
    {
        return BusinessOpeningHour::where('business_id', $b->id)->orderBy('location_id')->orderBy('weekday')->orderBy('slot')->get();
    }

    public function replaceOpeningHours(Business $b, array $items): void
    {
        DB::transaction(function () use ($b, $items) {
            BusinessOpeningHour::where('business_id', $b->id)->delete();
            foreach ($items as $h) {
                if (empty($h['is_closed']) && (empty($h['opens_at']) || empty($h['closes_at']))) {
                    continue;
                }
                BusinessOpeningHour::create(['business_id' => $b->id, 'location_id' => $h['location_id'] ?? null, 'weekday' => $h['weekday'], 'slot' => $h['slot'] ?? 1, 'opens_at' => $h['is_closed'] ?? false ? null : $h['opens_at'], 'closes_at' => $h['is_closed'] ?? false ? null : $h['closes_at'], 'is_closed' => (bool) ($h['is_closed'] ?? false)]);
            }
            $b->touch();
        });
    }

    public function specialHours(Business $b)
    {
        return BusinessSpecialHour::where('business_id', $b->id)->orderBy('date')->get();
    }

    public function replaceSpecialHours(Business $b, array $items): void
    {
        DB::transaction(function () use ($b, $items) {
            BusinessSpecialHour::where('business_id', $b->id)->delete();
            foreach ($items as $h) {
                BusinessSpecialHour::create(['business_id' => $b->id, 'location_id' => $h['location_id'] ?? null, 'date' => $h['date'], 'opens_at' => $h['opens_at'] ?? null, 'closes_at' => $h['closes_at'] ?? null, 'is_closed' => (bool) ($h['is_closed'] ?? true), 'note' => $h['note'] ?? null]);
            }
            $b->touch();
        });
    }

    public function replaceCategories(Business $b, int $primaryId, array $secondary): void
    {
        $max = app(\App\Services\Settings\SettingsService::class)->int('listing.max_categories');
        $secondary = array_values(array_diff(array_unique($secondary), [$primaryId]));
        if (count($secondary) + 1 > $max) {
            throw new ApiException('VALIDATION_ERROR', "Puoi scegliere al massimo $max categorie", 422);
        }
        DB::transaction(function () use ($b, $primaryId, $secondary) {
            $sync = [$primaryId => ['is_primary' => 1, 'created_at' => now()]];
            foreach ($secondary as $id) { $sync[$id] = ['is_primary' => 0, 'created_at' => now()]; }
            $b->categories()->sync($sync);
            $b->touch();
            $this->refreshCategoryCounts();
        });
    }

    public function replaceTags(Business $b, array $names): void
    {
        $ids = collect($names)->map(fn ($n) => trim($n))->filter()->unique()->take(20)->map(function ($n) {
            return \App\Models\Tag::firstOrCreate(['slug' => Str::slug($n)], ['name' => Str::limit($n, 100, ''), 'is_approved' => 0])->id;
        });
        $b->tags()->sync($ids->all());
        $b->touch();
    }

    public function socialLinks(Business $b)
    {
        return BusinessSocialLink::where('business_id', $b->id)->orderBy('sort_order')->get();
    }

    public function replaceSocialLinks(Business $b, array $items): void
    {
        if ($items) {
            $this->gate->ensureEnabled($b, 'listing.full_profile');
        }
        DB::transaction(function () use ($b, $items) {
            BusinessSocialLink::where('business_id', $b->id)->delete();
            foreach (array_values($items) as $i => $s) {
                BusinessSocialLink::create(['business_id' => $b->id, 'network' => $s['network'], 'url' => $s['url'], 'sort_order' => $i]);
            }
            $b->touch();
        });
    }

    /** Attributi selezionabili: globali (senza categoria) o legati alle categorie dell'attivita' e ai loro genitori. */
    public function availableAttributes(Business $b)
    {
        $catIds = $b->categories()->pluck('categories.id')->all();
        $parents = \App\Models\Category::whereIn('id', $catIds)->whereNotNull('parent_id')->pluck('parent_id')->all();
        $ids = array_unique(array_merge($catIds, $parents));
        return \App\Models\Attribute::query()
            ->where(function ($q) use ($ids) {
                $q->whereIn('id', fn ($s) => $s->select('attribute_id')->from('category_attributes')->whereIn('category_id', $ids ?: [0]))
                  ->orWhereNotIn('id', fn ($s) => $s->select('attribute_id')->from('category_attributes'));
            })
            ->orderBy('label')->get(['id', 'code', 'label', 'type', 'options', 'unit']);
    }

    public function attributes(Business $b)
    {
        return \App\Models\BusinessAttributeValue::with('attribute')->where('business_id', $b->id)->get();
    }

    public function replaceAttributes(Business $b, array $values): void
    {
        DB::transaction(function () use ($b, $values) {
            \App\Models\BusinessAttributeValue::where('business_id', $b->id)->delete();
            foreach ($values as $v) {
                $attr = \App\Models\Attribute::findOrFail($v['attribute_id']);
                $row = ['business_id' => $b->id, 'attribute_id' => $attr->id];
                match ($attr->type) {
                    'boolean' => $row['value_bool'] = (bool) $v['value'],
                    'number' => $row['value_number'] = (float) $v['value'],
                    'multiselect' => $row['value_json'] = (array) $v['value'],
                    default => $row['value_text'] = (string) $v['value'],
                };
                \App\Models\BusinessAttributeValue::create($row);
            }
            $b->touch();
        });
    }

    /** Invio in moderazione: richiede dati minimi completi. */
    public function submit(Business $b): Business
    {
        $missing = [];
        if (! $b->short_description) { $missing[] = 'short_description'; }
        if (! $b->locations()->withoutGlobalScopes()->where('business_id', $b->id)->exists()) { $missing[] = 'location'; }
        if (! BusinessContact::withoutGlobalScopes()->where('business_id', $b->id)->exists()) { $missing[] = 'contacts'; }
        if ($missing) {
            throw new ApiException('PROFILE_INCOMPLETE', 'Completa la scheda prima di inviarla', 422, ['missing' => $missing]);
        }
        if (! in_array($b->status, ['draft', 'rejected'], true)) {
            throw ApiException::conflict('INVALID_STATUS', 'La scheda non e\' in bozza');
        }
        $autoPublish = app(\App\Services\Settings\SettingsService::class)->bool('moderation.auto_publish');
        $b->update($autoPublish ? ['status' => 'published', 'published_at' => now(), 'status_reason' => null] : ['status' => 'pending_review', 'status_reason' => null]);
        $this->audit->log('business.submitted', $b);
        if (! $autoPublish) {
            app(\App\Services\Settings\StaffNotifier::class)->notify('business_pending', 'Nuova scheda da moderare', $b->name, '/admin/attivita?status=pending_review');
        }
        return $b;
    }

    public function unpublish(Business $b): Business
    {
        $b->update(['status' => 'draft']);
        $this->audit->log('business.unpublished', $b);
        $this->refreshCategoryCounts();
        return $b;
    }

    public function refreshCategoryCounts(): void
    {
        DB::statement("UPDATE categories c SET businesses_count = (SELECT COUNT(*) FROM business_categories bc JOIN businesses b ON b.id = bc.business_id AND b.status = 'published' AND b.deleted_at IS NULL WHERE bc.category_id = c.id)");
    }

    public function recalcRating(int $businessId): void
    {
        $row = DB::table('business_reviews')->where('business_id', $businessId)->where('status', 'approved')->whereNull('deleted_at')
            ->selectRaw('COUNT(*) c, COALESCE(AVG(rating),0) a')->first();
        Business::whereKey($businessId)->update(['reviews_count' => $row->c, 'rating_avg' => round($row->a, 2), 'updated_at' => now()]);
    }
}

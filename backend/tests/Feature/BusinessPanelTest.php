<?php

namespace Tests\Feature;

use App\Models\BusinessFeatureOverride;
use App\Models\Category;
use App\Models\Feature;
use App\Models\Municipality;
use App\Services\Billing\EntitlementService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BusinessPanelTest extends TestCase
{
    public function test_contacts_hours_and_validation(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->putJson('/api/v1/business/contacts', ['items' => [['type' => 'email', 'value' => 'non-email']]])->assertStatus(422);
        $this->putJson('/api/v1/business/contacts', ['items' => [['type' => 'phone', 'value' => '+39 095 111111', 'is_primary' => true], ['type' => 'email', 'value' => 'qa@insegna.test']]])->assertOk()->assertJsonCount(2, 'data');
        $this->putJson('/api/v1/business/opening-hours', ['items' => [
            ['weekday' => 1, 'slot' => 1, 'opens_at' => '09:00', 'closes_at' => '13:00'],
            ['weekday' => 7, 'is_closed' => true],
        ]])->assertOk()->assertJsonCount(2, 'data');
        $this->putJson('/api/v1/business/opening-hours', ['items' => [['weekday' => 9]]])->assertStatus(422);
        $this->putJson('/api/v1/business/special-hours', ['items' => [['date' => now()->addDays(3)->format('Y-m-d'), 'is_closed' => true, 'note' => 'Ferie']]])->assertOk();
    }

    public function test_location_limit_by_plan(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $payload = ['name' => 'Seconda sede', 'address_line' => 'Via Roma', 'municipality_id' => \App\Models\Municipality::where('slug', 'acireale')->value('id'), 'postal_code' => '95024'];
        $this->asMember($o, $b)->postJson('/api/v1/business/locations', $payload)->assertStatus(402)->assertJsonPath('error.details.feature', 'listing.locations.max');
        $this->setPlan($b, 'BUSINESS');
        $loc = $this->asMember($o, $b)->postJson('/api/v1/business/locations', $payload + ['is_primary' => true])->assertCreated()->json('data');
        $this->assertSame(1, \App\Models\BusinessLocation::withoutGlobalScopes()->where('business_id', $b->id)->where('is_primary', 1)->count());
        $this->deleteJson('/api/v1/business/locations/'.$loc['id'])->assertStatus(409);
    }

    public function test_catalog_limit_reorder_and_crud(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $ids = [];
        foreach (range(1, 5) as $i) {
            $ids[] = $this->asMember($o, $b)->postJson('/api/v1/business/services', ['name' => "Servizio $i", 'price_from' => 10])->assertCreated()->json('data.id');
        }
        $this->postJson('/api/v1/business/products', ['name' => 'Prodotto 6'])->assertStatus(402);
        $this->putJson('/api/v1/business/services/reorder', ['ids' => array_reverse($ids)])->assertOk();
        $this->assertSame('Servizio 5', $this->getJson('/api/v1/business/services')->json('data.0.name'));
        $this->putJson('/api/v1/business/services/'.$ids[0], ['price_from' => 20, 'price_to' => 10])->assertStatus(422);
        $this->putJson('/api/v1/business/services/'.$ids[0], ['name' => 'Rinominato', 'price_to' => 30])->assertOk()->assertJsonPath('data.slug', 'rinominato');
        $this->deleteJson('/api/v1/business/services/'.$ids[0])->assertOk();
        $this->postJson('/api/v1/business/products', ['name' => 'Prodotto', 'price' => 10, 'sale_price' => 8])->assertCreated();
    }

    public function test_media_upload_limits_and_video_embed(): void
    {
        Storage::fake('public');
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        foreach (range(1, 5) as $i) {
            $this->asMember($o, $b)->post('/api/v1/business/media', ['file' => UploadedFile::fake()->image("f$i.jpg", 800, 600), 'collection' => 'gallery'], ['Accept' => 'application/json'])->assertCreated();
        }
        $this->post('/api/v1/business/media', ['file' => UploadedFile::fake()->image('f6.jpg'), 'collection' => 'gallery'], ['Accept' => 'application/json'])->assertStatus(402);
        // logo e copertina non consumano il limite galleria e aggiornano la scheda
        $logo = $this->post('/api/v1/business/media', ['file' => UploadedFile::fake()->image('logo.png', 300, 300), 'collection' => 'logo'], ['Accept' => 'application/json'])->assertCreated()->json('data');
        $this->assertSame($logo['id'], $b->fresh()->logo_media_id);
        $this->post('/api/v1/business/media', ['file' => UploadedFile::fake()->create('doc.pdf', 10, 'application/pdf'), 'collection' => 'gallery'], ['Accept' => 'application/json'])->assertStatus(422);
        $this->postJson('/api/v1/business/media/embed', ['url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'])->assertStatus(402);
        $this->setPlan($b, 'BUSINESS');
        $this->asMember($o, $b)->postJson('/api/v1/business/media/embed', ['url' => 'https://youtu.be/dQw4w9WgXcQ'])->assertCreated()->assertJsonPath('data.embed_id', 'dQw4w9WgXcQ');
        $this->deleteJson('/api/v1/business/media/'.$logo['id'])->assertOk();
        $this->assertNull($b->fresh()->logo_media_id);
    }

    public function test_full_profile_features_are_plan_gated(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->putJson('/api/v1/business/profile', ['description' => 'Descrizione lunga'])->assertStatus(402)->assertJsonPath('error.code', 'FEATURE_NOT_INCLUDED');
        $this->putJson('/api/v1/business/social-links', ['items' => [['network' => 'instagram', 'url' => 'https://instagram.com/x']]])->assertStatus(402);
        $this->putJson('/api/v1/business/seo', ['seo_title' => 'Titolo'])->assertStatus(402);
        $this->setPlan($b, 'BUSINESS');
        $this->asMember($o, $b)->putJson('/api/v1/business/profile', ['description' => 'Descrizione lunga'])->assertOk();
        $this->putJson('/api/v1/business/social-links', ['items' => [['network' => 'instagram', 'url' => 'https://instagram.com/x']]])->assertOk();
        $this->assertDatabaseHas('business_revisions', ['business_id' => $b->id, 'section' => 'profile']);
    }

    public function test_review_reply_requires_plan_and_stats_levels(): void
    {
        $o = $this->makeUser();
        $b = $this->publish($this->makeBusiness($o));
        $r = \App\Models\BusinessReview::create(['business_id' => $b->id, 'author_name' => 'TEST QA', 'rating' => 5, 'body' => 'Recensione TEST QA', 'status' => 'approved', 'published_at' => now()]);
        $this->asMember($o, $b)->postJson("/api/v1/business/reviews/{$r->id}/reply", ['body' => 'Grazie'])->assertStatus(402);
        $this->getJson('/api/v1/business/statistics/summary')->assertStatus(402);
        $this->setPlan($b, 'BUSINESS');
        $this->asMember($o, $b)->postJson("/api/v1/business/reviews/{$r->id}/reply", ['body' => 'Grazie'])->assertOk();
        $this->getJson('/api/v1/business/statistics/summary?days=365')->assertOk()->assertJsonPath('data.days', 30)->assertJsonPath('data.level', 'basic');
        $this->getJson('/api/v1/business/statistics/export')->assertStatus(402);
        $this->setPlan($b, 'PREMIUM');
        $ts = $this->asMember($o, $b)->getJson('/api/v1/business/statistics/timeseries?days=90')->assertOk()->json('data');
        $this->assertCount(90, $ts['labels']);
        $this->get('/api/v1/business/statistics/export')->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }

    public function test_business_name_change_creates_redirect(): void
    {
        $o = $this->makeUser();
        $b = $this->publish($this->makeBusiness($o, 'FREE', ['name' => 'TEST QA Nome Vecchio']));
        $this->asMember($o, $b)->putJson('/api/v1/business/profile', ['name' => 'TEST QA Nome Nuovo'])->assertOk()->assertJsonPath('data.slug', 'test-qa-nome-nuovo-catania');
        $this->assertDatabaseHas('redirects', ['from_path' => '/attivita/ristoranti/test-qa-nome-vecchio-catania', 'to_path' => '/attivita/ristoranti/test-qa-nome-nuovo-catania']);
    }

    public function test_available_attributes_follow_categories(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o, 'BUSINESS');
        $data = $this->asMember($o, $b)->getJson('/api/v1/business/attributes/available')->assertOk()->json('data');
        $this->assertNotEmpty($data);
        $this->assertArrayHasKey('code', $data[0]);
        $this->assertArrayHasKey('type', $data[0]);
    }

    public function test_user_cannot_create_second_business_unless_plan_allows(): void
    {
        $user = $this->makeUser([], 'user');
        $payload = function (string $name): array {
            return [
                'name' => $name,
                'short_description' => 'TEST QA',
                'category_id' => Category::where('slug', 'ristoranti')->value('id'),
                'location' => [
                    'address_line' => 'Via Etnea', 'street_number' => '1',
                    'municipality_id' => Municipality::where('slug', 'catania')->value('id'),
                    'postal_code' => '95124',
                ],
            ];
        };
        $this->asUser($user)->postJson('/api/v1/businesses', $payload('TEST QA Prima'))->assertCreated();
        $this->asUser($user)->postJson('/api/v1/businesses', $payload('TEST QA Seconda'))
            ->assertStatus(403)->assertJsonPath('error.code', 'BUSINESS_LIMIT_REACHED');
        $b = $user->businesses()->first();
        BusinessFeatureOverride::create([
            'business_id' => $b->id,
            'feature_id' => Feature::where('code', 'account.businesses.max')->value('id'),
            'value_int' => 2,
            'reason' => 'TEST QA',
        ]);
        app(EntitlementService::class)->forget($b->id);
        $this->asUser($user)->postJson('/api/v1/businesses', $payload('TEST QA Seconda ok'))->assertCreated();
        $this->asUser($user)->postJson('/api/v1/businesses', $payload('TEST QA Terza'))
            ->assertStatus(403)->assertJsonPath('error.code', 'BUSINESS_LIMIT_REACHED');
    }
}

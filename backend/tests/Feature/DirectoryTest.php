<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\BusinessStatistic;
use App\Models\Category;
use App\Models\Municipality;
use Tests\TestCase;

class DirectoryTest extends TestCase
{
    public function test_business_registration_creates_owner_location_and_draft(): void
    {
        $u = $this->makeUser();
        $res = $this->asUser($u)->postJson('/api/v1/businesses', [
            'name' => 'TEST QA Pizzeria Etna',
            'short_description' => 'Pizza napoletana',
            'category_id' => Category::where('slug', 'pizzerie')->value('id'),
            'location' => ['address_line' => 'Via Etnea', 'street_number' => '200', 'municipality_id' => Municipality::where('slug', 'catania')->value('id'), 'postal_code' => '95128'],
            'contacts' => ['phone' => '+39 095 1234567'],
        ])->assertCreated()->assertJsonPath('data.status', 'draft');
        $b = Business::find($res->json('data.id'));
        $this->assertSame('test-qa-pizzeria-etna-catania', $b->slug);
        $this->assertSame(1, $b->locations()->count());
        $this->assertTrue($b->members()->where('user_id', $u->id)->exists());
        // senza coordinate: centroide del comune, POINT valorizzato
        $this->assertEqualsWithDelta(37.5, $b->locations()->first()->latitude, 0.2);
    }

    public function test_submit_requires_complete_profile_then_goes_to_moderation(): void
    {
        $owner = $this->makeUser();
        $b = $this->makeBusiness($owner, 'FREE', ['short_description' => null]);
        $this->asMember($owner, $b)->postJson('/api/v1/businesses/'.$b->id.'/submit')->assertStatus(422)->assertJsonPath('error.code', 'PROFILE_INCOMPLETE');
        $this->putJson('/api/v1/business/profile', ['short_description' => 'Ora completa'])->assertOk();
        $this->postJson('/api/v1/businesses/'.$b->id.'/submit')->assertOk()->assertJsonPath('data.status', 'pending_review');
    }

    public function test_draft_business_is_not_public_published_is(): void
    {
        $b = $this->makeBusiness();
        $this->getJson('/api/v1/public/businesses/'.$b->slug)->assertStatus(404);
        $this->publish($b);
        $this->getJson('/api/v1/public/businesses/'.$b->slug)->assertOk()
            ->assertJsonPath('data.name', $b->name)
            ->assertJsonPath('data.primary_location.city', 'Catania')
            ->assertJsonPath('data.json_ld.@type', 'LocalBusiness')
            ->assertJsonPath('data.url_path', '/attivita/ristoranti/'.$b->slug);
    }

    public function test_search_by_text_category_place_and_distance(): void
    {
        $a = $this->publish($this->makeBusiness(null, 'FREE', ['name' => 'TEST QA Gelateria Bellini', 'category_id' => Category::where('slug', 'gelaterie')->value('id')]));
        $palermo = Municipality::where('slug', 'palermo')->first();
        $b = $this->publish($this->makeBusiness(null, 'FREE', ['name' => 'TEST QA Gelateria Palermo', 'category_id' => Category::where('slug', 'gelaterie')->value('id'),
            'location' => ['address_line' => 'Via Roma', 'municipality_id' => $palermo->id, 'postal_code' => '90133']]));
        $this->makeBusiness(null, 'FREE', ['name' => 'TEST QA Gelateria Bozza']); // bozza: mai nei risultati

        $this->getJson('/api/v1/public/search?q=gelateria')->assertOk()->assertJsonPath('meta.pagination.total', 2);
        $this->getJson('/api/v1/public/search?category=gelaterie&where=catania')->assertOk()->assertJsonPath('meta.pagination.total', 1)->assertJsonPath('data.0.id', $a->id);
        $this->getJson('/api/v1/public/search?where=sicilia&category=ristorazione')->assertOk()->assertJsonPath('meta.pagination.total', 2);
        $res = $this->getJson('/api/v1/public/search?lat=38.1157&lng=13.3613&radius_km=20&sort=distance')->assertOk();
        $this->assertSame([$b->id], array_column($res->json('data'), 'id'));
        $this->assertLessThan(20, $res->json('data.0.distance_km'));
        $this->assertDatabaseHas('search_logs', ['normalized_query' => 'gelateria', 'results_count' => 2]);
    }

    public function test_search_boost_comes_from_plan_features(): void
    {
        $free = $this->publish($this->makeBusiness(null, 'FREE', ['name' => 'TEST QA Aaa Free']));
        $pro = $this->publish($this->makeBusiness(null, 'PRO', ['name' => 'TEST QA Zzz Pro']));
        $ids = array_column($this->getJson('/api/v1/public/search?where=catania')->json('data'), 'id');
        $this->assertSame($pro->id, $ids[0]);
        $this->assertTrue($this->getJson('/api/v1/public/search?where=catania')->json('data.0.is_promoted'));
    }

    public function test_events_update_daily_statistics_and_ignore_bots(): void
    {
        $b = $this->publish($this->makeBusiness());
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/events', ['type' => 'phone_click'], ['User-Agent' => 'Mozilla/5.0 (iPhone; Mobile)'])->assertStatus(202);
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/events', ['type' => 'listing_view'], ['User-Agent' => 'Mozilla/5.0'])->assertStatus(202);
        // secondo refresh stesso IP/UA nella giornata: non incrementa
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/events', ['type' => 'listing_view'], ['User-Agent' => 'Mozilla/5.0'])->assertStatus(202);
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/events', ['type' => 'listing_view'], ['User-Agent' => 'Googlebot/2.1'])->assertStatus(202);
        $row = BusinessStatistic::withoutGlobalScopes()->where('business_id', $b->id)->first();
        $this->assertSame(1, $row->phone_clicks);
        $this->assertSame(1, $row->listing_views);
        $this->assertSame(1, (int) $row->unique_visitors);
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/events', ['type' => 'nope'])->assertStatus(422);
    }

    public function test_categories_locations_and_suggest(): void
    {
        $this->getJson('/api/v1/public/categories')->assertOk()->assertJsonPath('data.0.name', 'Ristorazione')->assertJsonStructure(['data' => [['children']]]);
        $this->getJson('/api/v1/public/locations/regions')->assertOk()->assertJsonCount(20, 'data');
        $this->getJson('/api/v1/public/locations/regions/sicilia/provinces')->assertOk()->assertJsonCount(9, 'data');
        $this->getJson('/api/v1/public/locations/search?q=Acireale')->assertOk()->assertJsonPath('data.0.province', 'CT');
        $this->getJson('/api/v1/public/search/suggest?q=pizz')->assertOk()->assertJsonPath('data.categories.0.slug', 'pizzerie');
        $this->getJson('/api/v1/public/home')->assertOk()->assertJsonStructure(['data' => ['categories', 'featured', 'recent', 'stats']]);
    }

    public function test_review_submission_moderation_and_rating(): void
    {
        $owner = $this->makeUser();
        $b = $this->publish($this->makeBusiness($owner));
        $customer = $this->makeUser();
        $this->asUser($owner)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 5, 'body' => str_repeat('Ottimo servizio. ', 3)])->assertStatus(403);
        $this->asUser($customer)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 4, 'body' => str_repeat('Ottimo servizio. ', 3)])->assertCreated()->assertJsonPath('data.status', 'pending');
        $this->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 4, 'body' => str_repeat('Di nuovo. ', 3)])->assertStatus(409);
        $this->getJson('/api/v1/public/businesses/'.$b->slug.'/reviews')->assertJsonCount(0, 'data');
        $review = \App\Models\BusinessReview::withoutGlobalScopes()->where('business_id', $b->id)->first();
        app(\App\Services\Business\ReviewService::class)->moderate($review, 'approved', null);
        $this->assertSame(4.0, (float) $b->fresh()->rating_avg);
        $this->getJson('/api/v1/public/businesses/'.$b->slug.'/reviews')->assertJsonCount(1, 'data');
    }

    public function test_public_report(): void
    {
        $b = $this->publish($this->makeBusiness());
        $this->postJson('/api/v1/public/reports', ['type' => 'business', 'id' => $b->id, 'reason' => 'wrong_info', 'message' => 'TEST QA'])->assertCreated();
        $this->assertDatabaseHas('reports', ['reportable_id' => $b->id, 'status' => 'open']);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Business;
use Tests\TestCase;

class AdminTest extends TestCase
{
    public function test_admin_area_requires_platform_role(): void
    {
        $u = $this->makeUser();
        $this->asUser($u)->getJson('/api/v1/admin/dashboard')->assertStatus(403);
        $this->getJson('/api/v1/admin/dashboard', ['Authorization' => ''])->assertStatus(403);
        $admin = $this->makeUser([], 'admin');
        $this->asUser($admin)->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonStructure(['data' => ['totals' => ['businesses', 'mrr_cents'], 'signups_30d']]);
        // livello admin: gestisce ogni voce; un editor con "Impostazioni" limitata dall'admin riceve 403
        $editor = $this->makeUser([], 'editor');
        foreach (['impostazioni', 'edit-home'] as $k) { \Illuminate\Support\Facades\DB::table('role_section_access')->insert(['role_id' => \App\Models\Role::where('name', 'editor')->value('id'), 'section_key' => $k, 'enabled' => 0]); }
        $this->asUser($editor)->getJson('/api/v1/admin/dashboard')->assertOk();
        $this->asUser($editor)->putJson('/api/v1/admin/settings', ['items' => [['key' => 'site.name', 'value' => 'X']]])->assertStatus(403);
    }

    public function test_moderation_flow_and_audit(): void
    {
        $admin = $this->makeUser([], 'super_admin');
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $b->update(['status' => 'pending_review']);
        $list = $this->asUser($admin)->getJson('/api/v1/admin/businesses?status=pending_review')->assertOk()->json('data');
        $this->assertSame($b->id, $list[0]['id']);
        $this->postJson('/api/v1/admin/businesses/'.$b->id.'/reject')->assertStatus(422);
        $this->postJson('/api/v1/admin/businesses/'.$b->id.'/publish')->assertOk()->assertJsonPath('data.status', 'published');
        $this->getJson('/api/v1/public/businesses/'.$b->slug)->assertOk();
        $this->postJson('/api/v1/admin/businesses/'.$b->id.'/suspend', ['reason' => 'TEST QA'])->assertOk()->assertJsonPath('data.status', 'suspended');
        $this->getJson('/api/v1/public/businesses/'.$b->slug)->assertStatus(404);
        $this->postJson('/api/v1/admin/businesses/bulk', ['ids' => [$b->id], 'action' => 'activate'])->assertOk()->assertJsonPath('data.updated', 1);
        $this->assertSame('published', Business::find($b->id)->status);
        $this->assertSame(1, $o->notifications()->where('data->type', 'business_suspend')->count());
        $audit = $this->asUser($admin)->getJson('/api/v1/admin/audit-logs?business_id='.$b->id.'&action=admin.business')->assertOk()->json('data');
        $this->assertGreaterThanOrEqual(3, count($audit));
    }

    public function test_feature_override_changes_entitlements(): void
    {
        $admin = $this->makeUser([], 'super_admin');
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-override'])->assertStatus(402);
        $this->asUser($admin)->putJson('/api/v1/admin/businesses/'.$b->id.'/feature-overrides', ['items' => [
            ['feature' => 'builder.enabled', 'value' => true, 'reason' => 'TEST QA'], ['feature' => 'builder.pages.max', 'value' => 3],
        ]])->assertOk()->assertJsonCount(2, 'data');
        app(\App\Services\Billing\EntitlementService::class)->forget();
        $this->asMember($o, $b)->postJson('/api/v1/websites', ['slug' => 'test-qa-override'])->assertCreated();
    }

    public function test_plan_price_and_feature_editing(): void
    {
        $admin = $this->makeUser([], 'super_admin');
        $plan = \App\Models\SubscriptionPlan::where('code', 'BUSINESS')->first();
        $this->asUser($admin)->putJson('/api/v1/admin/plans/'.$plan->id, ['highlight_label' => 'TEST QA', 'prices' => [['interval' => 'month', 'amount_cents' => 1590]]])->assertOk();
        $this->asUser($admin)->putJson('/api/v1/admin/plans/'.$plan->id.'/features', ['items' => [['feature' => 'catalog.items.max', 'value' => 77]]])->assertOk();
        $plans = collect($this->getJson('/api/v1/subscription/plans')->json('data'));
        $p = $plans->firstWhere('code', 'BUSINESS');
        $this->assertSame(1590, collect($p['prices'])->firstWhere('interval', 'month')['amount_cents']);
        $this->assertSame(77, collect($p['features'])->firstWhere('code', 'catalog.items.max')['value']);
        // il prezzo precedente resta nello storico (inattivo)
        $this->assertSame(1, \App\Models\PlanPrice::where('plan_id', $plan->id)->where('billing_interval', 'month')->where('is_active', 0)->count());
    }

    public function test_crud_categories_and_reviews_moderation(): void
    {
        $admin = $this->makeUser([], 'super_admin');
        $parent = \App\Models\Category::where('slug', 'ristorazione')->first();
        $c = $this->asUser($admin)->postJson('/api/v1/admin/categories', ['name' => 'TEST QA Friggitorie', 'parent_id' => $parent->id, 'is_active' => true])->assertCreated()->json('data');
        $this->assertSame($parent->path.'/'.$c['id'], $c['path']);
        $this->assertSame(1, $c['depth']);
        $this->putJson('/api/v1/admin/categories/'.$c['id'], ['name' => 'TEST QA Friggitorie siciliane', 'parent_id' => $parent->id])->assertOk()->assertJsonPath('data.slug', 'test-qa-friggitorie');
        $this->deleteJson('/api/v1/admin/categories/'.$parent->id)->assertStatus(409);
        $this->deleteJson('/api/v1/admin/categories/'.$c['id'])->assertOk();
        $this->postJson('/api/v1/admin/templates', ['name' => 'x'])->assertStatus(403);
        $this->getJson('/api/v1/admin/templates')->assertOk()->assertJsonCount(13, 'data');
        $this->postJson('/api/v1/admin/promotions', ['code' => 'testqa10', 'discount_type' => 'percent', 'discount_value' => 10])->assertStatus(422);
        $this->postJson('/api/v1/admin/promotions', ['code' => 'TESTQA10', 'discount_type' => 'percent', 'discount_value' => 10, 'is_active' => true])->assertCreated();

        $o = $this->makeUser();
        $b = $this->publish($this->makeBusiness($o));
        $cl = $this->makeUser();
        $this->asUser($cl)->postJson('/api/v1/public/businesses/'.$b->slug.'/reviews', ['rating' => 5, 'title' => 'TEST QA', 'body' => 'Recensione di prova automatica TEST QA, servizio ottimo.'])->assertCreated();
        $rev = $this->asUser($admin)->getJson('/api/v1/admin/reviews')->assertOk()->json('data.0');
        $this->postJson('/api/v1/admin/reviews/'.$rev['id'].'/moderate', ['status' => 'approved'])->assertOk();
        $this->assertSame(1, (int) Business::find($b->id)->reviews_count);
    }

    public function test_user_suspension_revokes_tokens(): void
    {
        $admin = $this->makeUser([], 'super_admin');
        $u = $this->makeUser();
        $u->createToken('x');
        $this->asUser($admin)->putJson('/api/v1/admin/users/'.$u->id, ['status' => 'suspended'])->assertOk();
        $this->assertSame(0, $u->tokens()->count());
        $this->putJson('/api/v1/admin/users/'.$admin->id, ['status' => 'suspended'])->assertStatus(409);
    }
}

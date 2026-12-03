<?php

namespace Tests\Feature;

use App\Models\BusinessUser;
use App\Models\Role;
use Tests\TestCase;

class TenancyTest extends TestCase
{
    public function test_non_member_gets_404_and_member_gets_dashboard(): void
    {
        $owner = $this->makeUser();
        $b = $this->makeBusiness($owner);
        $this->asMember($this->makeUser(), $b)->getJson('/api/v1/business/dashboard')->assertStatus(404);
        $this->asMember($owner, $b)->getJson('/api/v1/business/dashboard')->assertOk()
            ->assertJsonPath('data.entitlements.plan.code', 'FREE')->assertJsonStructure(['data' => ['completion' => ['percent'], 'media_usage']]);
    }

    public function test_missing_tenant_header_is_400(): void
    {
        $u = $this->makeUser();
        $this->asUser($u)->getJson('/api/v1/business/profile')->assertStatus(400)->assertJsonPath('error.code', 'TENANT_REQUIRED');
    }

    public function test_editor_permissions_and_extra_permission_overrides(): void
    {
        $owner = $this->makeUser();
        $b = $this->makeBusiness($owner);
        $editor = $this->makeUser();
        $m = BusinessUser::create(['business_id' => $b->id, 'user_id' => $editor->id, 'role_id' => Role::where('name', 'business_editor')->value('id'), 'accepted_at' => now()]);
        $this->asMember($editor, $b)->putJson('/api/v1/business/profile', ['short_description' => 'Modificata da editor'])->assertOk();
        $this->putJson('/api/v1/business/fiscal', ['legal_name' => 'X'])->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');
        $m->update(['extra_permissions' => ['grant' => ['business.billing.manage'], 'deny' => ['business.profile.update']]]);
        $this->asMember($editor, $b)->putJson('/api/v1/business/fiscal', ['legal_name' => 'TEST QA S.r.l.'])->assertOk();
        $this->putJson('/api/v1/business/profile', ['short_description' => 'no'])->assertStatus(403);
    }

    public function test_global_scope_isolates_tenant_data(): void
    {
        $o1 = $this->makeUser();
        $b1 = $this->makeBusiness($o1);
        $b2 = $this->makeBusiness();
        $other = \App\Models\BusinessLocation::withoutGlobalScopes()->where('business_id', $b2->id)->first();
        $this->asMember($o1, $b1)->getJson('/api/v1/business/locations')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/business/locations/'.$other->id)->assertStatus(404);
        $this->putJson('/api/v1/business/locations/'.$other->id, ['name' => 'hack'])->assertStatus(404);
    }

    public function test_team_invitation_limit_and_accept(): void
    {
        \Illuminate\Support\Facades\Notification::fake();
        $owner = $this->makeUser([], 'user');
        $admin = $this->makeUser([], 'admin');
        $b = $this->makeBusiness($owner);
        // il livello user non gestisce il team (neanche elencare i membri)
        $this->asMember($owner, $b)->getJson('/api/v1/businesses/'.$b->id.'/members')->assertStatus(403);
        $this->asMember($owner, $b)->postJson('/api/v1/businesses/'.$b->id.'/invitations', ['email' => 'qa-inv@insegna.test', 'role' => 'business_editor'])->assertStatus(403);
        // FREE: team.members.max = 1 (solo il titolare); lo staff di piattaforma invita per conto
        $this->asMember($admin, $b)->postJson('/api/v1/businesses/'.$b->id.'/invitations', ['email' => 'qa-inv@insegna.test', 'role' => 'business_editor'])
            ->assertStatus(402)->assertJsonPath('error.code', 'PLAN_LIMIT_REACHED');
        $this->setPlan($b, 'BUSINESS');
        $this->asMember($admin, $b)->postJson('/api/v1/businesses/'.$b->id.'/invitations', ['email' => 'qa-inv@insegna.test', 'role' => 'business_editor'])->assertCreated();
        $token = null;
        \Illuminate\Support\Facades\Notification::assertSentOnDemand(\App\Notifications\BusinessInvitationNotification::class, function ($n) use (&$token) {
            $token = (fn () => $this->token)->call($n);
            return true;
        });
        $invitee = $this->makeUser(['email' => 'qa-inv@insegna.test']);
        $this->asUser($invitee)->postJson('/api/v1/invitations/'.$token.'/accept')->assertOk();
        $this->assertTrue(BusinessUser::where('business_id', $b->id)->where('user_id', $invitee->id)->exists());
    }
}

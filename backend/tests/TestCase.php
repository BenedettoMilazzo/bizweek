<?php

namespace Tests;

use App\Models\Business;
use App\Models\Municipality;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\Billing\EntitlementService;
use App\Services\Business\BusinessService;
use Database\Seeders\TestSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Str;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication, RefreshDatabase;

    protected bool $seed = true;

    protected string $seeder = TestSeeder::class;

    protected function makeUser(array $attrs = [], ?string $platformRole = null): User
    {
        $u = User::create(array_merge([
            'first_name' => 'Test', 'last_name' => 'QA', 'email' => 'qa-'.Str::random(8).'@insegna.test',
            'password' => 'Password123', 'email_verified_at' => now(),
        ], $attrs));
        if ($platformRole) {
            $u->roles()->attach(Role::where('name', $platformRole)->value('id'), ['created_at' => now()]);
        }
        return $u;
    }

    protected function makeBusiness(?User $owner = null, string $plan = 'FREE', array $extra = []): Business
    {
        $owner ??= $this->makeUser();
        $b = app(BusinessService::class)->register($owner, array_merge([
            'name' => 'TEST QA Attivita '.Str::random(5),
            'short_description' => 'Attivita di test automatico',
            'category_id' => \App\Models\Category::where('slug', 'ristoranti')->value('id'),
            'location' => ['address_line' => 'Via Etnea', 'street_number' => '1', 'municipality_id' => Municipality::where('slug', 'catania')->value('id'), 'postal_code' => '95124'],
            'contacts' => ['phone' => '+39 095 000000'],
        ], $extra), true);
        if ($plan !== 'FREE') {
            $this->setPlan($b, $plan);
        }
        return $b->fresh();
    }

    protected function setPlan(Business $b, string $plan): void
    {
        Subscription::withoutGlobalScopes()->where('business_id', $b->id)->update(['status' => 'canceled']);
        Subscription::create(['business_id' => $b->id, 'plan_id' => SubscriptionPlan::where('code', $plan)->value('id'), 'status' => 'active', 'gateway' => 'test', 'current_period_start' => now(), 'current_period_end' => now()->addMonth()]);
        app(EntitlementService::class)->forget();
    }

    protected function publish(Business $b): Business
    {
        $b->update(['status' => 'published', 'published_at' => now()]);
        return $b;
    }

    /** Header per l'area gestionale con token Sanctum. */
    protected function asMember(User $user, Business $b): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeaders(['Authorization' => 'Bearer '.$user->createToken('test')->plainTextToken, 'X-Business-Id' => (string) $b->id]);
    }

    protected function asUser(User $user): static
    {
        $this->app['auth']->forgetGuards();
        return $this->withHeaders(['Authorization' => 'Bearer '.$user->createToken('test')->plainTextToken]);
    }
}

<?php

namespace Tests\Feature;

use App\Models\PlanPrice;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Services\Billing\Gateways\PaymentGateway;
use Tests\Support\FakeGateway;
use Tests\TestCase;

class BillingTest extends TestCase
{
    private function webhook(array $event)
    {
        $payload = json_encode($event);
        $t = time();
        $sig = hash_hmac('sha256', $t.'.'.$payload, 'whsec_test_insegna');
        return $this->call('POST', '/api/v1/webhooks/payments/stripe', [], [], [], ['HTTP_STRIPE_SIGNATURE' => "t=$t,v1=$sig", 'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], $payload);
    }

    private function ev(string $id, string $type, array $object): array
    {
        return ['id' => $id, 'object' => 'event', 'type' => $type, 'data' => ['object' => $object]];
    }

    public function test_public_plans_come_from_database(): void
    {
        $plans = $this->getJson('/api/v1/subscription/plans')->assertOk()->json('data');
        $this->assertSame(['FREE', 'BUSINESS', 'PREMIUM', 'PRO'], array_column($plans, 'code'));
        $premium = collect($plans)->firstWhere('code', 'PREMIUM');
        $this->assertSame(2990, collect($premium['prices'])->firstWhere('interval', 'month')['amount_cents']);
        // il prezzo modificato nel DB e' subito quello esposto
        PlanPrice::where('plan_id', SubscriptionPlan::where('code', 'PREMIUM')->value('id'))->where('billing_interval', 'month')->update(['amount_cents' => 3190]);
        $this->assertSame(3190, collect(collect($this->getJson('/api/v1/subscription/plans')->json('data'))->firstWhere('code', 'PREMIUM')['prices'])->firstWhere('interval', 'month')['amount_cents']);
    }

    public function test_checkout_without_keys_is_refused_not_simulated(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $this->asMember($o, $b)->postJson('/api/v1/subscription/checkout', ['plan_code' => 'PREMIUM', 'interval' => 'month'])
            ->assertStatus(503)->assertJsonPath('error.code', 'PAYMENTS_NOT_CONFIGURED');
        $this->assertSame(0, Subscription::where('business_id', $b->id)->count());
    }

    public function test_full_lifecycle_via_signed_webhooks(): void
    {
        $fake = new FakeGateway();
        $this->app->instance(PaymentGateway::class, $fake);
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $price = PlanPrice::where('plan_id', SubscriptionPlan::where('code', 'BUSINESS')->value('id'))->where('billing_interval', 'month')->first();

        $co = $this->asMember($o, $b)->postJson('/api/v1/subscription/checkout', ['plan_code' => 'BUSINESS', 'interval' => 'month'])->assertOk()->json('data');
        $this->assertStringStartsWith('https://checkout.stripe.com/', $co['url']);
        // il checkout da solo non attiva nulla
        $this->getJson('/api/v1/subscription/current')->assertJsonPath('data.plan.code', 'FREE');

        // firma non valida
        $this->call('POST', '/api/v1/webhooks/payments/stripe', [], [], [], ['HTTP_STRIPE_SIGNATURE' => 't=1,v1=abc', 'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{}')->assertStatus(400);

        $meta = ['business_id' => (string) $b->id, 'plan_price_id' => (string) $price->id];
        $this->webhook($this->ev('evt_qa_1', 'checkout.session.completed', ['id' => 'cs_test_qa', 'customer' => 'cus_qa', 'subscription' => 'sub_qa', 'metadata' => $meta]))->assertOk()->assertJsonPath('data.result', 'processed');
        $this->webhook($this->ev('evt_qa_1', 'checkout.session.completed', ['id' => 'cs_test_qa', 'customer' => 'cus_qa', 'subscription' => 'sub_qa', 'metadata' => $meta]))->assertOk()->assertJsonPath('data.result', 'duplicate');
        $this->assertSame(1, Subscription::where('business_id', $b->id)->count());

        $start = now()->timestamp; $end = now()->addMonth()->timestamp;
        $this->webhook($this->ev('evt_qa_2', 'invoice.paid', ['id' => 'in_qa_1', 'subscription' => 'sub_qa', 'amount_paid' => 1818, 'currency' => 'eur', 'payment_intent' => 'pi_qa_1',
            'lines' => ['data' => [['period' => ['start' => $start, 'end' => $end]]]]]))->assertOk();
        $cur = $this->asMember($o, $b)->getJson('/api/v1/subscription/current')->assertOk()->json('data');
        $this->assertSame('BUSINESS', $cur['plan']['code']);
        $this->assertTrue($cur['features']['listing.full_profile']);
        $inv = $this->getJson('/api/v1/subscription/invoices')->assertOk()->json('data.0');
        $this->assertSame(1818, $inv['total_cents']);
        $this->assertSame(1490, $inv['subtotal_cents']);
        $this->assertMatchesRegularExpression('#^\d{4}/000001$#', $inv['number']);
        $pdf = $this->get('/api/v1/subscription/invoices/'.$inv['id'].'/pdf')->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
        $this->getJson('/api/v1/subscription/payments')->assertOk()->assertJsonPath('data.0.status', 'succeeded');

        // upgrade a PREMIUM (prorata) tramite gateway
        $this->postJson('/api/v1/subscription/change-plan', ['plan_code' => 'PREMIUM'])->assertOk()->assertJsonPath('data.subscription.plan.code', 'PREMIUM');
        $this->assertSame(['change', PlanPrice::where('plan_id', SubscriptionPlan::where('code', 'PREMIUM')->value('id'))->where('billing_interval', 'month')->value('id'), true], end($fake->calls));

        // pagamento fallito: past_due con periodo di tolleranza, funzionalita' mantenute
        $this->webhook($this->ev('evt_qa_3', 'invoice.payment_failed', ['id' => 'in_qa_2', 'subscription' => 'sub_qa', 'amount_due' => 3648, 'currency' => 'eur', 'payment_intent' => 'pi_qa_2']))->assertOk();
        $this->asMember($o, $b)->getJson('/api/v1/subscription/current')->assertJsonPath('data.subscription.status', 'past_due')->assertJsonPath('data.plan.code', 'PREMIUM');
        $this->assertSame(1, $o->notifications()->where('data->type', 'payment_failed')->count());
        // scaduta la tolleranza => piano Free (dati conservati)
        Subscription::where('gateway_subscription_id', 'sub_qa')->update(['grace_ends_at' => now()->subMinute()]);
        $this->artisan('insegna:maintenance')->assertSuccessful();
        $this->asMember($o, $b)->getJson('/api/v1/subscription/current')->assertJsonPath('data.plan.code', 'FREE');
    }

    public function test_cancel_resume_and_downgrade_warnings(): void
    {
        $this->app->instance(PaymentGateway::class, $fake = new FakeGateway());
        $o = $this->makeUser();
        $b = $this->makeBusiness($o, 'PREMIUM');
        Subscription::where('business_id', $b->id)->whereIn('status', ['active'])->update(['gateway' => 'stripe', 'gateway_subscription_id' => 'sub_qa_c', 'gateway_customer_id' => 'cus_qa_c']);
        $this->asMember($o, $b)->postJson('/api/v1/subscription/cancel')->assertOk()->assertJsonPath('data.subscription.cancel_at_period_end', true);
        $this->assertSame(['cancel', true], end($fake->calls));
        $this->postJson('/api/v1/subscription/resume')->assertOk()->assertJsonPath('data.subscription.cancel_at_period_end', false);
        $this->postJson('/api/v1/subscription/checkout', ['plan_code' => 'PRO', 'interval' => 'year'])->assertStatus(409);
        $this->postJson('/api/v1/subscription/billing-portal')->assertOk()->assertJsonPath('data.url', 'https://billing.stripe.com/p/session/test_qa');
        // cancellazione lato gateway => Free
        $this->webhook($this->ev('evt_qa_9', 'customer.subscription.deleted', ['id' => 'sub_qa_c', 'ended_at' => time()]))->assertOk();
        $this->asMember($o, $b)->getJson('/api/v1/subscription/current')->assertJsonPath('data.plan.code', 'FREE');
    }

    public function test_billing_requires_permission(): void
    {
        $o = $this->makeUser();
        $b = $this->makeBusiness($o);
        $editor = $this->makeUser();
        $b->users()->attach($editor->id, ['role_id' => \App\Models\Role::where('name', 'business_editor')->value('id'), 'created_at' => now()]);
        $this->asMember($editor, $b)->postJson('/api/v1/subscription/checkout', ['plan_code' => 'PREMIUM', 'interval' => 'month'])->assertStatus(403);
        $this->asMember($editor, $b)->getJson('/api/v1/subscription/current')->assertOk();
    }
}

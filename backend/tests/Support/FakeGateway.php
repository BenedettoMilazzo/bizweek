<?php

namespace Tests\Support;

use App\Models\Business;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Subscription;
use App\Services\Billing\Gateways\StripeGateway;

/** Doppio di test del gateway (solo test automatici): registra le chiamate, nessuna rete. La verifica firma webhook resta quella reale di Stripe. */
class FakeGateway extends StripeGateway
{
    public array $calls = [];

    public function isConfigured(): bool { return true; }

    public function createCheckout(Business $business, PlanPrice $price, ?Promotion $promotion, int $trialDays, string $successUrl, string $cancelUrl, ?string $customerId): array
    {
        $this->calls[] = ['checkout', $price->id, $trialDays, $promotion?->code];
        return ['session_id' => 'cs_test_qa', 'url' => 'https://checkout.stripe.com/c/pay/cs_test_qa', 'expires_at' => null];
    }

    public function changePrice(Subscription $sub, PlanPrice $price, bool $prorate): void { $this->calls[] = ['change', $price->id, $prorate]; }

    public function cancel(Subscription $sub, bool $atPeriodEnd): void { $this->calls[] = ['cancel', $atPeriodEnd]; }

    public function resume(Subscription $sub): void { $this->calls[] = ['resume']; }

    public function billingPortalUrl(Subscription $sub, string $returnUrl): string { return 'https://billing.stripe.com/p/session/test_qa'; }
}

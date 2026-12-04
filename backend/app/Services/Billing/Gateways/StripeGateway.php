<?php

namespace App\Services\Billing\Gateways;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Subscription;
use Illuminate\Http\Request;

/**
 * Stripe Billing (Checkout + Customer Portal + webhook). Usare SOLO chiavi di test in sviluppo.
 * Se STRIPE_SECRET e' vuoto ogni operazione verso Stripe risponde 503 PAYMENTS_NOT_CONFIGURED:
 * nessun pagamento viene simulato.
 */
class StripeGateway implements PaymentGateway
{
    public function name(): string
    {
        return 'stripe';
    }

    public function isConfigured(): bool
    {
        // Impostazioni > Pagamenti: toggle Stripe + chiave (da backoffice o .env)
        $settings = app(\App\Services\Settings\SettingsService::class);

        return (string) config('services.stripe.secret') !== '' && $settings->bool('payments.stripe_enabled');
    }

    private function client(): \Stripe\StripeClient
    {
        if (! $this->isConfigured()) {
            throw new ApiException('PAYMENTS_NOT_CONFIGURED', 'Pagamenti non configurati: impostare STRIPE_SECRET (chiave di test) nel file .env', 503);
        }
        return new \Stripe\StripeClient(['api_key' => config('services.stripe.secret'), 'stripe_version' => '2024-06-20']);
    }

    private function call(callable $fn): mixed
    {
        try {
            return $fn($this->client());
        } catch (\Stripe\Exception\ApiErrorException $e) {
            throw new ApiException('PAYMENT_GATEWAY_ERROR', 'Errore dal gateway di pagamento: '.$e->getMessage(), 502);
        }
    }

    public function createCheckout(Business $business, PlanPrice $price, ?Promotion $promotion, int $trialDays, string $successUrl, string $cancelUrl, ?string $customerId): array
    {
        if (! $price->gateway_price_id) {
            throw new ApiException('PAYMENTS_NOT_CONFIGURED', 'Prezzo non collegato a Stripe: impostare gateway_price_id dal backoffice (Piani)', 503);
        }
        $meta = ['business_id' => (string) $business->id, 'plan_price_id' => (string) $price->id, 'promotion_id' => (string) ($promotion?->id ?? '')];
        $params = [
            'mode' => 'subscription',
            'line_items' => [['price' => $price->gateway_price_id, 'quantity' => 1]],
            'success_url' => $successUrl.(str_contains($successUrl, '?') ? '&' : '?').'session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $cancelUrl,
            'client_reference_id' => (string) $business->id,
            'metadata' => $meta,
            'subscription_data' => array_filter(['metadata' => $meta, 'trial_period_days' => $trialDays ?: null]),
            'locale' => 'it',
            'billing_address_collection' => 'required',
            'tax_id_collection' => ['enabled' => true],
        ];
        if ($customerId) { $params['customer'] = $customerId; }
        if ($promotion?->gateway_coupon_id) { $params['discounts'] = [['coupon' => $promotion->gateway_coupon_id]]; } else { $params['allow_promotion_codes'] = true; }
        $s = $this->call(fn ($c) => $c->checkout->sessions->create($params));
        return ['session_id' => $s->id, 'url' => $s->url, 'expires_at' => $s->expires_at ? date(DATE_ATOM, $s->expires_at) : null];
    }

    public function retrieveCheckoutSession(string $sessionId): array
    {
        $s = $this->call(fn ($c) => $c->checkout->sessions->retrieve($sessionId));
        $meta = [];
        if (isset($s->metadata) && is_object($s->metadata) && method_exists($s->metadata, 'toArray')) {
            $meta = $s->metadata->toArray();
        } elseif (is_array($s->metadata ?? null)) {
            $meta = $s->metadata;
        }

        return [
            'id' => (string) $s->id,
            'status' => $s->status ?? null,
            'payment_status' => $s->payment_status ?? null,
            'customer' => isset($s->customer) ? (string) $s->customer : null,
            'subscription' => isset($s->subscription) ? (string) $s->subscription : null,
            'metadata' => $meta,
            'client_reference_id' => isset($s->client_reference_id) ? (string) $s->client_reference_id : null,
        ];
    }

    public function changePrice(Subscription $sub, PlanPrice $price, bool $prorate): void
    {
        $this->call(function ($c) use ($sub, $price, $prorate) {
            $remote = $c->subscriptions->retrieve($sub->gateway_subscription_id);
            $c->subscriptions->update($sub->gateway_subscription_id, [
                'items' => [['id' => $remote->items->data[0]->id, 'price' => $price->gateway_price_id]],
                'proration_behavior' => $prorate ? 'create_prorations' : 'none',
                'metadata' => ['business_id' => (string) $sub->business_id, 'plan_price_id' => (string) $price->id],
                'cancel_at_period_end' => false,
            ]);
        });
    }

    public function cancel(Subscription $sub, bool $atPeriodEnd): void
    {
        $this->call(fn ($c) => $atPeriodEnd
            ? $c->subscriptions->update($sub->gateway_subscription_id, ['cancel_at_period_end' => true])
            : $c->subscriptions->cancel($sub->gateway_subscription_id));
    }

    public function resume(Subscription $sub): void
    {
        $this->call(fn ($c) => $c->subscriptions->update($sub->gateway_subscription_id, ['cancel_at_period_end' => false]));
    }

    public function billingPortalUrl(Subscription $sub, string $returnUrl): string
    {
        return $this->call(fn ($c) => $c->billingPortal->sessions->create(['customer' => $sub->gateway_customer_id, 'return_url' => $returnUrl]))->url;
    }

    public function refund(string $paymentId, ?int $amountCents): array
    {
        $r = $this->call(fn ($c) => $c->refunds->create(array_filter(['payment_intent' => $paymentId, 'amount' => $amountCents])));
        return ['amount_cents' => (int) $r->amount];
    }

    public function parseWebhook(Request $request): array
    {
        $secret = (string) config('services.stripe.webhook_secret');
        if ($secret === '') {
            throw new ApiException('PAYMENTS_NOT_CONFIGURED', 'STRIPE_WEBHOOK_SECRET non impostato', 503);
        }
        try {
            $event = \Stripe\Webhook::constructEvent($request->getContent(), (string) $request->header('Stripe-Signature'), $secret, 300);
        } catch (\UnexpectedValueException|\Stripe\Exception\SignatureVerificationException) {
            throw new ApiException('INVALID_SIGNATURE', 'Firma del webhook non valida', 400);
        }
        $arr = json_decode($request->getContent(), true);
        return ['id' => $event->id, 'type' => $event->type, 'object' => $arr['data']['object'] ?? []];
    }
}

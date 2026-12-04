<?php

namespace App\Services\Billing\Gateways;

use App\Models\Business;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Subscription;
use Illuminate\Http\Request;

/**
 * Astrazione del gateway di pagamento (Stripe oggi, altri in futuro). Nessuna logica di dominio:
 * lo stato locale degli abbonamenti viene aggiornato SOLO dai webhook verificati (BillingWebhookService).
 */
interface PaymentGateway
{
    public function name(): string;

    public function isConfigured(): bool;

    /** @return array{session_id:string, url:string, expires_at:?string} */
    public function createCheckout(Business $business, PlanPrice $price, ?Promotion $promotion, int $trialDays, string $successUrl, string $cancelUrl, ?string $customerId): array;

    /**
     * Recupera una Checkout Session (per conferma post-redirect).
     * @return array{id:string, status:?string, payment_status:?string, customer:?string, subscription:?string, metadata:array, client_reference_id:?string}
     */
    public function retrieveCheckoutSession(string $sessionId): array;

    public function changePrice(Subscription $sub, PlanPrice $price, bool $prorate): void;

    public function cancel(Subscription $sub, bool $atPeriodEnd): void;

    public function resume(Subscription $sub): void;

    public function billingPortalUrl(Subscription $sub, string $returnUrl): string;

    /** @return array{amount_cents:int} */
    public function refund(string $paymentId, ?int $amountCents): array;

    /**
     * Verifica la firma e restituisce l'evento normalizzato.
     * @return array{id:string, type:string, object:array}
     */
    public function parseWebhook(Request $request): array;
}

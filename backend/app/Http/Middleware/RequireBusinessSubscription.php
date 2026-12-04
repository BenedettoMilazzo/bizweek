<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Services\Billing\EntitlementService;
use App\Support\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;

/** Blocca la modifica della scheda finché non esiste un piano sottoscritto e attivo. */
class RequireBusinessSubscription
{
    public function __construct(private TenantContext $ctx, private EntitlementService $entitlements) {}

    public function handle(Request $request, Closure $next)
    {
        // Il backoffice può intervenire anche su attività senza abbonamento.
        if ($this->ctx->role() === 'platform_admin') {
            return $next($request);
        }

        $business = $this->ctx->business();
        $subscription = $this->entitlements->currentSubscription($business);
        $validStatus = $subscription && match ($subscription->status) {
            'active', 'trialing' => true,
            'past_due' => $subscription->grace_ends_at && $subscription->grace_ends_at->isFuture(),
            default => false,
        };
        $plan = $subscription?->plan;

        if (! $validStatus || ! $plan || strtoupper((string) $plan->code) === 'FREE') {
            throw new ApiException(
                'SUBSCRIPTION_REQUIRED',
                'Per modificare la scheda devi prima sottoscrivere un piano e attendere la conferma dell’abbonamento.',
                403,
                ['next' => 'subscription']
            );
        }

        return $next($request);
    }
}

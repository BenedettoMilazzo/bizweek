<?php

namespace App\Services\Billing;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\Feature;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\Gateways\PaymentGateway;

/**
 * Piani e abbonamenti. Prezzi, funzionalita' e limiti vengono SEMPRE dal database
 * (subscription_plans, plan_prices, plan_features) e sono modificabili dal backoffice.
 */
class SubscriptionService
{
    public function __construct(private PaymentGateway $gateway, private EntitlementService $entitlements, private AuditLogger $audit) {}

    public function plans(): array
    {
        $features = Feature::orderBy('sort_order')->get();
        return SubscriptionPlan::with(['prices' => fn ($q) => $q->where('is_active', 1), 'planFeatures'])
            ->where('is_active', 1)->where('is_public', 1)->orderBy('sort_order')->get()
            ->map(function ($p) use ($features) {
                $pf = $p->planFeatures->keyBy('feature_id');
                return [
                    'code' => $p->code, 'name' => $p->name, 'description' => $p->description, 'rank_level' => $p->rank_level,
                    'trial_days' => $p->trial_days, 'highlight_label' => $p->highlight_label, 'is_default' => $p->is_default,
                    'prices' => $p->prices->map(fn ($x) => ['interval' => $x->billing_interval, 'amount_cents' => $x->amount_cents, 'currency' => $x->currency, 'vat_excluded' => true])->values(),
                    'features' => $features->map(fn ($f) => [
                        'code' => $f->code, 'name' => $f->name, 'type' => $f->type, 'group' => $f->group_name,
                        'value' => isset($pf[$f->id]) ? match ($f->type) { 'boolean' => (bool) $pf[$f->id]->value_bool, 'limit' => (int) $pf[$f->id]->value_int, default => $pf[$f->id]->value_string } : ($f->type === 'boolean' ? false : ($f->type === 'limit' ? 0 : null)),
                    ])->values(),
                ];
            })->all();
    }

    public function price(string $planCode, string $interval): PlanPrice
    {
        $plan = SubscriptionPlan::where('code', $planCode)->where('is_active', 1)->first();
        if (! $plan) {
            throw new ApiException('VALIDATION_ERROR', 'Piano non disponibile', 422, ['fields' => ['plan_code' => ['Piano non disponibile']]]);
        }
        $price = PlanPrice::where('plan_id', $plan->id)->where('billing_interval', $interval)->where('is_active', 1)->where('gateway', $this->gateway->name())->first();
        if (! $price) {
            throw new ApiException('VALIDATION_ERROR', 'Nessun prezzo attivo per questo piano e periodicita\'', 422, ['fields' => ['interval' => ['Non disponibile']]]);
        }
        return $price;
    }

    public function promotion(?string $code, SubscriptionPlan $plan): ?Promotion
    {
        if (! $code) { return null; }
        $p = Promotion::where('code', strtoupper(trim($code)))->where('is_active', 1)->first();
        $valid = $p && (! $p->starts_at || $p->starts_at->isPast()) && (! $p->ends_at || $p->ends_at->isFuture())
            && (! $p->max_redemptions || $p->redemptions_count < $p->max_redemptions) && (! $p->plan_id || $p->plan_id === $plan->id);
        if (! $valid) {
            throw new ApiException('VALIDATION_ERROR', 'Codice promozionale non valido o scaduto', 422, ['fields' => ['promotion_code' => ['Codice non valido']]]);
        }
        return $p;
    }

    public function hadTrial(Business $b): bool
    {
        return Subscription::withoutGlobalScopes()->where('business_id', $b->id)->whereNotNull('trial_ends_at')->exists();
    }

    public function checkout(Business $b, array $data): array
    {
        if (strtoupper($data['plan_code']) === 'FREE') {
            throw new ApiException('VALIDATION_ERROR', 'Il piano Free non richiede pagamento', 422);
        }
        $price = $this->price(strtoupper($data['plan_code']), $data['interval']);
        $current = $this->entitlements->currentSubscription($b);
        if ($current && $current->gateway === $this->gateway->name() && $current->gateway_subscription_id && in_array($current->status, ['active', 'trialing', 'past_due'], true)) {
            throw ApiException::conflict('SUBSCRIPTION_EXISTS', 'Hai gia\' un abbonamento attivo: usa il cambio piano');
        }
        $promo = $this->promotion($data['promotion_code'] ?? null, $price->plan);
        $trial = $this->hadTrial($b) ? 0 : (int) $price->plan->trial_days;
        if ($promo && $promo->discount_type === 'trial_days') { $trial = max($trial, (int) $promo->discount_value); }
        $front = rtrim(config('app.frontend_url'), '/');
        $customer = Subscription::withoutGlobalScopes()->where('business_id', $b->id)->where('gateway', $this->gateway->name())->whereNotNull('gateway_customer_id')->latest('id')->value('gateway_customer_id');
        $session = $this->gateway->createCheckout($b, $price, $promo, $trial, $data['success_url'] ?? $front.'/area/abbonamento?esito=ok', $data['cancel_url'] ?? $front.'/area/abbonamento?esito=annullato', $customer);
        $this->audit->log('subscription.checkout_started', $b, [], ['plan' => $price->plan->code, 'interval' => $price->billing_interval], $b->id);
        return $session + ['plan_code' => $price->plan->code, 'interval' => $price->billing_interval, 'trial_days' => $trial];
    }

    private function isLocal(Subscription $s): bool
    {
        // abbonamenti senza gateway reale (demo, omaggi assegnati dal backoffice): gestiti solo localmente
        return ! $s->gateway_subscription_id || $s->gateway !== $this->gateway->name();
    }

    /** Avvisi (non bloccanti) se il nuovo piano ha limiti inferiori all'uso attuale: nessun dato viene cancellato. */
    public function downgradeWarnings(Business $b, SubscriptionPlan $plan): array
    {
        $vals = [];
        foreach ($plan->planFeatures()->with('feature')->get() as $pf) { $vals[$pf->feature->code] = $pf->feature->type === 'boolean' ? (bool) $pf->value_bool : (int) $pf->value_int; }
        $usage = [
            'listing.locations.max' => \App\Models\BusinessLocation::where('business_id', $b->id)->count(),
            'gallery.max_images' => \App\Models\BusinessMedia::where('business_id', $b->id)->where('kind', 'image')->count(),
            'catalog.items.max' => \App\Models\BusinessService::where('business_id', $b->id)->count() + \App\Models\BusinessProduct::where('business_id', $b->id)->count(),
        ];
        $w = [];
        foreach ($usage as $code => $used) {
            if (! array_key_exists($code, $vals)) {
                continue; // feature non nel piano target: gestita altrove
            }
            $limit = (int) $vals[$code];
            // 0 / -1 = illimitato
            if ($limit === 0 || $limit === -1) {
                continue;
            }
            if ($used > $limit) {
                $w[] = ['feature' => $code, 'used' => $used, 'limit' => $limit, 'message' => 'Gli elementi oltre il limite restano salvati ma non saranno visibili'];
            }
        }
        if (! ($vals['builder.enabled'] ?? false) && \App\Models\Website::where('business_id', $b->id)->where('status', 'published')->exists()) {
            $w[] = ['feature' => 'builder.enabled', 'message' => 'Il sito web restera\' salvato ma non sara\' raggiungibile online'];
        }
        return $w;
    }

    public function changePlan(Business $b, array $data): array
    {
        $current = $this->entitlements->currentSubscription($b);
        $code = strtoupper($data['plan_code']);
        $target = SubscriptionPlan::where('code', $code)->where('is_active', 1)->firstOrFail();
        $warnings = $this->downgradeWarnings($b, $target);
        if ($code === 'FREE') {
            if (! $current) { throw ApiException::conflict('ALREADY_FREE', 'Sei gia\' sul piano Free'); }
            $this->cancel($b);
            return ['subscription' => $this->entitlements->summary($b), 'warnings' => $warnings, 'effective' => 'period_end'];
        }
        if (! $current || $this->isLocal($current)) {
            throw ApiException::conflict('CHECKOUT_REQUIRED', 'Per attivare un piano a pagamento completa il checkout', ['next' => 'checkout']);
        }
        $price = $this->price($code, $data['interval'] ?? ($current->price?->billing_interval ?? 'month'));
        if ($price->id === $current->plan_price_id) {
            throw ApiException::conflict('SAME_PLAN', 'Hai gia\' questo piano');
        }
        $upgrade = $target->rank_level > $current->plan->rank_level;
        $this->gateway->changePrice($current, $price, $upgrade);
        // aggiornamento ottimistico: il webhook customer.subscription.updated confermera' lo stato
        $current->update(['plan_id' => $target->id, 'plan_price_id' => $price->id, 'cancel_at_period_end' => false]);
        $this->entitlements->forget($b->id);
        $this->audit->log('subscription.plan_changed', $current, [], ['plan' => $code], $b->id);
        return ['subscription' => $this->entitlements->summary($b), 'warnings' => $upgrade ? [] : $warnings, 'effective' => 'now'];
    }

    public function cancel(Business $b): array
    {
        $s = $this->entitlements->currentSubscription($b) ?? throw ApiException::conflict('NO_SUBSCRIPTION', 'Nessun abbonamento attivo');
        if (! $this->isLocal($s)) {
            $this->gateway->cancel($s, true);
        }
        $s->update(['cancel_at_period_end' => true, 'canceled_at' => now()]);
        $this->entitlements->forget($b->id);
        $this->audit->log('subscription.canceled', $s, [], ['at_period_end' => true], $b->id);
        return $this->entitlements->summary($b);
    }

    public function resume(Business $b): array
    {
        $s = $this->entitlements->currentSubscription($b) ?? throw ApiException::conflict('NO_SUBSCRIPTION', 'Nessun abbonamento attivo');
        if (! $s->cancel_at_period_end) {
            throw ApiException::conflict('NOT_CANCELED', 'L\'abbonamento non e\' in disdetta');
        }
        if (! $this->isLocal($s)) {
            $this->gateway->resume($s);
        }
        $s->update(['cancel_at_period_end' => false, 'canceled_at' => null]);
        $this->entitlements->forget($b->id);
        return $this->entitlements->summary($b);
    }

    public function portal(Business $b, ?string $returnUrl): string
    {
        $s = Subscription::withoutGlobalScopes()->where('business_id', $b->id)->where('gateway', $this->gateway->name())->whereNotNull('gateway_customer_id')->latest('id')->first();
        if (! $s) {
            throw ApiException::conflict('NO_BILLING_ACCOUNT', 'Nessun profilo di pagamento: attiva prima un piano');
        }
        return $this->gateway->billingPortalUrl($s, $returnUrl ?: rtrim(config('app.frontend_url'), '/').'/area/abbonamento');
    }

    /** Manutenzione periodica (scheduler): scadenze di prova, tolleranza e disdette. Ritorna i conteggi. */
    public function maintenance(): array
    {
        $out = ['grace_expired' => 0, 'trial_expired' => 0, 'period_ended' => 0];
        Subscription::withoutGlobalScopes()->where('status', 'past_due')->whereNotNull('grace_ends_at')->where('grace_ends_at', '<', now())->get()
            ->each(function ($s) use (&$out) { $s->update(['status' => 'expired', 'ended_at' => now()]); $out['grace_expired']++; });
        Subscription::withoutGlobalScopes()->where('status', 'trialing')->whereNotNull('trial_ends_at')->where('trial_ends_at', '<', now())
            ->where(fn ($q) => $q->whereNull('gateway_subscription_id')->orWhere('gateway', '!=', $this->gateway->name()))->get()
            ->each(function ($s) use (&$out) { $s->update(['status' => 'expired', 'ended_at' => now()]); $out['trial_expired']++; });
        Subscription::withoutGlobalScopes()->whereIn('status', ['active', 'trialing'])->where('cancel_at_period_end', 1)->whereNotNull('current_period_end')->where('current_period_end', '<', now()->subHours(6))
            ->get()->each(function ($s) use (&$out) { $s->update(['status' => 'canceled', 'ended_at' => $s->current_period_end]); $out['period_ended']++; });
        // promemoria fine prova (notifica in-app, una sola volta)
        Subscription::withoutGlobalScopes()->with('plan')->where('status', 'trialing')->whereBetween('trial_ends_at', [now()->addDays(2), now()->addDays(3)])->get()->each(function ($s) {
            $b = Business::withoutGlobalScopes()->find($s->business_id);
            foreach ($b?->users ?? [] as $u) {
                if (! $u->notifications()->where('data->type', 'trial_ending')->where('data->subscription_id', $s->id)->exists()) {
                    $u->notify(new \App\Notifications\BillingNotification('trial_ending', 'La prova del piano '.$s->plan->name.' termina il '.$s->trial_ends_at->format('d/m/Y'), $s->id));
                }
            }
        });
        $this->entitlements->forget();
        return $out;
    }
}

<?php

namespace App\Services\Billing;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessUser;
use App\Models\Feature;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Services\Audit\AuditLogger;
use App\Services\Billing\Gateways\PaymentGateway;
use Illuminate\Support\Facades\DB;

/**
 * Piani e abbonamenti. Prezzi, funzionalita' e limiti vengono SEMPRE dal database
 * (subscription_plans, plan_prices, plan_features) e sono modificabili dal backoffice.
 *
 * Flusso checkout allineato a elenco_menu: catalogo → metodo pagamento → redirect/istruzioni → conferma.
 */
class SubscriptionService
{
    public function __construct(
        private PaymentGateway $gateway,
        private EntitlementService $entitlements,
        private AuditLogger $audit,
        private SubscriptionPaymentCatalog $payments,
    ) {}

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

    public function paymentMethods(): array
    {
        return $this->payments->availableMethods();
    }

    public function price(string $planCode, string $interval): PlanPrice
    {
        $plan = SubscriptionPlan::where('code', $planCode)->where('is_active', 1)->first();
        if (! $plan) {
            throw new ApiException('VALIDATION_ERROR', 'Piano non disponibile', 422, ['fields' => ['plan_code' => ['Piano non disponibile']]]);
        }
        $q = PlanPrice::where('plan_id', $plan->id)->where('billing_interval', $interval)->where('is_active', 1);
        $price = (clone $q)->where('gateway', $this->gateway->name())->first()
            ?? $q->orderByRaw("CASE WHEN gateway = 'stripe' THEN 0 ELSE 1 END")->first();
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

    /**
     * Avvia sottoscrizione (stile elenco_menu).
     * @return array{mode:string, status:string, url?:string, session_id?:string, checkout_url?:string, payment_instructions?:array, plan_code:string, interval:string, trial_days?:int, subscription?:array}
     */
    public function checkout(Business $b, array $data): array
    {
        $code = strtoupper((string) $data['plan_code']);
        if ($code === 'FREE') {
            throw new ApiException('VALIDATION_ERROR', 'Il piano Free non richiede pagamento', 422, ['fields' => ['plan_code' => ['Scegli un piano a pagamento']]]);
        }

        $interval = (string) $data['interval'];
        $price = $this->price($code, $interval);
        $price->loadMissing('plan');
        $current = $this->entitlements->currentSubscription($b);

        if ($current && $current->gateway === $this->gateway->name() && $current->gateway_subscription_id && in_array($current->status, ['active', 'trialing', 'past_due'], true)) {
            throw ApiException::conflict('SUBSCRIPTION_EXISTS', 'Hai gia\' un abbonamento attivo: usa il cambio piano');
        }

        // Piano a costo zero: attiva subito in locale (come free in elenco_menu).
        if ((int) $price->amount_cents <= 0) {
            $sub = $this->activateLocal($b, $price, 'manual', 'active');
            return [
                'mode' => 'free',
                'status' => 'active',
                'plan_code' => $price->plan->code,
                'interval' => $price->billing_interval,
                'subscription' => $this->entitlements->summary($b),
                'url' => null,
            ];
        }

        $methodId = strtolower(trim((string) ($data['payment_method'] ?? '')));
        if ($methodId === '') {
            throw new ApiException('VALIDATION_ERROR', 'Seleziona un metodo di pagamento', 422, ['fields' => ['payment_method' => ['Seleziona un metodo di pagamento.']]]);
        }

        $method = $this->payments->find($methodId);
        if (! $method) {
            throw new ApiException('VALIDATION_ERROR', 'Metodo di pagamento non disponibile', 422, ['fields' => ['payment_method' => ['Metodo non disponibile. Abilitalo in Impostazioni → Pagamenti.']]]);
        }
        if (empty($method['configured'])) {
            throw new ApiException('VALIDATION_ERROR', 'Metodo di pagamento non configurato', 422, ['fields' => ['payment_method' => ['Il metodo «'.$method['label'].'» e\' abilitato ma non configurato correttamente.']]]);
        }

        $front = rtrim((string) config('app.frontend_url'), '/');
        $success = $data['success_url'] ?? ($front.'/admin/abbonamento?checkout=success');
        $cancel = $data['cancel_url'] ?? ($front.'/admin/abbonamento?checkout=cancel');

        if (($method['mode'] ?? '') === 'offline') {
            return $this->checkoutOffline($b, $price, $methodId, $success);
        }

        return $this->checkoutRedirect($b, $price, $methodId, $data, $success, $cancel);
    }

    private function checkoutOffline(Business $b, PlanPrice $price, string $methodId, string $successUrl): array
    {
        $sub = DB::transaction(function () use ($b, $price, $methodId) {
            Subscription::withoutGlobalScopes()
                ->where('business_id', $b->id)
                ->where('status', 'incomplete')
                ->update(['status' => 'canceled', 'ended_at' => now(), 'canceled_at' => now()]);

            return Subscription::create([
                'business_id' => $b->id,
                'user_id' => $this->resolveUserId($b),
                'plan_id' => $price->plan_id,
                'plan_price_id' => $price->id,
                'status' => 'incomplete',
                'gateway' => $methodId,
                'current_period_start' => now(),
                'current_period_end' => null,
                'cancel_at_period_end' => false,
            ]);
        });

        $this->entitlements->forget($b->id);
        $this->audit->log('subscription.checkout_offline', $sub, [], [
            'plan' => $price->plan->code,
            'interval' => $price->billing_interval,
            'method' => $methodId,
        ], $b->id);

        app(SubscriptionNotifier::class)->onSubscriptionReady($sub->fresh(['plan', 'price', 'business', 'user']));

        $instructions = $this->payments->offlineInstructions($methodId, $price, (string) $b->name);

        return [
            'mode' => 'offline',
            'status' => 'incomplete',
            'plan_code' => $price->plan->code,
            'interval' => $price->billing_interval,
            'payment_instructions' => $instructions,
            'checkout_url' => null,
            'url' => null,
            'subscription' => $this->entitlements->summary($b),
        ];
    }

    private function checkoutRedirect(Business $b, PlanPrice $price, string $methodId, array $data, string $successUrl, string $cancelUrl): array
    {
        if ($methodId === 'paypal' || $methodId === 'nexi') {
            throw new ApiException(
                'PAYMENTS_NOT_CONFIGURED',
                'Il gateway «'.$methodId.'» sara\' disponibile a breve. Usa Carta (Stripe), bonifico o contante.',
                503
            );
        }

        if ($methodId !== 'stripe' || $this->gateway->name() !== 'stripe') {
            throw new ApiException('VALIDATION_ERROR', 'Metodo di pagamento non supportato', 422, ['fields' => ['payment_method' => ['Metodo non supportato']]]);
        }

        $promo = $this->promotion($data['promotion_code'] ?? null, $price->plan);
        $trial = $this->hadTrial($b) ? 0 : (int) $price->plan->trial_days;
        if ($promo && $promo->discount_type === 'trial_days') {
            $trial = max($trial, (int) $promo->discount_value);
        }
        $customer = Subscription::withoutGlobalScopes()
            ->where('business_id', $b->id)
            ->where('gateway', $this->gateway->name())
            ->whereNotNull('gateway_customer_id')
            ->latest('id')
            ->value('gateway_customer_id');

        $session = $this->gateway->createCheckout($b, $price, $promo, $trial, $successUrl, $cancelUrl, $customer);
        $this->audit->log('subscription.checkout_started', $b, [], [
            'plan' => $price->plan->code,
            'interval' => $price->billing_interval,
            'method' => $methodId,
        ], $b->id);

        return [
            'mode' => 'redirect',
            'status' => 'incomplete',
            'plan_code' => $price->plan->code,
            'interval' => $price->billing_interval,
            'trial_days' => $trial,
            'session_id' => $session['session_id'] ?? null,
            'url' => $session['url'] ?? null,
            'checkout_url' => $session['url'] ?? null,
            'expires_at' => $session['expires_at'] ?? null,
        ];
    }

    /**
     * Conferma post-redirect Stripe (session_id=cs_...).
     * Attiva l'abbonamento subito se il pagamento e' completato (oltre al webhook).
     */
    public function confirmCheckout(Business $b, string $sessionId): array
    {
        $sessionId = trim($sessionId);
        if ($sessionId === '') {
            throw new ApiException('VALIDATION_ERROR', 'Sessione di pagamento mancante', 422, ['fields' => ['session_id' => ['Obbligatorio']]]);
        }

        if (! str_starts_with($sessionId, 'cs_')) {
            throw new ApiException('VALIDATION_ERROR', 'Sessione di pagamento non riconosciuta', 422, ['fields' => ['session_id' => ['Formato non valido']]]);
        }

        $session = $this->gateway->retrieveCheckoutSession($sessionId);
        $bid = (int) ($session['metadata']['business_id'] ?? $session['client_reference_id'] ?? 0);
        if ($bid !== (int) $b->id) {
            throw new ApiException('FORBIDDEN', 'Sessione non appartenente a questa attivita\'', 403);
        }

        $paid = ($session['payment_status'] ?? null) === 'paid'
            || in_array($session['status'] ?? null, ['complete', 'completed'], true);
        if (! $paid) {
            throw new ApiException('VALIDATION_ERROR', 'Pagamento non completato', 422, ['fields' => ['session_id' => ['Pagamento non completato.']]]);
        }

        $price = PlanPrice::find((int) ($session['metadata']['plan_price_id'] ?? 0));
        $remoteSub = $session['subscription'] ?? null;
        if (! $price || ! $remoteSub) {
            throw new ApiException('VALIDATION_ERROR', 'Dati sessione incompleti', 422, ['fields' => ['session_id' => ['Sessione senza piano o abbonamento Stripe']]]);
        }

        $existing = Subscription::withoutGlobalScopes()
            ->where('business_id', $b->id)
            ->where('gateway', $this->gateway->name())
            ->where('gateway_subscription_id', $remoteSub)
            ->first();

        if (! $existing) {
            DB::transaction(function () use ($b, $price, $session, $remoteSub) {
                Subscription::withoutGlobalScopes()
                    ->where('business_id', $b->id)
                    ->whereIn('status', ['incomplete', 'trialing', 'active', 'past_due'])
                    ->update(['status' => 'canceled', 'ended_at' => now(), 'canceled_at' => now()]);

                $sub = Subscription::create([
                    'business_id' => $b->id,
                    'user_id' => $this->resolveUserId($b),
                    'plan_id' => $price->plan_id,
                    'plan_price_id' => $price->id,
                    'promotion_id' => ($session['metadata']['promotion_id'] ?? '') !== '' ? (int) $session['metadata']['promotion_id'] : null,
                    'status' => 'active',
                    'gateway' => $this->gateway->name(),
                    'gateway_customer_id' => $session['customer'] ?? null,
                    'gateway_subscription_id' => $remoteSub,
                    'current_period_start' => now(),
                ]);
                if ($sub->promotion_id) {
                    Promotion::whereKey($sub->promotion_id)->increment('redemptions_count');
                }
                $this->audit->log('subscription.activated', $sub, [], ['plan_price_id' => $price->id, 'via' => 'confirm'], $b->id);
                app(SubscriptionNotifier::class)->onSubscriptionReady($sub->fresh(['plan', 'price', 'business', 'user']));
            });
        }

        $this->entitlements->forget($b->id);

        return [
            'status' => 'active',
            'subscription' => $this->entitlements->summary($b),
        ];
    }

    private function activateLocal(Business $b, PlanPrice $price, string $gateway, string $status): Subscription
    {
        return DB::transaction(function () use ($b, $price, $gateway, $status) {
            Subscription::withoutGlobalScopes()
                ->where('business_id', $b->id)
                ->whereIn('status', ['incomplete', 'trialing', 'active', 'past_due'])
                ->update(['status' => 'canceled', 'ended_at' => now(), 'canceled_at' => now()]);

            $end = $price->billing_interval === 'year' ? now()->addYear() : now()->addMonth();
            $sub = Subscription::create([
                'business_id' => $b->id,
                'user_id' => $this->resolveUserId($b),
                'plan_id' => $price->plan_id,
                'plan_price_id' => $price->id,
                'status' => $status,
                'gateway' => $gateway,
                'current_period_start' => now(),
                'current_period_end' => $end,
                'cancel_at_period_end' => false,
            ]);
            $this->entitlements->forget($b->id);
            $this->audit->log('subscription.activated', $sub, [], ['plan' => $price->plan->code, 'via' => 'local'], $b->id);
            app(SubscriptionNotifier::class)->onSubscriptionReady($sub->fresh(['plan', 'price', 'business', 'user']));

            return $sub;
        });
    }

    /** Utente associato all'abbonamento: autenticato se membro, altrimenti titolare. */
    private function resolveUserId(Business $b): ?int
    {
        $authId = auth()->id();
        if ($authId && BusinessUser::where('business_id', $b->id)->where('user_id', $authId)->exists()) {
            return (int) $authId;
        }
        $ownerRoleId = (int) Role::where('name', 'business_owner')->value('id');
        if (! $ownerRoleId) {
            return $authId ? (int) $authId : null;
        }
        $ownerId = (int) BusinessUser::where('business_id', $b->id)->where('role_id', $ownerRoleId)->value('user_id');

        return $ownerId ?: ($authId ? (int) $authId : null);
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
        return $this->gateway->billingPortalUrl($s, $returnUrl ?: rtrim(config('app.frontend_url'), '/').'/admin/abbonamento');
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

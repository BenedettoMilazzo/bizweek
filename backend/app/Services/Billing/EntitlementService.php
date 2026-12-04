<?php

namespace App\Services\Billing;

use App\Models\Business;
use App\Models\BusinessFeatureOverride;
use App\Models\Feature;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;

/**
 * Calcola piano effettivo e funzionalita' di un'attivita' leggendo SEMPRE dal database
 * (subscription_plans, plan_features, business_feature_overrides): nessun limite e' cablato nel codice.
 * Regola di grazia: un abbonamento past_due resta valido fino a grace_ends_at, poi vale il piano di default (FREE).
 */
class EntitlementService
{
    private array $cache = [];

    public function forget(?int $businessId = null): void
    {
        if ($businessId) { unset($this->cache[$businessId]); } else { $this->cache = []; }
    }

    public function currentSubscription(Business|int $business): ?Subscription
    {
        $id = $business instanceof Business ? $business->id : $business;
        return Subscription::withoutGlobalScopes()->with('plan')->where('business_id', $id)
            ->whereIn('status', ['trialing', 'active', 'past_due', 'incomplete'])
            ->latest('id')->first();
    }

    public function effectivePlan(Business|int $business): SubscriptionPlan
    {
        $sub = $this->currentSubscription($business);
        $valid = $sub && match ($sub->status) {
            'active' => true,
            'trialing' => ! $sub->trial_ends_at || $sub->trial_ends_at->isFuture(),
            'past_due' => $sub->grace_ends_at && $sub->grace_ends_at->isFuture(),
            default => false,
        };
        return $valid ? $sub->plan : SubscriptionPlan::where('is_default', 1)->firstOrFail();
    }

    /**
     * @return array<string, bool|int|string|null> mappa codice funzionalita' => valore
     * Per i limiti: 0 = illimitato; assente/null = non inclusa nel piano.
     */
    public function features(Business|int $business): array
    {
        $id = $business instanceof Business ? $business->id : $business;
        if (isset($this->cache[$id])) {
            return $this->cache[$id];
        }
        $plan = $this->effectivePlan($business);
        $features = Feature::all()->keyBy('id');
        $values = [];
        foreach ($plan->planFeatures()->get() as $pf) {
            $f = $features[$pf->feature_id] ?? null;
            if ($f) { $values[$f->code] = $this->valueOf($f, $pf); }
        }
        foreach ($features as $f) {
            // limiti assenti restano null (non inclusi); 0 sul piano = illimitato
            $values[$f->code] ??= $f->type === 'boolean' ? false : null;
        }
        $overrides = BusinessFeatureOverride::where('business_id', $id)
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->get();
        foreach ($overrides as $o) {
            $f = $features[$o->feature_id] ?? null;
            if ($f) { $values[$f->code] = $this->valueOf($f, $o); }
        }
        return $this->cache[$id] = $values;
    }

    private function valueOf(Feature $f, $row): bool|int|string|null
    {
        return match ($f->type) {
            'boolean' => (bool) $row->value_bool,
            'limit' => (int) $row->value_int,
            default => $row->value_string,
        };
    }

    public function summary(Business $business): array
    {
        $plan = $this->effectivePlan($business);
        $sub = $this->currentSubscription($business);
        // Se l'unica sottoscrizione e' incomplete (offline in attesa), il piano effettivo resta FREE
        // ma mostriamo nome/codice del piano richiesto nella card abbonamento.
        $displayPlan = $plan;
        if ($sub && $sub->status === 'incomplete' && $sub->plan) {
            $displayPlan = $sub->plan;
        }

        return [
            'plan' => ['code' => $displayPlan->code, 'name' => $displayPlan->name, 'rank_level' => $displayPlan->rank_level],
            'effective_plan' => ['code' => $plan->code, 'name' => $plan->name, 'rank_level' => $plan->rank_level],
            'subscription' => $sub ? [
                'id' => $sub->id, 'status' => $sub->status, 'plan_code' => $sub->plan?->code,
                'gateway' => $sub->gateway,
                'current_period_end' => $sub->current_period_end, 'cancel_at_period_end' => $sub->cancel_at_period_end,
                'grace_ends_at' => $sub->grace_ends_at, 'trial_ends_at' => $sub->trial_ends_at,
            ] : null,
            'features' => $this->features($business),
        ];
    }
}

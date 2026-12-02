<?php

namespace App\Services\Billing;

use App\Exceptions\ApiException;
use App\Models\Business;

/** Punto unico di controllo dei limiti di piano: 402 PLAN_LIMIT_REACHED / FEATURE_NOT_INCLUDED. */
class FeatureGate
{
    public function __construct(private EntitlementService $entitlements) {}

    public function enabled(Business $b, string $feature): bool
    {
        return (bool) ($this->entitlements->features($b)[$feature] ?? false);
    }

    public function limit(Business $b, string $feature): int
    {
        return (int) ($this->entitlements->features($b)[$feature] ?? 0);
    }

    public function ensureEnabled(Business $b, string $feature): void
    {
        if (! $this->enabled($b, $feature)) {
            throw ApiException::featureNotIncluded($feature);
        }
    }

    /** @param int $current numero di elementi gia' presenti; $adding quanti se ne vogliono aggiungere */
    public function ensureWithinLimit(Business $b, string $feature, int $current, int $adding = 1): void
    {
        $limit = $this->limit($b, $feature);
        if ($limit === -1) {
            return;
        }
        if ($current + $adding > $limit) {
            throw ApiException::planLimit($feature, $limit, "Limite del piano raggiunto ($limit)");
        }
    }

    public function value(Business $b, string $feature): mixed
    {
        return $this->entitlements->features($b)[$feature] ?? null;
    }
}

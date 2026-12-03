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

    /**
     * Limite numerico della feature.
     * - non inclusa nel piano → 0 (nessuna quantita' aggiungibile)
     * - valore salvato 0 o -1 → -1 (illimitato, compatibile con le UI esistenti)
     * - valore > 0 → tetto massimo
     */
    public function limit(Business $b, string $feature): int
    {
        $raw = $this->entitlements->features($b)[$feature] ?? null;
        if ($raw === null) {
            return 0;
        }
        $limit = (int) $raw;

        return ($limit === 0 || $limit === -1) ? -1 : $limit;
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
        $raw = $this->entitlements->features($b)[$feature] ?? null;
        if ($raw === null) {
            throw ApiException::planLimit($feature, 0, 'Limite del piano raggiunto (0)');
        }
        $limit = (int) $raw;
        // 0 (e legacy -1) = quantita' illimitata aggiungibile
        if ($limit === 0 || $limit === -1) {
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

<?php

namespace App\Http\Middleware;

use App\Services\Billing\FeatureGate;
use App\Support\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;

/** Richiede una funzionalita' booleana del piano (es. feature:builder.enabled). */
class RequireFeature
{
    public function __construct(private TenantContext $ctx, private FeatureGate $gate) {}

    public function handle(Request $request, Closure $next, string $feature)
    {
        $this->gate->ensureEnabled($this->ctx->business(), $feature);
        return $next($request);
    }
}

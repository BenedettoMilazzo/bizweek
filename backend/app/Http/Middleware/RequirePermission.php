<?php

namespace App\Http\Middleware;

use App\Support\Tenancy\TenantContext;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

/** Verifica un permesso di attivita' (es. business.profile.update) sul membro corrente: 403 se assente. */
class RequirePermission
{
    public function __construct(private TenantContext $ctx) {}

    public function handle(Request $request, Closure $next, string ...$permissions)
    {
        foreach ($permissions as $p) {
            if (! $this->ctx->can($p)) {
                throw new AuthorizationException('Permesso mancante: '.$p);
            }
        }
        return $next($request);
    }
}

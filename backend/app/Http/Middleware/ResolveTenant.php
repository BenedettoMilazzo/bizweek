<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Support\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;

/**
 * Risolve l'attivita' corrente da X-Business-Id (uuid o id). Un utente che non e' membro
 * riceve 404 (non riveliamo l'esistenza della risorsa); gli admin di piattaforma possono operare su tutte.
 */
class ResolveTenant
{
    public function __construct(private TenantContext $ctx) {}

    public function handle(Request $request, Closure $next)
    {
        $ref = $request->header('X-Business-Id');
        if (! $ref) {
            throw new ApiException('TENANT_REQUIRED', 'Header X-Business-Id mancante', 400);
        }
        $business = Business::query()->where(is_numeric($ref) ? 'id' : 'uuid', $ref)->first();
        $user = $request->user();
        if (! $business) {
            throw ApiException::notFound('Attivita\'');
        }
        $resolved = \App\Support\Tenancy\TenantContext::forUser($user, $business);
        if ($resolved) {
            [$membership, $perms] = $resolved;
            $this->ctx->set($business, $membership, $perms);
        } elseif ($user->isPlatformAdmin() && $user->hasPlatformPermission('admin.businesses.manage')
            && app(\App\Services\Access\SectionAccessService::class)->can($user, 'attivita')) {
            $this->ctx->set($business, null, [], true);
        } else {
            throw ApiException::notFound('Attivita\'');
        }
        try {
            return $next($request);
        } finally {
            $this->ctx->clear();
        }
    }
}

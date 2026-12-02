<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

/** Permesso granulare del backoffice (es. admin.moderation.manage); basta uno dei permessi indicati. */
class RequirePlatformPermission
{
    public function handle(Request $request, Closure $next, string ...$any)
    {
        if (! $request->user()?->hasPlatformPermission(...$any)) {
            throw new AuthorizationException('Permesso mancante: '.implode(' o ', $any));
        }
        return $next($request);
    }
}

<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

/** Livello di accesso richiesto (es. level:customer, level:admin, level:admin,editor). */
class RequireAccessLevel
{
    public function handle(Request $request, Closure $next, string ...$levels)
    {
        $u = $request->user();
        if (! $u || ! in_array($u->accessLevel(), $levels, true)) {
            throw new AuthorizationException('Area riservata: livello di accesso richiesto '.implode(' o ', $levels));
        }
        return $next($request);
    }
}

<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

class RequirePlatformRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $u = $request->user();
        if (! $u || ($roles ? ! $u->hasPlatformRole(...$roles) : ! $u->isPlatformAdmin())) {
            throw new AuthorizationException('Area riservata agli amministratori');
        }
        return $next($request);
    }
}

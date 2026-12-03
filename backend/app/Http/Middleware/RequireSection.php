<?php

namespace App\Http\Middleware;

use App\Services\Access\SectionAccessService;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;

/** Voce di sidebar del backoffice (es. section:attivita): l'admin passa sempre, gli editor solo se la voce e' abilitata. */
class RequireSection
{
    public function __construct(private SectionAccessService $sections) {}

    public function handle(Request $request, Closure $next, string ...$any)
    {
        $u = $request->user();
        if (! $u || ! $this->sections->can($u, ...$any)) {
            throw new AuthorizationException('Sezione non abilitata per il tuo account: '.implode(' o ', $any));
        }
        return $next($request);
    }
}
